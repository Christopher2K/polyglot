//! Clipboard writes that need no controller window.
//!
//! NSH's TSX `Clipboard` goes through GDK, which on Wayland only writes from a
//! mapped, focused toplevel: a hidden tray app silently loses the copy.
//! Data-control serves the clipboard without a surface, and X11 falls back to
//! its own selection owner. The client stays alive so pastes keep working.

use nsh_core::prelude::*;

#[cfg(target_os = "linux")]
use std::sync::{Mutex, OnceLock};

#[cfg(target_os = "linux")]
static BOARD: OnceLock<Mutex<Option<arboard::Clipboard>>> = OnceLock::new();

#[cfg(target_os = "linux")]
fn board() -> &'static Mutex<Option<arboard::Clipboard>> {
    BOARD.get_or_init(|| Mutex::new(arboard::Clipboard::new().ok()))
}

/// The system clipboard, written without needing a controller window.
#[module]
pub struct Clipboard;

#[module]
impl Clipboard {
    /// Puts `text` on the clipboard. Returns whether the platform took it;
    /// callers fall back to NSH's clipboard when it did not.
    pub fn write_text(text: String) -> bool {
        #[cfg(target_os = "linux")]
        {
            let mut board = board().lock().unwrap();
            if board.is_none() {
                *board = arboard::Clipboard::new().ok();
            }
            match board.as_mut() {
                Some(board) => board.set_text(text).is_ok(),
                None => false,
            }
        }
        #[cfg(not(target_os = "linux"))]
        {
            let _ = text;
            false
        }
    }
}
