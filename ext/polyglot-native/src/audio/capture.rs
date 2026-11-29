//! The capture stream behind the input meter.
//!
//! `open` is the only place a cpal input stream is built, so the Soniox
//! session can later take over the same `LevelTap` instead of opening a
//! second microphone on the same device.

use std::{
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, AtomicU32, Ordering},
    },
    time::Instant,
};

use anyhow::{Result, anyhow};
use cpal::{
    FromSample, SampleFormat, SizedSample, Stream, StreamConfig,
    traits::{DeviceTrait, StreamTrait},
};

use super::level;

/// What the audio callback publishes, and the getter reads.
pub(crate) struct LevelTap {
    /// The last block's linear RMS, as `f32` bits.
    rms: AtomicU32,
    /// Cleared when the stream stops or errors, so the meter reads nothing.
    running: AtomicBool,
    /// Attack/release state; touched by the polling getter, never the callback.
    smoothing: Mutex<level::Smoothing>,
}

impl LevelTap {
    fn new() -> Self {
        Self {
            rms: AtomicU32::new(0.0f32.to_bits()),
            running: AtomicBool::new(true),
            smoothing: Mutex::new(level::Smoothing::default()),
        }
    }

    /// Publishes a block's linear RMS. Runs on the real-time audio thread:
    /// atomics only, no locks, allocation, or logging.
    fn publish(&self, rms: f32) {
        self.rms.store(rms.to_bits(), Ordering::Relaxed);
    }

    /// Stops reporting a level; the last block is no longer current.
    fn stop(&self) {
        self.running.store(false, Ordering::Relaxed);
    }

    /// The smoothed input level in dBFS, or `None` when nothing is captured.
    pub(crate) fn level_db(&self) -> Option<f32> {
        if !self.running.load(Ordering::Relaxed) {
            return None;
        }
        let rms = f32::from_bits(self.rms.load(Ordering::Relaxed));
        Some(self.smoothing.lock().unwrap().read(rms, Instant::now()))
    }
}

/// A running capture stream and the meter reading it feeds.
pub(crate) struct OpenStream {
    /// The id [`super::Audio::get_audio_devices`] gave the device.
    id: String,
    tap: Arc<LevelTap>,
    /// Dropping this stops capture.
    _stream: Stream,
}

impl OpenStream {
    pub(crate) fn device_id(&self) -> &str {
        &self.id
    }

    /// Whether the stream is still delivering audio.
    pub(crate) fn is_running(&self) -> bool {
        self.tap.running.load(Ordering::Relaxed)
    }

    pub(crate) fn level_db(&self) -> Option<f32> {
        self.tap.level_db()
    }
}

impl Drop for OpenStream {
    fn drop(&mut self) {
        self.tap.stop();
    }
}

/// Opens `device` for level metering, at the format it prefers.
pub(crate) fn open(device: &cpal::Device, id: String) -> Result<OpenStream> {
    let supported = device.default_input_config()?;
    let config = supported.config();
    let tap = Arc::new(LevelTap::new());

    // Level metering does not care about rate or channel count: every sample
    // counts in the same power average. Only the sample type has to match.
    let stream = match supported.sample_format() {
        SampleFormat::F32 => build::<f32>(device, config, tap.clone())?,
        SampleFormat::F64 => build::<f64>(device, config, tap.clone())?,
        SampleFormat::I8 => build::<i8>(device, config, tap.clone())?,
        SampleFormat::I16 => build::<i16>(device, config, tap.clone())?,
        SampleFormat::I32 => build::<i32>(device, config, tap.clone())?,
        SampleFormat::I64 => build::<i64>(device, config, tap.clone())?,
        SampleFormat::U8 => build::<u8>(device, config, tap.clone())?,
        SampleFormat::U16 => build::<u16>(device, config, tap.clone())?,
        SampleFormat::U32 => build::<u32>(device, config, tap.clone())?,
        SampleFormat::U64 => build::<u64>(device, config, tap.clone())?,
        other => {
            return Err(anyhow!(
                "input device reports an unsupported sample format: {other:?}"
            ));
        }
    };
    stream.play()?;

    Ok(OpenStream {
        id,
        tap,
        _stream: stream,
    })
}

/// Builds the input stream for sample type `T`, feeding `tap`.
fn build<T>(device: &cpal::Device, config: StreamConfig, tap: Arc<LevelTap>) -> Result<Stream>
where
    T: SizedSample + Send + 'static,
    f32: FromSample<T>,
{
    let errors = tap.clone();
    let stream = device.build_input_stream::<T, _, _>(
        config,
        move |data, _| tap.publish(level::rms(data)),
        move |error| {
            // A lost device reports here; the meter must stop rather than
            // freeze on its last reading.
            errors.stop();
            eprintln!("polyglot: input monitor stopped: {error}");
        },
        None,
    )?;
    Ok(stream)
}
