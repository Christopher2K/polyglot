//! One live session: key, microphone, provider stream, and bounded text.

use std::{sync::Arc, time::Duration};

use futures_util::{SinkExt, StreamExt};
use secrecy::ExposeSecret;
use serde::Deserialize;
use tokio::sync::mpsc;
use tokio_tungstenite::tungstenite::Message;

use super::text::{CaptionWindows, TokenText};
use super::{
    SAMPLE_RATE, SessionControl, TranslationFailure, TranslationStatus, clear_epoch, client,
    finish, mark_live, publish,
};
use crate::secrets::{CredentialError, project_key};

/// How long graceful Stop waits for the provider's finished response.
const SHUTDOWN_TIMEOUT: Duration = Duration::from_secs(5);

/// How much encoded audio is buffered before it is sent: 100 ms at 16 kHz.
const SEND_BYTES: usize = 3_200;

/// How many captured blocks may wait for the network before new ones drop.
const PCM_QUEUE: usize = 64;

/// How often a live session checks that capture is still running.
const WATCH_INTERVAL: Duration = Duration::from_millis(500);

/// Runs one session until Stop, a provider end, or a failure.
pub(crate) async fn run(
    epoch: u64,
    control: Arc<SessionControl>,
    device_id: String,
    input_language: String,
    target_language: String,
) {
    let key = match project_key().await {
        Ok(key) => key,
        Err(error) => {
            finish(
                epoch,
                TranslationStatus::Error,
                Some(credential_failure(error)),
            );
            return;
        }
    };

    if control.stop_requested() {
        finish(epoch, TranslationStatus::Stopped, None);
        return;
    }

    // Bind the microphone before the provider, so a missing or busy device
    // fails without opening a connection.
    let (sender, mut receiver) = mpsc::channel::<Vec<f32>>(PCM_QUEUE);
    let device = device_id.clone();
    let opened =
        tokio::task::spawn_blocking(move || crate::audio::start_session_capture(&device, sender))
            .await;

    let source_rate = match opened {
        Ok(Ok(format)) => format.sample_rate,
        Ok(Err(crate::audio::CaptureStartError::PermissionDenied)) => {
            stop_capture().await;
            finish(
                epoch,
                TranslationStatus::Error,
                Some(TranslationFailure::MicrophonePermission),
            );
            return;
        }
        _ => {
            stop_capture().await;
            finish(
                epoch,
                TranslationStatus::Error,
                Some(TranslationFailure::DeviceUnavailable),
            );
            return;
        }
    };

    if control.stop_requested() {
        stop_capture().await;
        finish(epoch, TranslationStatus::Stopped, None);
        return;
    }

    let mut socket =
        match client::connect(key.expose_secret(), &input_language, &target_language).await {
            Ok(socket) => socket,
            Err(failure) => {
                stop_capture().await;
                finish(epoch, TranslationStatus::Error, Some(failure));
                return;
            }
        };
    drop(key);

    if control.stop_requested() {
        // Stop arrived while the stream was connecting.
        stop_capture().await;
        let _ = socket.close(None).await;
        finish(epoch, TranslationStatus::Stopped, None);
        return;
    }

    if !mark_live(epoch) {
        // A newer session owns the controller; this one must not publish.
        stop_capture().await;
        let _ = socket.close(None).await;
        return;
    }

    let mut encoder = Encoder::new(source_rate);
    let mut windows = CaptionWindows::default();
    let mut cleared = clear_epoch();
    let mut watch = tokio::time::interval(WATCH_INTERVAL);
    watch.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);

    let exit = loop {
        if control.stop_requested() {
            break Exit::Stopped;
        }

        tokio::select! {
            biased;

            () = control.stopped() => break Exit::Stopped,

            block = receiver.recv() => {
                let Some(block) = block else {
                    // Capture closed underneath the session: the device is gone.
                    break Exit::Failed(TranslationFailure::DeviceUnavailable);
                };
                encoder.push(&block);
                if encoder.pending() >= SEND_BYTES {
                    let chunk = encoder.take();
                    if socket
                        .send(Message::Binary(chunk.into()))
                        .await
                        .is_err()
                    {
                        break Exit::Failed(TranslationFailure::Network);
                    }
                }
            }

            message = socket.next() => {
                match message {
                    Some(Ok(Message::Text(payload))) => match parse(payload.as_str()) {
                        Parsed::Tokens { tokens, endpoint } => {
                            // Clear may have run while the response was read:
                            // drop what this session kept before adding to it.
                            let current = clear_epoch();
                            if current != cleared {
                                windows = CaptionWindows::default();
                                cleared = current;
                            }
                            consume(&tokens, &mut windows);
                            if endpoint.original {
                                windows.close_original();
                            }
                            if endpoint.translated {
                                windows.close_translated();
                            }
                            publish(epoch, &windows, cleared);
                        }
                        Parsed::Finished => break Exit::Ended,
                        Parsed::Failure(failure) => break Exit::Failed(failure),
                        Parsed::Ignored => {}
                    },
                    Some(Ok(_)) => {}
                    Some(Err(_)) | None => {
                        break Exit::Failed(TranslationFailure::Network);
                    }
                }
            }

            _ = watch.tick() => {
                if !crate::audio::session_capture_running() {
                    break Exit::Failed(TranslationFailure::DeviceUnavailable);
                }
            }
        }
    };

    // Capture stops first: no audio may reach a stream that is closing.
    stop_capture().await;

    let failure = match exit {
        Exit::Failed(failure) => Some(failure),
        Exit::Stopped | Exit::Ended => None,
    };

    if failure.is_none() && matches!(exit, Exit::Stopped) {
        // The empty text frame is how Soniox ends a stream: keep reading until
        // its finished response or a short deadline, or lose the last words.
        if client::finish(&mut socket).await.is_ok() {
            let deadline = tokio::time::Instant::now() + SHUTDOWN_TIMEOUT;
            loop {
                match tokio::time::timeout_at(deadline, socket.next()).await {
                    Ok(Some(Ok(Message::Text(payload)))) => {
                        if matches!(parse(payload.as_str()), Parsed::Finished) {
                            break;
                        }
                    }
                    Ok(Some(Ok(_))) => {}
                    _ => break,
                }
            }
        }
    }

    let _ = socket.close(None).await;

    match failure {
        Some(failure) => finish(epoch, TranslationStatus::Error, Some(failure)),
        None => finish(epoch, TranslationStatus::Stopped, None),
    }
}

/// Stops the session's capture stream without blocking the runtime.
async fn stop_capture() {
    let _ = tokio::task::spawn_blocking(crate::audio::stop_session_capture).await;
}

/// Maps a credential read failure onto the controller's vocabulary.
fn credential_failure(error: CredentialError) -> TranslationFailure {
    match error {
        CredentialError::Missing => TranslationFailure::MissingKey,
        CredentialError::Locked => TranslationFailure::StorageLocked,
        CredentialError::Unavailable | CredentialError::Failed => {
            TranslationFailure::StorageUnavailable
        }
    }
}

/// Where a session loop ended.
#[derive(Debug, Clone, Copy)]
enum Exit {
    /// The controller asked to stop.
    Stopped,
    /// The provider finished the stream on its own.
    Ended,
    /// The session ended in an error the controller must explain.
    Failed(TranslationFailure),
}

/// One parsed provider message.
enum Parsed {
    /// Tokens for one or both previews, and which side an endpoint closed.
    Tokens {
        /// The caption tokens in the message.
        tokens: Vec<OwnedToken>,
        /// The endpoint marker, if any, with the side it belongs to.
        endpoint: Endpoint,
    },
    /// The finished response.
    Finished,
    /// An error response.
    Failure(TranslationFailure),
    /// A response the controller does not consume.
    Ignored,
}

/// Which previews an endpoint marker finalized.
#[derive(Debug, Clone, Copy, Default)]
struct Endpoint {
    /// The spoken transcript ended.
    original: bool,
    /// The translated text ended.
    translated: bool,
}

/// A provider token, classified for its preview.
struct OwnedToken {
    text: String,
    is_final: bool,
    translated: bool,
}

#[derive(Debug, Deserialize)]
struct Response {
    #[serde(default)]
    tokens: Vec<Token>,
    #[serde(default)]
    finished: bool,
    error_code: Option<u16>,
    error_type: Option<String>,
}

#[derive(Debug, Deserialize)]
struct Token {
    text: String,
    #[serde(default)]
    is_final: bool,
    translation_status: Option<String>,
}

/// Reads one provider message; unknown payloads are ignored, not fatal.
fn parse(payload: &str) -> Parsed {
    let response: Response = match serde_json::from_str(payload) {
        Ok(response) => response,
        Err(_) => return Parsed::Ignored,
    };

    if let Some(code) = response.error_code {
        return Parsed::Failure(client::status_failure(code, response.error_type.as_deref()));
    }

    if response.finished {
        return Parsed::Finished;
    }

    let mut endpoint = Endpoint::default();
    let tokens: Vec<OwnedToken> = response
        .tokens
        .into_iter()
        .filter(|token| {
            // `<end>` and `<fin>` are stream markers, not caption text: they
            // close the utterance but must never reach a preview or the
            // overlay.
            if token.text.starts_with('<') && token.text.ends_with('>') {
                if matches!(token.text.as_str(), "<end>" | "<fin>") {
                    if token.translation_status.as_deref() == Some("translation") {
                        endpoint.translated = true;
                    } else {
                        endpoint.original = true;
                    }
                }
                false
            } else {
                !token.text.is_empty()
            }
        })
        .map(|token| OwnedToken {
            translated: token.translation_status.as_deref() == Some("translation"),
            text: token.text,
            is_final: token.is_final,
        })
        .collect();

    if tokens.is_empty() && !endpoint.original && !endpoint.translated {
        Parsed::Ignored
    } else {
        Parsed::Tokens { tokens, endpoint }
    }
}

/// Applies one response's tokens to both previews.
fn consume(tokens: &[OwnedToken], windows: &mut CaptionWindows) {
    let tokens: Vec<TokenText<'_>> = tokens
        .iter()
        .map(|token| TokenText {
            text: token.text.as_str(),
            is_final: token.is_final,
            translated: token.translated,
        })
        .collect();
    windows.apply(&tokens);
}

/// Resamples captured mono audio to 16 kHz and encodes it as `pcm_s16le`.
struct Encoder {
    /// Input samples per output sample.
    step: f32,
    /// How much of the next output window this block has filled.
    phase: f32,
    /// The samples inside the current output window.
    sum: f32,
    /// Encoded bytes not yet sent.
    pending: Vec<u8>,
}

impl Encoder {
    fn new(source_rate: u32) -> Self {
        Self {
            step: source_rate.max(1) as f32 / SAMPLE_RATE as f32,
            phase: 0.0,
            sum: 0.0,
            pending: Vec::with_capacity(SEND_BYTES),
        }
    }

    /// Converts one captured block. Each output averages the window it
    /// covers, so a 48 kHz device makes exactly three inputs per output while
    /// 44.1 kHz keeps its rate over the stream instead of drifting.
    fn push(&mut self, block: &[f32]) {
        for &sample in block {
            self.phase += 1.0;
            self.sum += sample;
            while self.phase >= self.step {
                // Below 16 kHz a sample must repeat rather than be averaged.
                let value = if self.step < 1.0 {
                    sample
                } else {
                    self.sum / self.phase
                };
                self.emit(value);
                self.sum = 0.0;
                self.phase -= self.step;
            }
        }
    }

    /// The number of encoded bytes waiting to be sent.
    fn pending(&self) -> usize {
        self.pending.len()
    }

    /// Takes the encoded bytes, leaving room for the next block.
    fn take(&mut self) -> Vec<u8> {
        std::mem::take(&mut self.pending)
    }

    fn emit(&mut self, sample: f32) {
        let value = (sample.clamp(-1.0, 1.0) * 32_767.0).round() as i16;
        self.pending.extend_from_slice(&value.to_le_bytes());
    }
}
