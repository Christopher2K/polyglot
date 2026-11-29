//! The app's Rust, an nshm of its own (`nsh.json` `"dependencies"`): what
//! `App.tsx` imports from `polyglot-native`. Their TypeScript declarations are
//! generated from these types into `.nsh/types/polyglot-native.d.ts`.

use nsh_core::prelude::*;

mod audio;
mod balance;
mod clipboard;
mod fonts;
mod lifecycle;
mod overlay;
mod secrets;
mod soniox;
mod state;
mod translation;

/// What the nshm exports to TSX, imported from `polyglot-native`.
#[native_module("polyglot-native")]
fn native(registry: &mut Registry) {
    registry
        .class::<audio::InputDevice>()
        .class::<fonts::SystemFont>()
        .module::<audio::Audio>()
        .module::<balance::Balance>()
        .module::<clipboard::Clipboard>()
        .module::<fonts::Fonts>()
        .module::<lifecycle::Lifecycle>()
        .module::<overlay::Overlay>()
        .module::<secrets::Credentials>()
        .module::<state::LiveStateModule>()
        .module::<translation::Translation>();
}
