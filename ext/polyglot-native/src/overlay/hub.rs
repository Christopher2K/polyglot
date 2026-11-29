//! The latest caption theme and translated window, broadcast to overlays.
//!
//! Rust owns the translated text, so the hub is fed from the session and from
//! theme updates without the controller relaying captions through TSX.

use std::sync::{
    Arc, Mutex, OnceLock, RwLock,
    atomic::{AtomicUsize, Ordering},
};

use serde::Serialize;
use tokio::sync::watch;

use super::theme::OverlayTheme;

/// The caption window and session state the overlay renders.
#[derive(Debug, Clone)]
struct Captions {
    /// The session status key (`live`, `stopped`, ...).
    status: String,
    /// Completed translated segments, oldest first.
    finalized: Vec<String>,
    /// The translated segment still being produced.
    partial: String,
}

impl Default for Captions {
    fn default() -> Self {
        Self {
            status: "stopped".to_owned(),
            finalized: Vec::new(),
            partial: String::new(),
        }
    }
}

/// One payload as the overlay page and snapshot endpoint read it.
#[derive(Serialize)]
struct WireState<'a> {
    /// The session status key.
    status: &'a str,
    /// Completed translated segments, oldest first.
    finalized: &'a [String],
    /// The translated segment still being produced.
    partial: &'a str,
    /// The current caption theme.
    theme: &'a OverlayTheme,
}

static THEME: OnceLock<RwLock<OverlayTheme>> = OnceLock::new();
static CAPTIONS: OnceLock<Mutex<Captions>> = OnceLock::new();
static CHANNEL: OnceLock<watch::Sender<Arc<str>>> = OnceLock::new();
static CLIENTS: AtomicUsize = AtomicUsize::new(0);

fn theme() -> &'static RwLock<OverlayTheme> {
    THEME.get_or_init(|| RwLock::new(OverlayTheme::default()))
}

fn captions() -> &'static Mutex<Captions> {
    CAPTIONS.get_or_init(|| Mutex::new(Captions::default()))
}

fn channel() -> &'static watch::Sender<Arc<str>> {
    CHANNEL.get_or_init(|| {
        let (sender, _receiver) = watch::channel(render());
        sender
    })
}

fn render() -> Arc<str> {
    let theme = theme().read().unwrap();
    let captions = captions().lock().unwrap();
    let wire = WireState {
        status: &captions.status,
        finalized: &captions.finalized,
        partial: &captions.partial,
        theme: &theme,
    };
    let json = serde_json::to_string(&wire).unwrap_or_else(|_| "{}".to_owned());
    Arc::from(json)
}

/// Replaces the current theme and tells every connected overlay.
pub(crate) fn set_theme(next: OverlayTheme) {
    let next = next.validated();
    let changed = {
        let mut current = theme().write().unwrap();
        if *current == next {
            false
        } else {
            *current = next;
            true
        }
    };

    if changed {
        channel().send_replace(render());
    } else {
        // Still make sure the channel exists for a new subscriber.
        let _ = channel();
    }
}

/// Replaces the caption window and session state for the overlay.
pub(crate) fn set_captions(status: &str, finalized: Vec<String>, partial: String) {
    let changed = {
        let mut current = captions().lock().unwrap();
        let changed = current.status != status
            || current.finalized != finalized
            || current.partial != partial;
        if changed {
            current.status = status.to_owned();
            current.finalized = finalized;
            current.partial = partial;
        }
        changed
    };

    let sender = channel();
    if changed {
        sender.send_replace(render());
    }
}

/// A receiver of the latest payload, starting with the current one.
pub(crate) fn subscribe() -> watch::Receiver<Arc<str>> {
    channel().subscribe()
}

/// The current payload, for the snapshot endpoint and new connections.
pub(crate) fn current() -> Arc<str> {
    channel().borrow().clone()
}

/// One overlay connection opened.
pub(crate) fn client_connected() {
    CLIENTS.fetch_add(1, Ordering::SeqCst);
}

/// One overlay connection closed.
pub(crate) fn client_disconnected() {
    CLIENTS.fetch_sub(1, Ordering::SeqCst);
}

/// How many overlays are connected now.
pub(crate) fn client_count() -> usize {
    CLIENTS.load(Ordering::SeqCst)
}
