//! Starting and stopping the live Soniox translation session.
//!
//! The controller only reads this session's state and asks for Start, Stop,
//! or Clear. Capture, the provider socket, and the bounded caption windows
//! live here, in Rust, and carry the session epoch so a superseded task can
//! never publish into a newer session.

mod client;
mod session;
mod text;

use std::sync::{
    Arc, Mutex, OnceLock,
    atomic::{AtomicBool, AtomicU64, Ordering},
};

use nsh_core::prelude::*;

use text::CaptionWindows;

/// The rate Polyglot sends to Soniox, in Hz.
pub(crate) const SAMPLE_RATE: u32 = 16_000;

/// How long Quit waits for capture and the provider stream to close.
const SHUTDOWN_TIMEOUT: std::time::Duration = std::time::Duration::from_secs(3);

/// One session lifecycle state, as the controller shows it.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, PropEnum)]
pub enum TranslationStatus {
    /// No session is active.
    #[default]
    Stopped,
    /// The key, microphone, or provider connection is being opened.
    Starting,
    /// Audio flows and the provider session is ready.
    Live,
    /// Capture and the provider stream are being closed.
    Stopping,
    /// The session ended in a failure the controller must explain.
    Error,
}

/// Why a session could not start or had to end.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PropEnum)]
pub enum TranslationFailure {
    /// No project key is configured.
    MissingKey,
    /// The OS credential store is locked.
    StorageLocked,
    /// The OS credential store is unavailable.
    StorageUnavailable,
    /// Soniox rejected the project key.
    InvalidKey,
    /// The key lacks real-time transcription permission.
    Permission,
    /// The organization is out of funds or over budget.
    Billing,
    /// Soniox rate-limited the connection.
    RateLimited,
    /// The provider or the network could not be reached.
    Network,
    /// Soniox did not answer in time.
    Timeout,
    /// Soniox returned a server error.
    Server,
    /// Soniox rejected the stream settings.
    ConfigRejected,
    /// The stream reached Soniox's maximum duration.
    StreamLimit,
    /// The selected microphone could not be opened or was lost.
    DeviceUnavailable,
    /// The OS denies microphone access.
    MicrophonePermission,
    /// Source and target languages are the same.
    SameLanguage,
}

/// What the controller polls: session state and both bounded previews.
#[derive(Debug, Clone, Default, PartialEq, JsObject)]
pub struct TranslationSnapshot {
    /// The current session state.
    pub status: TranslationStatus,
    /// Why the session failed, while it is in the error state.
    pub failure: Option<TranslationFailure>,
    /// The source language of the running session.
    pub input_language: String,
    /// The target language of the running session.
    pub output_language: String,
    /// Completed source segments, oldest first.
    pub original_finalized: Vec<String>,
    /// Every source segment finalized in this session, including ones the
    /// bounded window has dropped.
    pub original_finalized_total: usize,
    /// The source text still being recognized.
    pub original_partial: String,
    /// Completed translated segments, oldest first.
    pub translated_finalized: Vec<String>,
    /// Every translated segment finalized in this session, including ones
    /// the bounded window has dropped.
    pub translated_finalized_total: usize,
    /// The translated text still being produced.
    pub translated_partial: String,
    /// When the session went live, in Unix milliseconds.
    pub started_at_ms: Option<f64>,
}

/// The current session's stop signal.
pub(crate) struct SessionControl {
    request: tokio::sync::Notify,
    stopped: AtomicBool,
}

impl SessionControl {
    fn new() -> Self {
        Self {
            request: tokio::sync::Notify::new(),
            stopped: AtomicBool::new(false),
        }
    }

    /// Asks the session task to close capture and the provider stream.
    fn request_stop(&self) {
        self.stopped.store(true, Ordering::SeqCst);
        self.request.notify_one();
    }

    /// Whether Stop was already requested.
    pub(crate) fn stop_requested(&self) -> bool {
        self.stopped.load(Ordering::SeqCst)
    }

    /// Resolves once Stop is requested.
    pub(crate) async fn stopped(&self) {
        self.request.notified().await;
    }
}

static STATE: OnceLock<Mutex<TranslationSnapshot>> = OnceLock::new();
static CONTROL: OnceLock<Mutex<Option<Arc<SessionControl>>>> = OnceLock::new();
static TASK: OnceLock<Mutex<Option<tokio::task::JoinHandle<()>>>> = OnceLock::new();
static EPOCH: AtomicU64 = AtomicU64::new(0);
static CLEAR_EPOCH: AtomicU64 = AtomicU64::new(0);

fn state() -> &'static Mutex<TranslationSnapshot> {
    STATE.get_or_init(|| Mutex::new(TranslationSnapshot::default()))
}

fn control() -> &'static Mutex<Option<Arc<SessionControl>>> {
    CONTROL.get_or_init(|| Mutex::new(None))
}

fn task() -> &'static Mutex<Option<tokio::task::JoinHandle<()>>> {
    TASK.get_or_init(|| Mutex::new(None))
}

fn now_ms() -> f64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0.0, |duration| duration.as_millis() as f64)
}

impl TranslationStatus {
    /// The status key the overlay page reads.
    pub(crate) fn key(self) -> &'static str {
        match self {
            Self::Stopped => "stopped",
            Self::Starting => "starting",
            Self::Live => "live",
            Self::Stopping => "stopping",
            Self::Error => "error",
        }
    }
}

/// Pushes the current translated window to connected overlays.
fn publish_overlay() {
    let (status, finalized, partial) = {
        let current = state().lock().unwrap();
        (
            current.status,
            current.translated_finalized.clone(),
            current.translated_partial.clone(),
        )
    };
    crate::overlay::set_captions(status.key(), finalized, partial);
}

/// Whether `epoch` is still the session the controller owns.
pub(crate) fn is_current(epoch: u64) -> bool {
    EPOCH.load(Ordering::SeqCst) == epoch
}

/// The number of Clear actions so far, so a session can drop what it kept.
pub(crate) fn clear_epoch() -> u64 {
    CLEAR_EPOCH.load(Ordering::SeqCst)
}

/// Moves the current session live once audio can flow.
pub(crate) fn mark_live(epoch: u64) -> bool {
    let live = {
        let mut current = state().lock().unwrap();
        if !is_current(epoch) || current.status != TranslationStatus::Starting {
            false
        } else {
            current.status = TranslationStatus::Live;
            current.started_at_ms = Some(now_ms());
            true
        }
    };
    if live {
        publish_overlay();
    }
    live
}

/// Replaces both previews with the windows a provider response produced,
/// unless Clear happened after the response was read.
pub(crate) fn publish(epoch: u64, windows: &CaptionWindows, cleared: u64) {
    {
        let mut current = state().lock().unwrap();
        if !is_current(epoch) || current.status == TranslationStatus::Stopped {
            return;
        }
        if clear_epoch() != cleared {
            return;
        }
        let (original_finalized, original_partial) = windows.original();
        let (translated_finalized, translated_partial) = windows.translated();
        current.original_finalized = original_finalized;
        current.original_finalized_total = windows.original_total();
        current.original_partial = original_partial;
        current.translated_finalized = translated_finalized;
        current.translated_finalized_total = windows.translated_total();
        current.translated_partial = translated_partial;
    }
    publish_overlay();
}

/// Drops both bounded previews and their session counters.
fn clear_previews(current: &mut TranslationSnapshot) {
    current.original_finalized.clear();
    current.original_partial.clear();
    current.translated_finalized.clear();
    current.translated_partial.clear();
    current.original_finalized_total = 0;
    current.translated_finalized_total = 0;
}

/// Settles the session and clears both previews, as every terminal
/// transition does.
pub(crate) fn finish(epoch: u64, status: TranslationStatus, failure: Option<TranslationFailure>) {
    {
        let mut current = state().lock().unwrap();
        if !is_current(epoch) {
            return;
        }
        current.status = status;
        current.failure = failure;
        current.started_at_ms = None;
        clear_previews(&mut current);
    }
    publish_overlay();
}

/// Stops the active session and waits briefly for capture and the provider
/// stream to close before the app exits.
pub(crate) async fn shutdown() {
    Translation::stop();

    let session = task().lock().unwrap().take();
    if let Some(session) = session {
        let _ = tokio::time::timeout(SHUTDOWN_TIMEOUT, session).await;
    }

    Translation::clear();
}

/// Live Soniox translation, started and stopped by the controller.
#[module]
pub struct Translation;

#[module]
impl Translation {
    /// The current session state and bounded caption windows.
    pub fn get_snapshot() -> TranslationSnapshot {
        state().lock().unwrap().clone()
    }

    /// Starts a session on `device_id`, translating `input_language` into
    /// `output_language`. Returns once the attempt has been accepted; the
    /// controller follows `get_snapshot` for its outcome.
    pub async fn start(device_id: String, input_language: String, output_language: String) {
        let epoch = {
            let mut current = state().lock().unwrap();
            if !matches!(
                current.status,
                TranslationStatus::Stopped | TranslationStatus::Error
            ) {
                return;
            }

            current.input_language = input_language.clone();
            current.output_language = output_language.clone();
            current.failure = None;
            current.started_at_ms = None;
            clear_previews(&mut current);

            if input_language == output_language {
                current.status = TranslationStatus::Error;
                current.failure = Some(TranslationFailure::SameLanguage);
                None
            } else {
                current.status = TranslationStatus::Starting;
                Some(EPOCH.fetch_add(1, Ordering::SeqCst) + 1)
            }
        };
        publish_overlay();

        let Some(epoch) = epoch else {
            return;
        };

        let session_control = Arc::new(SessionControl::new());
        *control().lock().unwrap() = Some(session_control.clone());
        *task().lock().unwrap() = Some(tokio::spawn(session::run(
            epoch,
            session_control,
            device_id,
            input_language,
            output_language,
        )));
    }

    /// Stops the active session, if one is starting or live. Safe to call
    /// when nothing is running.
    pub fn stop() {
        let control = control().lock().unwrap().clone();
        {
            let mut current = state().lock().unwrap();
            match current.status {
                TranslationStatus::Stopped | TranslationStatus::Error => return,
                TranslationStatus::Stopping => {}
                TranslationStatus::Starting | TranslationStatus::Live => {
                    current.status = TranslationStatus::Stopping;
                }
            }
        }
        publish_overlay();

        if let Some(control) = control {
            control.request_stop();
        }
    }

    /// Clears both previews and their counters without stopping capture.
    pub fn clear() {
        CLEAR_EPOCH.fetch_add(1, Ordering::SeqCst);
        {
            let mut current = state().lock().unwrap();
            clear_previews(&mut current);
        }
        publish_overlay();
    }
}
