//! The local overlay server: HTTP page, WebSocket captions, and theme.
//!
//! The controller starts the server once per run and pushes the appearance
//! theme; Rust feeds captions from the translation session. The server binds
//! loopback only and every caption route needs the overlay token, which never
//! leaves this module except in the URL the controller copies.

mod hub;
mod server;
mod theme;

use std::{
    path::PathBuf,
    sync::{Mutex, OnceLock},
};

use nsh_core::prelude::*;

pub use theme::OverlayTheme;

/// The loopback port the overlay URL names.
const PORT: u16 = 43_117;

/// The app's bundle identifier, also the per-user data directory name.
const BUNDLE_ID: &str = "dev.christopher2k.polyglot";

/// The bind address; non-loopback binding is unavailable.
const BIND_ADDRESS: &str = "127.0.0.1";

/// How long Stop waits for the accept loop to finish.
const STOP_TIMEOUT: std::time::Duration = std::time::Duration::from_secs(2);

/// What the controller shows about the local overlay server.
#[derive(Debug, Clone, Default, PartialEq, JsObject)]
pub struct OverlayStatus {
    /// Whether the server is accepting connections.
    pub running: bool,
    /// The bound address.
    pub bind_address: String,
    /// The bound port.
    pub port: u16,
    /// The tokenized Browser Source URL.
    pub url: String,
    /// How many overlays are connected now.
    pub clients: usize,
    /// Why the last start failed, while it is not running.
    pub error: Option<String>,
}

/// A running server and the handles that stop it.
struct Running {
    /// Resolves when the accept loop should stop.
    shutdown: Option<tokio::sync::oneshot::Sender<()>>,
    /// The accept loop's task.
    task: Option<tokio::task::JoinHandle<()>>,
}

static SERVER: OnceLock<Mutex<Option<Running>>> = OnceLock::new();
static LAST_ERROR: OnceLock<Mutex<Option<String>>> = OnceLock::new();
static TOKEN: OnceLock<String> = OnceLock::new();
static START: OnceLock<tokio::sync::Mutex<()>> = OnceLock::new();

fn server() -> &'static Mutex<Option<Running>> {
    SERVER.get_or_init(|| Mutex::new(None))
}

fn last_error() -> &'static Mutex<Option<String>> {
    LAST_ERROR.get_or_init(|| Mutex::new(None))
}

fn start_lock() -> &'static tokio::sync::Mutex<()> {
    START.get_or_init(|| tokio::sync::Mutex::new(()))
}

/// The stable, read-only overlay token.
fn token() -> &'static str {
    TOKEN.get_or_init(load_or_create_token)
}

/// The tokenized Browser Source URL.
fn url_for(port: u16) -> String {
    format!("http://{BIND_ADDRESS}:{port}/overlay?token={}", token())
}

/// What the controller should show now.
fn status_snapshot() -> OverlayStatus {
    let running = server().lock().unwrap();
    let clients = hub::client_count();
    match running.as_ref() {
        Some(_) => OverlayStatus {
            running: true,
            bind_address: BIND_ADDRESS.to_owned(),
            port: PORT,
            url: url_for(PORT),
            clients,
            error: None,
        },
        None => OverlayStatus {
            running: false,
            bind_address: BIND_ADDRESS.to_owned(),
            port: PORT,
            url: url_for(PORT),
            clients,
            error: last_error().lock().unwrap().clone(),
        },
    }
}

/// Starts the server unless it is already running.
pub(crate) async fn ensure_started() -> OverlayStatus {
    let _start = start_lock().lock().await;
    if server().lock().unwrap().is_some() {
        return status_snapshot();
    }
    start_bound().await
}

/// Stops and starts the server, as the Restart action asks.
pub(crate) async fn restart_server() -> OverlayStatus {
    let _start = start_lock().lock().await;
    stop_bound().await;
    start_bound().await
}

/// Stops the server, as Quit asks.
pub(crate) async fn stop_server() -> OverlayStatus {
    let _start = start_lock().lock().await;
    stop_bound().await;
    status_snapshot()
}

/// Binds and records the server. Callers hold the start lock.
async fn start_bound() -> OverlayStatus {
    match server::bind(PORT, token().to_owned()).await {
        Ok(bound) => {
            *last_error().lock().unwrap() = None;
            *server().lock().unwrap() = Some(Running {
                shutdown: Some(bound.shutdown),
                task: Some(bound.task),
            });
        }
        Err(error) => {
            *last_error().lock().unwrap() = Some(error.to_string());
        }
    }
    status_snapshot()
}

/// Stops the accept loop and waits for it briefly.
async fn stop_bound() {
    let running = server().lock().unwrap().take();
    let Some(mut running) = running else {
        return;
    };
    if let Some(shutdown) = running.shutdown.take() {
        let _ = shutdown.send(());
    }
    if let Some(task) = running.task.take() {
        let _ = tokio::time::timeout(STOP_TIMEOUT, task).await;
    }
}

/// Loads the persisted token, or makes and saves one.
fn load_or_create_token() -> String {
    if let Some(path) = token_path() {
        if let Ok(raw) = std::fs::read_to_string(&path) {
            let token = raw.trim();
            if valid_token(token) {
                return token.to_owned();
            }
        }
        let token = random_token();
        if save_token(&path, &token).is_ok() {
            return token;
        }
        return token;
    }
    random_token()
}

/// Whether `token` looks like one this module issued.
fn valid_token(token: &str) -> bool {
    (32..=128).contains(&token.len()) && token.bytes().all(|b| b.is_ascii_alphanumeric())
}

/// A 256-bit token from the OS-seeded hasher state.
fn random_token() -> String {
    use std::hash::{BuildHasher, Hasher};

    let mut token = String::with_capacity(64);
    for round in 0u64..4 {
        let mut hasher = std::collections::hash_map::RandomState::new().build_hasher();
        hasher.write_u64(round);
        token.push_str(&format!("{:016x}", hasher.finish()));
    }
    token
}

/// The per-user data directory for this app.
///
/// macOS uses `~/Library/Application Support`, Linux honours
/// `$XDG_DATA_HOME` (falling back to `~/.local/share`), and Windows uses
/// `%APPDATA%`. The app name is its bundle id so the path does not depend on
/// the host's display name.
fn data_dir() -> Option<PathBuf> {
    let base = if cfg!(target_os = "windows") {
        std::env::var_os("APPDATA").map(PathBuf::from)
    } else if cfg!(target_os = "macos") {
        std::env::var_os("HOME").map(|home| {
            PathBuf::from(home)
                .join("Library")
                .join("Application Support")
        })
    } else {
        std::env::var_os("XDG_DATA_HOME")
            .filter(|dir| !dir.is_empty())
            .map(PathBuf::from)
            .or_else(|| {
                std::env::var_os("HOME").map(|home| PathBuf::from(home).join(".local/share"))
            })
    }?;
    Some(base.join(BUNDLE_ID))
}

/// Where the token persists between launches.
fn token_path() -> Option<PathBuf> {
    Some(data_dir()?.join("overlay-token"))
}

/// Writes the token, private to the user where the platform allows it.
fn save_token(path: &std::path::Path, token: &str) -> std::io::Result<()> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let mut options = std::fs::OpenOptions::new();
    options.write(true).create(true).truncate(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    use std::io::Write;
    let mut file = options.open(path)?;
    file.write_all(token.as_bytes())
}

/// The local overlay server, started by the controller.
#[module]
pub struct Overlay;

#[module]
impl Overlay {
    /// Starts the server on the loopback port; safe on every app mount.
    pub async fn start() -> OverlayStatus {
        ensure_started().await
    }

    /// Stops and restarts the server, as the Restart action asks.
    pub async fn restart() -> OverlayStatus {
        restart_server().await
    }

    /// Stops the server and closes every overlay connection.
    pub async fn stop() -> OverlayStatus {
        stop_server().await
    }

    /// The current server status and overlay URL.
    pub fn get_status() -> OverlayStatus {
        status_snapshot()
    }

    /// The tokenized Browser Source URL.
    pub fn get_url() -> String {
        url_for(PORT)
    }

    /// Replaces the caption theme every overlay renders with.
    pub fn set_theme(theme: OverlayTheme) {
        hub::set_theme(theme);
    }
}

/// Reports the current translated window to connected overlays.
pub(crate) fn set_captions(status: &str, finalized: Vec<String>, partial: String) {
    hub::set_captions(status, finalized, partial);
}
