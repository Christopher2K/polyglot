//! Input level math: interleaved samples in, dBFS out.
//!
//! The audio callback measures one block and publishes its linear RMS; the
//! smoothing that makes the meter readable runs in the polling getter, off
//! the real-time thread.

use std::time::{Duration, Instant};

use cpal::{FromSample, Sample};

/// The quietest level the meter reports: silence, as far as it is concerned.
pub(crate) const FLOOR_DB: f32 = -60.0;

/// Full scale.
pub(crate) const CEILING_DB: f32 = 0.0;

/// How quickly the meter follows a rise.
const ATTACK: Duration = Duration::from_millis(30);

/// How quickly it falls.
const RELEASE: Duration = Duration::from_millis(300);

/// The linear RMS of interleaved samples in any format the device delivers.
pub(crate) fn rms<T>(samples: &[T]) -> f32
where
    T: Sample,
    f32: FromSample<T>,
{
    if samples.is_empty() {
        return 0.0;
    }

    let mut sum = 0.0f64;
    for &sample in samples {
        let value: f32 = sample.to_sample();
        sum += f64::from(value) * f64::from(value);
    }
    (sum / samples.len() as f64).sqrt() as f32
}

/// An RMS in dBFS, clamped to the meter's range.
pub(crate) fn to_db(rms: f32) -> f32 {
    let db = 20.0 * rms.max(1e-6).log10();
    if db.is_finite() {
        db.clamp(FLOOR_DB, CEILING_DB)
    } else {
        FLOOR_DB
    }
}

/// Attack/release smoothing over successive readings.
#[derive(Default)]
pub(crate) struct Smoothing {
    /// The smoothed linear RMS.
    level: f32,
    /// When the previous reading was folded in.
    last: Option<Instant>,
}

impl Smoothing {
    /// Folds `rms` into the smoothed level and returns it in dBFS.
    ///
    /// The first reading is adopted outright, so the meter starts where the
    /// microphone is instead of ramping up from silence.
    pub(crate) fn read(&mut self, rms: f32, now: Instant) -> f32 {
        let Some(last) = self.last.replace(now) else {
            self.level = rms;
            return to_db(rms);
        };

        let elapsed = now.saturating_duration_since(last).as_secs_f32();
        let time_constant = if rms > self.level { ATTACK } else { RELEASE };
        let alpha = (1.0 - (-elapsed / time_constant.as_secs_f32()).exp()).clamp(0.0, 1.0);
        self.level += (rms - self.level) * alpha;
        to_db(self.level)
    }
}
