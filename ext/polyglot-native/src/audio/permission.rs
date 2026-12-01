//! Whether the OS lets this app capture audio.
//!
//! macOS gates capture behind a per-app permission, and a denied app still
//! gets a stream — of silence. Asking here keeps that silence from being read
//! as a quiet microphone. Linux and Windows have no equivalent gate this
//! process can read, so they always report [`MicrophoneAccess::Authorized`]
//! and let the device itself fail.

use nsh_core::prelude::*;

/// What the OS says about this app's microphone access.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, PropEnum)]
pub enum MicrophoneAccess {
    /// Capture is allowed, or the platform does not ask.
    #[default]
    Authorized,
    /// The user denied this app access.
    Denied,
    /// Policy denies it; the user cannot change it here.
    Restricted,
    /// macOS has not asked yet; request access before opening a stream.
    NotDetermined,
}

/// This process's microphone permission.
pub(crate) fn access() -> MicrophoneAccess {
    #[cfg(target_os = "macos")]
    {
        macos::access()
    }
    #[cfg(not(target_os = "macos"))]
    {
        MicrophoneAccess::Authorized
    }
}

/// Whether a capture stream may be opened; macOS asks before it is allowed.
pub(crate) fn allows_capture() -> bool {
    access() == MicrophoneAccess::Authorized
}

/// Asks the OS for microphone access, resolving once the user has answered.
pub(crate) async fn request() -> MicrophoneAccess {
    #[cfg(target_os = "macos")]
    {
        macos::request().await
    }
    #[cfg(not(target_os = "macos"))]
    {
        MicrophoneAccess::Authorized
    }
}

#[cfg(target_os = "macos")]
mod macos {
    use block2::RcBlock;
    use objc2::runtime::Bool;
    use objc2_av_foundation::{AVAuthorizationStatus, AVCaptureDevice, AVMediaTypeAudio};
    use tokio::sync::oneshot;

    use super::MicrophoneAccess;

    /// AVFoundation's answer for audio capture.
    pub(super) fn access() -> MicrophoneAccess {
        // Safety: AVMediaTypeAudio is a constant AVFoundation initializes
        // before the app runs; a missing value is not a denial.
        let Some(media) = (unsafe { AVMediaTypeAudio }) else {
            return MicrophoneAccess::Authorized;
        };
        // Safety: the selector reads this process's permission and borrows
        // only that constant.
        let status = unsafe { AVCaptureDevice::authorizationStatusForMediaType(media) };
        if status == AVAuthorizationStatus::Authorized {
            MicrophoneAccess::Authorized
        } else if status == AVAuthorizationStatus::Denied {
            MicrophoneAccess::Denied
        } else if status == AVAuthorizationStatus::Restricted {
            MicrophoneAccess::Restricted
        } else {
            MicrophoneAccess::NotDetermined
        }
    }

    /// Shows the system prompt and resolves with what the user chose.
    ///
    /// Asking here, before any stream is opened, keeps the CoreAudio open path
    /// out of the wait: macOS blocks it until the prompt is answered.
    pub(super) async fn request() -> MicrophoneAccess {
        if access() != MicrophoneAccess::NotDetermined {
            return access();
        }
        // Safety: AVMediaTypeAudio is the constant above.
        let Some(media) = (unsafe { AVMediaTypeAudio }) else {
            return MicrophoneAccess::Authorized;
        };

        let (sender, receiver) = oneshot::channel();
        // The block may be called more than once in theory; the first answer
        // wins and later ones have nothing left to send.
        let sender = std::sync::Mutex::new(Some(sender));
        let handler = RcBlock::new(move |_granted: Bool| {
            if let Some(sender) = sender.lock().unwrap().take() {
                let _ = sender.send(access());
            }
        });
        // Safety: AVFoundation copies the block and calls it once.
        unsafe {
            AVCaptureDevice::requestAccessForMediaType_completionHandler(media, &handler);
        }

        receiver.await.unwrap_or_else(|_| access())
    }
}
