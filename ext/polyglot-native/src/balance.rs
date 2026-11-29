//! Organization balance cache, refresh, and the visible-only poller.

use std::sync::{
    Mutex, OnceLock,
    atomic::{AtomicBool, Ordering},
};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use nsh_core::prelude::*;
use secrecy::ExposeSecret;

use crate::secrets::{
    CredentialError, CredentialPresence, organization_key, organization_presence,
};
use crate::soniox::{BalanceCheck, BalanceData, fetch_balance};

/// The normal poll interval while the controller is visible.
const POLL_INTERVAL: Duration = Duration::from_secs(5 * 60);
/// The first rate-limit backoff.
const RATE_LIMIT_BACKOFF: Duration = Duration::from_secs(15 * 60);
/// The longest rate-limit backoff.
const RATE_LIMIT_MAX: Duration = Duration::from_secs(60 * 60);

/// How a balance refresh ended.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, PropEnum)]
pub enum BalanceOutcome {
    /// No organization key is configured.
    #[default]
    MissingKey,
    /// The balance was refreshed.
    Updated,
    /// Secure storage is locked.
    StorageLocked,
    /// Secure storage is unavailable.
    StorageUnavailable,
    /// Soniox rejected the organization key.
    Invalid,
    /// The key cannot read organization balance.
    Permission,
    /// The organization is out of funds or over budget.
    Billing,
    /// Soniox rate-limited the read.
    RateLimited,
    /// The read never reached Soniox.
    Network,
    /// Soniox did not answer in time.
    Timeout,
    /// Soniox returned a server or protocol error.
    Server,
}

/// The latest prepaid balance, with explicit freshness.
#[derive(Debug, Clone, Default, PartialEq, JsObject)]
pub struct BalanceState {
    /// Prepaid balance left to spend, as a decimal string.
    pub available_balance_usd: Option<String>,
    /// The granted part of the balance, as a decimal string.
    pub free_balance_usd: Option<String>,
    /// Prepaid balance spent so far, as a decimal string.
    pub used_balance_usd: Option<String>,
    /// Usage is invoiced instead of drawn from the prepaid balance.
    pub invoice_billing_enabled: bool,
    /// The prepaid balance is spent and requests are refused.
    pub balance_exhausted: bool,
    /// The balance is topped up automatically.
    pub autopay_enabled: bool,
    /// The last payment attempt failed.
    pub has_payment_error: bool,
    /// Successful update time, in Unix milliseconds.
    pub updated_at_ms: Option<f64>,
    /// A later refresh failed and the values above are old.
    pub stale: bool,
    /// Why the latest refresh failed, if it did.
    pub last_error: Option<BalanceOutcome>,
}

/// One refresh result.
#[derive(Debug, Clone, Default, PartialEq, JsObject)]
pub struct BalanceResult {
    /// What happened.
    pub outcome: BalanceOutcome,
    /// The cache after the attempt.
    pub state: BalanceState,
}

static STATE: OnceLock<Mutex<BalanceState>> = OnceLock::new();
static REFRESH_LOCK: OnceLock<tokio::sync::Mutex<()>> = OnceLock::new();
static STARTED: OnceLock<()> = OnceLock::new();
static VISIBLE: AtomicBool = AtomicBool::new(true);
static WAKE: OnceLock<tokio::sync::Notify> = OnceLock::new();
static NEXT: OnceLock<Mutex<Option<Instant>>> = OnceLock::new();
static BACKOFF: OnceLock<Mutex<Duration>> = OnceLock::new();

fn state() -> &'static Mutex<BalanceState> {
    STATE.get_or_init(|| Mutex::new(BalanceState::default()))
}

fn refresh_lock() -> &'static tokio::sync::Mutex<()> {
    REFRESH_LOCK.get_or_init(|| tokio::sync::Mutex::new(()))
}

fn wake() -> &'static tokio::sync::Notify {
    WAKE.get_or_init(tokio::sync::Notify::new)
}

fn next_poll() -> &'static Mutex<Option<Instant>> {
    NEXT.get_or_init(|| Mutex::new(None))
}

fn backoff() -> &'static Mutex<Duration> {
    BACKOFF.get_or_init(|| Mutex::new(RATE_LIMIT_BACKOFF))
}

fn now_ms() -> f64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0.0, |duration| duration.as_millis() as f64)
}

fn schedule_after(delay: Duration) {
    *next_poll().lock().unwrap() = Some(Instant::now() + delay);
}

fn schedule_now() {
    *next_poll().lock().unwrap() = Some(Instant::now());
}

/// Store a verified balance and wake the poller to adopt its new schedule.
pub(crate) fn record_snapshot(data: BalanceData) -> BalanceState {
    let mut current = state().lock().unwrap();
    current.available_balance_usd = Some(data.available_balance_usd);
    current.free_balance_usd = Some(data.free_balance_usd);
    current.used_balance_usd = Some(data.used_balance_usd);
    current.invoice_billing_enabled = data.invoice_billing_enabled;
    current.balance_exhausted = data.balance_exhausted;
    current.autopay_enabled = data.autopay_enabled;
    current.has_payment_error = data.has_payment_error;
    current.updated_at_ms = Some(now_ms());
    current.stale = false;
    current.last_error = None;
    *backoff().lock().unwrap() = RATE_LIMIT_BACKOFF;
    schedule_after(POLL_INTERVAL);
    let snapshot = current.clone();
    drop(current);
    wake().notify_one();
    snapshot
}

/// Forget the current balance when the organization key is removed.
pub(crate) fn clear() {
    *state().lock().unwrap() = BalanceState::default();
    *next_poll().lock().unwrap() = None;
    *backoff().lock().unwrap() = RATE_LIMIT_BACKOFF;
    wake().notify_one();
}

fn state_snapshot() -> BalanceState {
    state().lock().unwrap().clone()
}

fn failure(outcome: BalanceOutcome) -> BalanceResult {
    let mut current = state().lock().unwrap();
    current.last_error = Some(outcome);
    if current.updated_at_ms.is_some() {
        current.stale = true;
    }
    let delay = if outcome == BalanceOutcome::RateLimited {
        let mut current_backoff = backoff().lock().unwrap();
        let delay = *current_backoff;
        *current_backoff = (*current_backoff * 2).min(RATE_LIMIT_MAX);
        delay
    } else {
        POLL_INTERVAL
    };
    schedule_after(delay);
    BalanceResult {
        outcome,
        state: current.clone(),
    }
}

fn credential_failure(error: CredentialError) -> BalanceOutcome {
    match error {
        CredentialError::Missing => BalanceOutcome::MissingKey,
        CredentialError::Locked => BalanceOutcome::StorageLocked,
        CredentialError::Unavailable | CredentialError::Failed => {
            BalanceOutcome::StorageUnavailable
        }
    }
}

/// Refresh once, serialized against the poller.
async fn refresh_now() -> BalanceResult {
    let _guard = refresh_lock().lock().await;

    let key = match organization_key().await {
        Ok(key) => key,
        Err(error) => return failure(credential_failure(error)),
    };

    let check = fetch_balance(key.expose_secret()).await;
    drop(key);

    match check {
        BalanceCheck::Ok(data) => {
            let state = record_snapshot(data);
            BalanceResult {
                outcome: BalanceOutcome::Updated,
                state,
            }
        }
        BalanceCheck::Invalid => failure(BalanceOutcome::Invalid),
        BalanceCheck::Permission => failure(BalanceOutcome::Permission),
        BalanceCheck::Billing => failure(BalanceOutcome::Billing),
        BalanceCheck::RateLimited => failure(BalanceOutcome::RateLimited),
        BalanceCheck::Network => failure(BalanceOutcome::Network),
        BalanceCheck::Timeout => failure(BalanceOutcome::Timeout),
        BalanceCheck::Server => failure(BalanceOutcome::Server),
    }
}

/// The visible-only balance poller.
async fn poller() {
    loop {
        if !VISIBLE.load(Ordering::SeqCst) {
            wake().notified().await;
            continue;
        }

        let (presence, _) = organization_presence().await;
        if presence == CredentialPresence::Missing {
            wake().notified().await;
            continue;
        }

        let wait_until = next_poll().lock().unwrap().unwrap_or_else(Instant::now);

        tokio::select! {
            () = tokio::time::sleep_until(tokio::time::Instant::from_std(wait_until)) => {}
            () = wake().notified() => {
                continue;
            }
        }

        if !VISIBLE.load(Ordering::SeqCst) {
            continue;
        }

        let due = match *next_poll().lock().unwrap() {
            Some(next) => Instant::now() >= next,
            None => true,
        };
        if !due {
            continue;
        }

        let _ = refresh_now().await;
    }
}

fn start_poller() {
    if STARTED.set(()).is_err() {
        return;
    }
    if tokio::runtime::Handle::try_current().is_err() {
        return;
    }
    schedule_now();
    wake().notify_one();
    drop(tokio::spawn(poller()));
}
/// Organization balance and its polling lifecycle.
#[module]
pub struct Balance;

#[module]
impl Balance {
    /// Start the poller once; safe to call on every app mount.
    pub async fn start() {
        start_poller();
    }

    /// Pause polling while the controller is hidden and resume when shown.
    pub fn set_visible(visible: bool) {
        VISIBLE.store(visible, Ordering::SeqCst);
        wake().notify_one();
    }

    /// The latest cached balance without touching the network.
    pub fn get_state() -> BalanceState {
        state_snapshot()
    }

    /// Refresh now, for the manual Refresh action.
    pub async fn refresh() -> BalanceResult {
        refresh_now().await
    }
}
