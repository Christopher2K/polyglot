//! The owned shutdown path behind Quit.
//!
//! The controller hides its window to the tray; only an explicit Quit tears
//! the app down. That path belongs here, in Rust, so capture, the provider
//! stream, captions, and the overlay server close in order before the host
//! exits.

use nsh_core::prelude::*;

/// The app lifecycle, as the controller drives it.
#[module]
pub struct Lifecycle;

#[module]
impl Lifecycle {
    /// Stops the session, drops its captions, and closes the overlay server.
    pub async fn shutdown() {
        crate::balance::Balance::set_visible(false);
        crate::translation::shutdown().await;
        let _ = crate::overlay::Overlay::stop().await;
    }
}
