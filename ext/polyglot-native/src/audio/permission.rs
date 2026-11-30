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
    /// macOS has not asked yet; opening a stream shows the prompt.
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

/// Whether a capture stream may be opened; macOS asks while undecided.
pub(crate) fn allows_capture() -> bool {
    matches!(
        access(),
        MicrophoneAccess::Authorized | MicrophoneAccess::NotDetermined
    )
}

#[cfg(target_os = "macos")]
mod macos {
    use objc2_av_foundation::{AVAuthorizationStatus, AVCaptureDevice, AVMediaTypeAudio};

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
}
