//! Capture devices, as TSX sees them: cpal's PipeWire host, with the device
//! behind its synthetic `default_input` resolved through WirePlumber.

use std::sync::Mutex;

use anyhow::{Result, anyhow};
use cpal::traits::{DeviceTrait, HostTrait};
use nsh_core::prelude::*;
use tokio::sync::mpsc;

mod capture;
mod level;

#[cfg(target_os = "linux")]
mod pipewire_default;

/// cpal's synthetic input device, which follows the system default.
const DEFAULT_INPUT_NODE: &str = "input_default";

/// The open capture stream, if one is running. One at a time: devices are
/// shared, and a translation session takes over the meter's stream.
static CAPTURE: Mutex<Option<capture::OpenStream>> = Mutex::new(None);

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
    /// shows the meter can call it whenever its selection changes. A stream a
    /// translation session owns is never replaced.
    pub fn start_input_monitor(id: String) -> Result<()> {
        let previous = {
            let mut capture = CAPTURE.lock().unwrap();
            if let Some(current) = capture.as_ref()
                && current.is_running()
                && (current.has_sink() || current.device_id() == id)
            {
                return Ok(());
            }
            capture.take()
        };
        // Dropping a stream joins its worker thread: do it outside the lock.
        drop(previous);

        let device = find_device(&id)?;
        let opened = capture::open(&device, id, None)?;
        *CAPTURE.lock().unwrap() = Some(opened);
        Ok(())
    }

    /// Stops level metering, if it is running.
    ///
    /// A translation session's stream keeps running: the session stops it.
    pub fn stop_input_monitor() {
        let previous = {
            let mut capture = CAPTURE.lock().unwrap();
            if capture.as_ref().is_some_and(capture::OpenStream::has_sink) {
                return;
            }
            capture.take()
        };
        drop(previous);
    }

    /// The current input level in dBFS, from `-60` (silence) to `0` (full
    /// scale), or `None` while no meter stream is running.
    pub fn get_input_level() -> Option<f32> {
        CAPTURE
            .lock()
            .unwrap()
            .as_ref()
            .and_then(capture::OpenStream::level_db)
    }
}

/// What a translation session needs to read its capture stream.
pub(crate) struct CaptureFormat {
    /// The device's capture rate in Hz.
    pub(crate) sample_rate: u32,
}

/// Takes over capture on `id` for a translation session, feeding `sink` mono
/// blocks at the device's rate.
pub(crate) fn start_session_capture(
    id: &str,
    sink: mpsc::Sender<Vec<f32>>,
) -> Result<CaptureFormat> {
    let previous = CAPTURE.lock().unwrap().take();
    // Dropping a stream joins its worker thread: do it outside the lock.
    drop(previous);

    let device = find_device(id)?;
    let opened = capture::open(&device, id.to_owned(), Some(sink))?;
    let format = CaptureFormat {
        sample_rate: opened.sample_rate(),
    };
    *CAPTURE.lock().unwrap() = Some(opened);
    Ok(format)
}

/// Stops the translation session's capture stream, if it is open.
pub(crate) fn stop_session_capture() {
    let previous = CAPTURE.lock().unwrap().take();
    drop(previous);
}

/// Whether the session's capture stream is still delivering audio.
pub(crate) fn session_capture_running() -> bool {
    CAPTURE
        .lock()
        .unwrap()
        .as_ref()
        .is_some_and(capture::OpenStream::is_running)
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
