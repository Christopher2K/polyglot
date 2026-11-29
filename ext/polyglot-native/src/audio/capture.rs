//! The capture stream behind the input meter and a live translation session.
//!
//! `open` is the only place a cpal input stream is built. The meter opens it
//! without a sink; a translation session opens the same device with a sink so
//! the meter keeps reading the level while its PCM leaves for Soniox.

use std::{
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, AtomicU32, Ordering},
    },
    time::Instant,
};

use anyhow::{Result, anyhow};
use cpal::{
    FromSample, Sample, SampleFormat, SizedSample, Stream, StreamConfig,
    traits::{DeviceTrait, StreamTrait},
};
use tokio::sync::mpsc;

use super::level;

/// Where a translation session receives captured audio.
///
/// Blocks are mono and arrive at the device's own rate; the session resamples
/// them to Soniox's 16 kHz. A full queue drops the block rather than stalling
/// the real-time callback.
pub(crate) type PcmSink = mpsc::Sender<Vec<f32>>;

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
    /// Whether a translation session owns this stream's audio.
    has_sink: bool,
    /// The device's capture rate in Hz.
    sample_rate: u32,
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

    /// Whether this stream feeds a translation session.
    pub(crate) fn has_sink(&self) -> bool {
        self.has_sink
    }

    /// The device's capture rate in Hz.
    pub(crate) fn sample_rate(&self) -> u32 {
        self.sample_rate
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

/// Opens `device` at the format it prefers, optionally feeding `sink`.
pub(crate) fn open(device: &cpal::Device, id: String, sink: Option<PcmSink>) -> Result<OpenStream> {
    let supported = device.default_input_config()?;
    let config = supported.config();
    let tap = Arc::new(LevelTap::new());
    let has_sink = sink.is_some();

    // Level metering does not care about rate or channel count: every sample
    // counts in the same power average. A translation sink is downmixed to
    // mono and resampled downstream, so only the sample type has to match.
    let stream = match supported.sample_format() {
        SampleFormat::F32 => build::<f32>(device, config, tap.clone(), sink)?,
        SampleFormat::F64 => build::<f64>(device, config, tap.clone(), sink)?,
        SampleFormat::I8 => build::<i8>(device, config, tap.clone(), sink)?,
        SampleFormat::I16 => build::<i16>(device, config, tap.clone(), sink)?,
        SampleFormat::I32 => build::<i32>(device, config, tap.clone(), sink)?,
        SampleFormat::I64 => build::<i64>(device, config, tap.clone(), sink)?,
        SampleFormat::U8 => build::<u8>(device, config, tap.clone(), sink)?,
        SampleFormat::U16 => build::<u16>(device, config, tap.clone(), sink)?,
        SampleFormat::U32 => build::<u32>(device, config, tap.clone(), sink)?,
        SampleFormat::U64 => build::<u64>(device, config, tap.clone(), sink)?,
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
        has_sink,
        sample_rate: config.sample_rate,
        _stream: stream,
    })
}

/// Builds the input stream for sample type `T`, feeding `tap` and `sink`.
fn build<T>(
    device: &cpal::Device,
    config: StreamConfig,
    tap: Arc<LevelTap>,
    sink: Option<PcmSink>,
) -> Result<Stream>
where
    T: SizedSample + Send + 'static,
    f32: FromSample<T>,
{
    let errors = tap.clone();
    let channels = usize::from(config.channels.max(1));
    let mut sink = sink;
    let stream = device.build_input_stream::<T, _, _>(
        config,
        move |data, _| {
            tap.publish(level::rms(data));

            let Some(sender) = sink.as_mut() else {
                return;
            };
            let mut mono = Vec::with_capacity(data.len() / channels);
            for frame in data.chunks(channels) {
                let sum: f32 = frame.iter().map(|sample| f32::from_sample(*sample)).sum();
                mono.push(sum / frame.len() as f32);
            }
            // A dropped block is a missed word, not a stalled device: the
            // session already cannot keep up when the queue is full.
            let _ = sender.try_send(mono);
        },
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
