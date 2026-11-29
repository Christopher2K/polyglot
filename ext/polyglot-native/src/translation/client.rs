//! The Soniox realtime client: authentication, the start request, and the
//! error mapping the controller understands.

use std::time::Duration;

use futures_util::SinkExt;
use tokio::net::TcpStream;
use tokio_tungstenite::{
    MaybeTlsStream, WebSocketStream, connect_async,
    tungstenite::{
        Message,
        client::IntoClientRequest,
        http::{HeaderValue, header},
    },
};

use super::{SAMPLE_RATE, TranslationFailure};

/// The realtime stream endpoint, never a regional project endpoint.
const ENDPOINT: &str = "wss://stt-rt.soniox.com/transcribe-websocket";

/// The realtime model, kept as configuration rather than scattered constants.
const MODEL: &str = "stt-rt-v6";

/// How long the connection and handshake may take.
const CONNECT_TIMEOUT: Duration = Duration::from_secs(10);

/// One open provider stream.
pub(crate) type Socket = WebSocketStream<MaybeTlsStream<TcpStream>>;

/// Connects with `key` and sends the start request for one language pair.
pub(crate) async fn connect(
    key: &str,
    input_language: &str,
    target_language: &str,
) -> Result<Socket, TranslationFailure> {
    let mut request = ENDPOINT
        .into_client_request()
        .map_err(|_| TranslationFailure::Network)?;

    let bearer = format!("Bearer {key}");
    let value = HeaderValue::from_str(&bearer).map_err(|_| TranslationFailure::InvalidKey)?;
    request.headers_mut().insert(header::AUTHORIZATION, value);

    let (mut socket, response) =
        match tokio::time::timeout(CONNECT_TIMEOUT, connect_async(request)).await {
            Err(_) => return Err(TranslationFailure::Timeout),
            Ok(Err(error)) => return Err(handshake_failure(&error)),
            Ok(Ok(connection)) => connection,
        };
    drop(response);

    let start = serde_json::json!({
        "model": MODEL,
        "audio_format": "pcm_s16le",
        "sample_rate": SAMPLE_RATE,
        "num_channels": 1,
        "language_hints": [input_language],
        "language_hints_strict": true,
        "enable_endpoint_detection": true,
        "translation": {
            "type": "one_way",
            "target_language": target_language,
        },
    });

    socket
        .send(Message::Text(start.to_string().into()))
        .await
        .map_err(|_| TranslationFailure::Network)?;

    Ok(socket)
}

/// Sends the empty text frame that ends the stream gracefully.
pub(crate) async fn finish(socket: &mut Socket) -> Result<(), TranslationFailure> {
    socket
        .send(Message::Text(String::new().into()))
        .await
        .map_err(|_| TranslationFailure::Network)
}

/// Maps an error response from Soniox onto the controller's vocabulary.
pub(crate) fn status_failure(code: u16, error_type: Option<&str>) -> TranslationFailure {
    if error_type == Some("max_duration_reached") {
        return TranslationFailure::StreamLimit;
    }

    match code {
        401 => TranslationFailure::InvalidKey,
        402 => TranslationFailure::Billing,
        403 => TranslationFailure::Permission,
        408 => TranslationFailure::Timeout,
        413 => TranslationFailure::StreamLimit,
        429 => TranslationFailure::RateLimited,
        400 => TranslationFailure::ConfigRejected,
        code if code >= 500 => TranslationFailure::Server,
        _ => TranslationFailure::Server,
    }
}

/// Maps a refused WebSocket handshake onto the controller's vocabulary.
fn handshake_failure(error: &tokio_tungstenite::tungstenite::Error) -> TranslationFailure {
    match error {
        tokio_tungstenite::tungstenite::Error::Http(response) => {
            status_failure(response.status().as_u16(), None)
        }
        _ => TranslationFailure::Network,
    }
}
