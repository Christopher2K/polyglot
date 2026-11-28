//! The app's Rust, an nshm of its own (`nsh.json` `"dependencies"`): what
//! `App.tsx` imports from `polyglot-native`. Their TypeScript declarations are
//! generated from these types into `.nsh/types/polyglot-native.d.ts`.

use anyhow::Result;
use cpal::traits::HostTrait;
use nsh_core::prelude::*;

/// What the nshm exports to TSX, imported from `polyglot-native`.
#[native_module("polyglot-native")]
fn native(registry: &mut Registry) {
    registry.class::<InputDevice>().module::<Audio>();
}

#[class]
pub struct InputDevice {
    name: String,
    is_default: bool,
}

#[class]
impl InputDevice {
    #[getter]
    pub fn name(&self) -> String {
        self.name.clone()
    }

    #[getter]
    pub fn is_default(&self) -> bool {
        self.is_default
    }
}

#[module]
pub struct Audio;

#[module]
impl Audio {
    pub fn get_audio_devices() -> Result<Vec<Instance<InputDevice>>> {
        let host = cpal::default_host();
        let default = host.default_input_device();

        return Ok(host
            .input_devices()?
            .map(|device| {
                Instance::new(InputDevice {
                    name: device.to_string(),
                    is_default: default.as_ref() == Some(&device),
                })
            })
            .collect());
    }
}
