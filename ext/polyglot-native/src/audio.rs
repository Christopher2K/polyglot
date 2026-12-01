//! Capture devices, as TSX sees them.
//!
//! On Linux this is cpal's PipeWire host, with the device behind its synthetic
//! `default_input` resolved through WirePlumber; other platforms use cpal's
//! native host.

use std::sync::Mutex;

use anyhow::{Result, anyhow};
use cpal::traits::{DeviceTrait, HostTrait};
use nsh_core::prelude::*;
use tokio::sync::mpsc;

mod capture;
mod level;
mod permission;

#[cfg(target_os = "linux")]
mod pipewire_default;

pub use permission::MicrophoneAccess;

/// cpal's synthetic input device, which follows the system default.
#[cfg(target_os = "linux")]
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

/// What happened when the meter stream was asked to start.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, PropEnum)]
pub enum MonitorStatus {
    /// The stream is running.
    #[default]
    Running,
    /// The OS denies microphone access; nothing was opened.
    PermissionDenied,
    /// The device is no longer enumerated.
    DeviceMissing,
    /// The device could not be opened; it is busy, gone, or unsupported.
    Unavailable,
}

#[module]
impl Audio {
    /// The system's capture devices.
    pub fn get_audio_devices() -> Result<Vec<Instance<InputDevice>>> {
        let host = cpal::default_host();
        let fallback_default = host.default_input_device();
        #[cfg(target_os = "linux")]
        let default_node = pipewire_default::default_source_node();

        // A device without a readable id has no key the controller can use;
        // skipping it keeps every enumerated device uniquely addressable
        // instead of sharing one empty id.
        let devices: Vec<(String, cpal::Device)> = host
            .input_devices()?
            .filter_map(|device| {
                let node = device.id().ok().map(|id| id.id().to_owned())?;
                (!node.is_empty()).then_some((node, device))
            })
            .collect();

        // cpal's `default_input` placeholder names no hardware: label it with
        // the device PipeWire routes new captures to.
        #[cfg(target_os = "linux")]
        let default_label = default_node.as_ref().and_then(|node| {
            devices
                .iter()
                .find(|(name, _)| name == node)
                .map(|(_, device)| label(device))
        });

        let devices: Vec<InputDevice> = devices
            .into_iter()
            .map(|(node, device)| {
                #[cfg(target_os = "linux")]
                let is_default = match default_node.as_deref() {
                    Some(name) => node == name || node == DEFAULT_INPUT_NODE,
                    None => fallback_default.as_ref() == Some(&device),
                };
                #[cfg(not(target_os = "linux"))]
                let is_default = fallback_default.as_ref() == Some(&device);

                #[cfg(target_os = "linux")]
                let name = if node == DEFAULT_INPUT_NODE {
                    default_label.clone().unwrap_or_else(|| label(&device))
                } else {
                    label(&device)
                };
                #[cfg(not(target_os = "linux"))]
                let name = label(&device);

                InputDevice {
                    id: node,
                    name,
                    is_default,
                }
            })
            .collect();

        // cpal-PipeWire lists placeholder and unknown nodes that name no
        // hardware; CoreAudio and WASAPI devices are always real.
        #[cfg(target_os = "linux")]
        let devices = devices
            .into_iter()
            .filter(|device| device.name != "unknown" && !device.name.starts_with("default"));
        #[cfg(not(target_os = "linux"))]
        let devices = devices.into_iter();

        Ok(devices.map(Instance::new).collect())
    }

    /// What the OS says about this app's microphone access.
    ///
    /// Only macOS asks; elsewhere capture either opens or fails on its own.
    pub fn get_microphone_access() -> MicrophoneAccess {
        permission::access()
    }

    /// Asks for microphone access and resolves once the user has answered.
    ///
    /// macOS shows its prompt here instead of while a capture stream opens,
    /// which the system blocks until the prompt is answered.
    pub async fn request_microphone_access() -> MicrophoneAccess {
        permission::request().await
    }

    /// Starts level metering on the device `id`, replacing any other stream.
    ///
    /// Idempotent for the device already being metered, so the screen that
    /// shows the meter can call it whenever its selection changes. A stream a
    /// translation session owns is never replaced.
    pub fn start_input_monitor(id: String) -> MonitorStatus {
        if !permission::allows_capture() {
            // A meter stream opened before the denial would read silence as a
            // quiet microphone; a session's stream stays the session's to stop.
            let previous = {
                let mut capture = CAPTURE.lock().unwrap();
                if capture.as_ref().is_some_and(capture::OpenStream::has_sink) {
                    return MonitorStatus::PermissionDenied;
                }
                capture.take()
            };
            drop(previous);
            return MonitorStatus::PermissionDenied;
        }

        let previous = {
            let mut capture = CAPTURE.lock().unwrap();
            if let Some(current) = capture.as_ref()
                && current.is_running()
                && (current.has_sink() || current.device_id() == id)
            {
                return MonitorStatus::Running;
            }
            capture.take()
        };
        // Dropping a stream joins its worker thread: do it outside the lock.
        drop(previous);

        let Ok(device) = find_device(&id) else {
            return MonitorStatus::DeviceMissing;
        };
        let Ok(opened) = capture::open(&device, id, None) else {
            return MonitorStatus::Unavailable;
        };
        *CAPTURE.lock().unwrap() = Some(opened);
        MonitorStatus::Running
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

/// Why a translation session could not open its microphone.
pub(crate) enum CaptureStartError {
    /// The OS denies microphone access.
    PermissionDenied,
    /// The device is gone, busy, or unreadable.
    Unavailable,
}

/// Takes over capture on `id` for a translation session, feeding `sink` mono
/// blocks at the device's rate.
pub(crate) fn start_session_capture(
    id: &str,
    sink: mpsc::Sender<Vec<f32>>,
) -> Result<CaptureFormat, CaptureStartError> {
    // On macOS a denied app would get a silent stream and Soniox would hear
    // nothing for the whole session; refuse before the provider connects.
    if !permission::allows_capture() {
        return Err(CaptureStartError::PermissionDenied);
    }

    let previous = CAPTURE.lock().unwrap().take();
    // Dropping a stream joins its worker thread: do it outside the lock.
    drop(previous);

    let device = find_device(id).map_err(|_| CaptureStartError::Unavailable)?;
    let opened = capture::open(&device, id.to_owned(), Some(sink))
        .map_err(|_| CaptureStartError::Unavailable)?;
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
    if id.is_empty() {
        return Err(anyhow!("no input device with an empty id"));
    }
    cpal::default_host()
        .input_devices()?
        .find(|device| device.id().is_ok_and(|device_id| device_id.id() == id))
        .ok_or_else(|| anyhow!("no input device with id {id:?}"))
}

/// A device's display name, or `"unknown"` when the host has none.
fn label(device: &cpal::Device) -> String {
    device
        .description()
        .map(|description| description.name().to_owned())
        .unwrap_or_else(|_| "unknown".to_owned())
}
