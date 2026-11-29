//! The loopback HTTP and WebSocket server the OBS Browser Source loads.

use std::sync::Arc;

use axum::{
    Router,
    body::Body,
    extract::{
        Query, State,
        ws::{Message, WebSocket, WebSocketUpgrade},
    },
    http::{HeaderMap, HeaderValue, StatusCode, header},
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::get,
};
use serde::Deserialize;
use tokio::sync::oneshot;

use super::hub;

/// The transparent overlay page shell.
const OVERLAY_HTML: &str = include_str!("../../assets/overlay.html");
/// The shared painter, bundled from `web/overlay`.
const OVERLAY_SCRIPT: &str = include_str!("../../assets/overlay.js");
/// The bundled controller fonts, served so the overlay never depends on them
/// being installed system-wide.
const GEIST: &[u8] = include_bytes!("../../../../app/assets/Geist.ttf");
const JETBRAINS_MONO: &[u8] = include_bytes!("../../../../app/assets/JetBrainsMono.ttf");

/// The server's shared state.
pub(crate) struct ServerState {
    /// The read-only token every caption request carries.
    token: String,
    /// The port the server answers on, for the Host check.
    port: u16,
}

/// A running server, with the handles needed to stop it.
pub(crate) struct BoundServer {
    /// Resolves when the accept loop starts shutting down.
    pub(crate) shutdown: oneshot::Sender<()>,
    /// The accept loop's task.
    pub(crate) task: tokio::task::JoinHandle<()>,
}

/// One request's token parameter.
#[derive(Deserialize)]
struct TokenQuery {
    /// The overlay token from the URL the controller copied.
    token: Option<String>,
}

/// Binds the loopback server and starts serving.
pub(crate) async fn bind(port: u16, token: String) -> std::io::Result<BoundServer> {
    let state = Arc::new(ServerState { token, port });
    let listener = tokio::net::TcpListener::bind(("127.0.0.1", port)).await?;
    let app = Router::new()
        .route("/healthz", get(health))
        .route("/overlay", get(overlay_page))
        .route("/assets/overlay.js", get(overlay_script))
        .route("/fonts/{file}", get(font))
        .route("/api/v1/overlay/snapshot", get(snapshot))
        .route("/ws/overlay", get(overlay_socket))
        .with_state(state.clone())
        .layer(middleware::from_fn_with_state(state.clone(), check_host));

    let (shutdown, stopped) = oneshot::channel::<()>();
    let task = tokio::spawn(async move {
        let served = axum::serve(listener, app).with_graceful_shutdown(async {
            let _ = stopped.await;
        });
        let _ = served.await;
    });

    Ok(BoundServer { shutdown, task })
}

/// Refuses a request whose Host is not this loopback server.
async fn check_host(
    State(state): State<Arc<ServerState>>,
    headers: HeaderMap,
    request: axum::extract::Request,
    next: Next,
) -> Response {
    if host_allowed(&headers, state.port) {
        next.run(request).await
    } else {
        StatusCode::FORBIDDEN.into_response()
    }
}

/// Whether the Host header names this loopback server.
fn host_allowed(headers: &HeaderMap, port: u16) -> bool {
    let Some(host) = headers
        .get(header::HOST)
        .and_then(|host| host.to_str().ok())
    else {
        return false;
    };
    host == format!("127.0.0.1:{port}") || host == format!("localhost:{port}")
}

/// Whether the request carries the overlay token.
fn authorized(state: &ServerState, query: &TokenQuery) -> bool {
    query
        .token
        .as_deref()
        .is_some_and(|token| token == state.token)
}

/// The health endpoint, open so OBS and the controller can probe it.
async fn health() -> Response {
    let body = format!(r#"{{"ok":true,"clients":{}}}"#, hub::client_count());
    json(body)
}

/// The current caption and theme payload.
async fn snapshot(
    State(state): State<Arc<ServerState>>,
    Query(query): Query<TokenQuery>,
) -> Response {
    if !authorized(&state, &query) {
        return StatusCode::UNAUTHORIZED.into_response();
    }
    json(hub::current().to_string())
}

/// The transparent Browser Source page.
async fn overlay_page(
    State(state): State<Arc<ServerState>>,
    Query(query): Query<TokenQuery>,
) -> Response {
    if !authorized(&state, &query) {
        return StatusCode::UNAUTHORIZED.into_response();
    }

    let mut headers = HeaderMap::new();
    headers.insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static("text/html; charset=utf-8"),
    );
    headers.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    let policy = format!(
        "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; \
         font-src 'self'; connect-src ws://127.0.0.1:{0} ws://localhost:{0}; \
         base-uri 'none'; form-action 'none'",
        state.port
    );
    if let Ok(policy) = HeaderValue::from_str(&policy) {
        headers.insert(header::CONTENT_SECURITY_POLICY, policy);
    }
    headers.insert(
        header::X_CONTENT_TYPE_OPTIONS,
        HeaderValue::from_static("nosniff"),
    );
    headers.insert(
        header::REFERRER_POLICY,
        HeaderValue::from_static("no-referrer"),
    );

    (headers, Body::from(OVERLAY_HTML)).into_response()
}

/// The bundled overlay script.
async fn overlay_script() -> Response {
    asset(OVERLAY_SCRIPT, "application/javascript; charset=utf-8")
}

/// One allowlisted bundled font.
async fn font(axum::extract::Path(file): axum::extract::Path<String>) -> Response {
    match file.as_str() {
        "Geist.ttf" => bytes(GEIST, "font/ttf"),
        "JetBrainsMono.ttf" => bytes(JETBRAINS_MONO, "font/ttf"),
        _ => StatusCode::NOT_FOUND.into_response(),
    }
}

/// Upgrades one overlay to the caption stream.
async fn overlay_socket(
    State(state): State<Arc<ServerState>>,
    Query(query): Query<TokenQuery>,
    upgrade: WebSocketUpgrade,
) -> Response {
    if !authorized(&state, &query) {
        return StatusCode::UNAUTHORIZED.into_response();
    }
    upgrade.on_upgrade(stream)
}

/// Sends the current payload once, then every change until the page leaves.
async fn stream(mut socket: WebSocket) {
    hub::client_connected();
    let _connection = ConnectionGuard;

    let mut updates = hub::subscribe();
    if send(&mut socket, hub::current()).await.is_err() {
        return;
    }

    loop {
        tokio::select! {
            changed = updates.changed() => {
                if changed.is_err() {
                    break;
                }
                let payload = updates.borrow_and_update().clone();
                if send(&mut socket, payload).await.is_err() {
                    break;
                }
            }
            message = socket.recv() => {
                match message {
                    Some(Ok(Message::Close(_))) | None => break,
                    Some(Ok(Message::Ping(data))) => {
                        if socket.send(Message::Pong(data)).await.is_err() {
                            break;
                        }
                    }
                    Some(Err(_)) => break,
                    _ => {}
                }
            }
        }
    }
}

/// Writes one payload, mapping a failed write to the caller's stop signal.
async fn send(socket: &mut WebSocket, payload: Arc<str>) -> Result<(), ()> {
    socket
        .send(Message::Text(payload.to_string().into()))
        .await
        .map_err(|_| ())
}

/// Keeps the connected count right on every exit path.
struct ConnectionGuard;

impl Drop for ConnectionGuard {
    fn drop(&mut self) {
        hub::client_disconnected();
    }
}

/// A text response with no caching.
fn asset(body: &'static str, content_type: &'static str) -> Response {
    (
        [
            (header::CONTENT_TYPE, content_type),
            (header::CACHE_CONTROL, "no-store"),
            (header::X_CONTENT_TYPE_OPTIONS, "nosniff"),
        ],
        Body::from(body),
    )
        .into_response()
}

/// A binary response with no caching.
fn bytes(body: &'static [u8], content_type: &'static str) -> Response {
    (
        [
            (header::CONTENT_TYPE, content_type),
            (header::CACHE_CONTROL, "no-store"),
            (header::X_CONTENT_TYPE_OPTIONS, "nosniff"),
        ],
        Body::from(body),
    )
        .into_response()
}

/// A JSON response with no caching.
fn json(body: String) -> Response {
    (
        [
            (header::CONTENT_TYPE, "application/json"),
            (header::CACHE_CONTROL, "no-store"),
            (header::X_CONTENT_TYPE_OPTIONS, "nosniff"),
        ],
        Body::from(body),
    )
        .into_response()
}
