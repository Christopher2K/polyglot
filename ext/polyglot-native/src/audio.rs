//! Capture devices, as TSX sees them: cpal's PipeWire host, with the device
//! behind its synthetic `default_input` resolved through WirePlumber.

use std::sync::Mutex;

use anyhow::{Result, anyhow};
use cpal::traits::{DeviceTrait, HostTrait};
use nsh_core::prelude::*;

mod capture;
mod level;

#[cfg(target_os = "linux")]
mod pipewire_default;

/// cpal's synthetic input device, which follows the system default.
const DEFAULT_INPUT_NODE: &str = "input_default";

/// The meter stream, if one is open. One at a time: devices are shared.
static MONITOR: Mutex<Option<capture::OpenStream>> = Mutex::new(None);

/// One capture device, as TSX sees it.
#[class]
pub struct InputDevice {
    id: String,
    name: String,
    is_default: bool,
}

#[class]
impl InputDevice {
    /// The device's unique ID
    #[getter]
    pub fn id(&self) -> String {
        self.id.clone()
    }

    /// The device's name.
    #[getter]
    pub fn name(&self) -> String {
        self.name.clone()
    }

    /// Whether it is the system default input device.
    #[getter]
    pub fn is_default(&self) -> bool {
        self.is_default
    }
}

/// Audio devices, through cpal's host.
#[module]
pub struct Audio;

#[module]
impl Audio {
    /// The system's capture devices.
    pub fn get_audio_devices() -> Result<Vec<Instance<InputDevice>>> {
        let host = cpal::default_host();
        let fallback_default = host.default_input_device();
        #[cfg(target_os = "linux")]
        let default_node = pipewire_default::default_source_node();
        #[cfg(not(target_os = "linux"))]
        let default_node: Option<String> = None;

        let devices: Vec<(String, cpal::Device)> = host
            .input_devices()?
            .map(|device| {
                let node = device.id().map(|id| id.id().to_owned()).unwrap_or_default();
                (node, device)
            })
            .collect();

        // cpal's `default_input` placeholder names no hardware: label it with
        // the device PipeWire routes new captures to.
        let default_label = default_node.as_ref().and_then(|node| {
            devices
                .iter()
                .find(|(name, _)| name == node)
                .map(|(_, device)| label(device))
        });

        Ok(devices
            .into_iter()
            .map(|(node, device)| {
                let is_default = match default_node.as_deref() {
                    Some(name) => node == name || node == DEFAULT_INPUT_NODE,
                    None => fallback_default.as_ref() == Some(&device),
                };
                let name = if node == DEFAULT_INPUT_NODE {
                    default_label.clone().unwrap_or_else(|| label(&device))
                } else {
                    label(&device)
                };
                InputDevice {
                    id: node,
                    name,
                    is_default,
                }
            })
            .filter_map(|device| {
                // Filter out unknown nodes / pipewire default stuff
                if device.name == "unknown" || device.name.starts_with("default") {
                    return None;
                }
                Some(Instance::new(device))
            })
            .collect())
    }

    /// Starts level metering on the device `id`, replacing any other stream.
    ///
    /// Idempotent for the device already being metered, so the screen that
    /// shows the meter can call it whenever its selection changes.
    pub fn start_input_monitor(id: String) -> Result<()> {
        let previous = {
            let mut monitor = MONITOR.lock().unwrap();
            let current = monitor.as_ref();
            if current.is_some_and(|open| open.device_id() == id && open.is_running()) {
                return Ok(());
            }
            monitor.take()
        };
        // Dropping a stream joins its worker thread: do it outside the lock.
        drop(previous);

        let device = find_device(&id)?;
        let opened = capture::open(&device, id)?;
        *MONITOR.lock().unwrap() = Some(opened);
        Ok(())
    }

    /// Stops level metering, if it is running.
    pub fn stop_input_monitor() {
        let previous = MONITOR.lock().unwrap().take();
        drop(previous);
    }

    /// The current input level in dBFS, from `-60` (silence) to `0` (full
    /// scale), or `None` while no meter stream is running.
    pub fn get_input_level() -> Option<f32> {
        MONITOR
            .lock()
            .unwrap()
            .as_ref()
            .and_then(capture::OpenStream::level_db)
    }
}

/// The enumerated device with `id`, resolved the same way
/// [`Audio::get_audio_devices`] names them.
fn find_device(id: &str) -> Result<cpal::Device> {
    cpal::default_host()
        .input_devices()?
        .find(|device| device.id().is_ok_and(|device_id| device_id.id() == id))
        .ok_or_else(|| anyhow!("no input device with id {id:?}"))
}

/// A device's display name, or `"unknown"` when PipeWire has none.
fn label(device: &cpal::Device) -> String {
    device
        .description()
        .map(|description| description.name().to_owned())
        .unwrap_or_else(|_| "unknown".to_owned())
}
