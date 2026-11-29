use nsh_core::prelude::*;
use std::sync::{OnceLock, RwLock};

#[allow(dead_code)]
#[derive(Clone, Debug, Default, Eq, PartialEq, Copy, PropEnum)]
pub enum AvailableLanguage {
    #[default]
    Fr,
    En,
}

#[derive(Clone, Debug, Default)]
pub struct LiveState {
    /// Audio input identifier
    pub selected_audio_input: Option<String>,
}
impl LiveState {
    pub fn new() -> Self {
        Self {
            selected_audio_input: None,
        }
    }
}

static LIVE: OnceLock<RwLock<LiveState>> = OnceLock::new();
fn live() -> &'static RwLock<LiveState> {
    LIVE.get_or_init(|| RwLock::new(LiveState::new()))
}

#[module]
pub struct LiveStateModule;

#[module]
impl LiveStateModule {
    pub fn get_selected_audio_input() -> Option<String> {
        live().read().unwrap().selected_audio_input.clone()
    }

    pub fn set_selected_audio_input(id: Option<String>) {
        live().write().unwrap().selected_audio_input = id;
    }
}
