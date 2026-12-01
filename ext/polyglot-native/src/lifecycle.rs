//! The owned shutdown path behind Quit.
//!
//! The controller hides its window to the tray; only an explicit Quit tears
//! the app down. That path belongs here, in Rust, so capture, the provider
//! stream, captions, and the overlay server close in order before the host
//! exits.

use nsh_core::prelude::*;

/// Holds macOS's no-nap activity for as long as the app runs.
///
/// A hidden app with no visible window is put on a low-power schedule, and its
/// timers stop; the session keeps streaming while the tray, which follows the
/// polled session, stays on Idle. The activity keeps those timers running.
#[cfg(target_os = "macos")]
mod activity {
    use std::sync::{Mutex, OnceLock};

    use objc2::rc::Retained;
    use objc2::runtime::ProtocolObject;
    use objc2_foundation::{NSActivityOptions, NSObjectProtocol, NSProcessInfo, NSString};

    /// An activity token kept until the app quits.
    struct Token(Retained<ProtocolObject<dyn NSObjectProtocol>>);

    // Safety: the token is an opaque handle, `endActivity:` is accepted on any
    // thread, and the handle is only read after it is stored.
    unsafe impl Send for Token {}
    unsafe impl Sync for Token {}

    /// The activity token, held until the app quits.
    static TOKEN: OnceLock<Mutex<Option<Token>>> = OnceLock::new();

    /// Begins the activity once, keeping the first token.
    pub(super) fn begin() {
        let slot = TOKEN.get_or_init(|| Mutex::new(None));
        let mut slot = slot.lock().unwrap();
        if slot.is_some() {
            return;
        }
        let reason = NSString::from_str("Capturing audio and serving the overlay while hidden");
        let info = NSProcessInfo::processInfo();
        *slot = Some(Token(info.beginActivityWithOptions_reason(
            NSActivityOptions::UserInitiatedAllowingIdleSystemSleep,
            &reason,
        )));
    }

    /// Ends the activity, if one is held.
    pub(super) fn end() {
        let Some(slot) = TOKEN.get() else {
            return;
        };
        let Some(token) = slot.lock().unwrap().take() else {
            return;
        };
        // Safety: the token came from `beginActivityWithOptions_reason`.
        unsafe { NSProcessInfo::processInfo().endActivity(&token.0) };
    }
}

#[cfg(not(target_os = "macos"))]
mod activity {
    /// No host suspends timers the same way off macOS.
    pub(super) fn begin() {}

    /// Nothing to end.
    pub(super) fn end() {}
}

/// The app lifecycle, as the controller drives it.
#[module]
pub struct Lifecycle;

#[module]
impl Lifecycle {
    /// Keeps the system from suspending the app's timers while it is hidden.
    pub fn keep_awake() {
        activity::begin();
    }

    /// Stops the session, drops its captions, and closes the overlay server.
    pub async fn shutdown() {
        activity::end();
        crate::balance::Balance::set_visible(false);
        crate::translation::shutdown().await;
        let _ = crate::overlay::Overlay::stop().await;
    }
}
