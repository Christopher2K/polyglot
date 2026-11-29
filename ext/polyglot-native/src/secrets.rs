//! Soniox credentials: OS-store integration, masked status, and the bridge.

mod store;

use std::sync::{
    Arc, OnceLock, RwLock,
    atomic::{AtomicU64, Ordering},
};

use nsh_core::prelude::*;
use secrecy::{ExposeSecret, SecretString};
use zeroize::Zeroizing;

use crate::balance::{BalanceState, record_snapshot};
use crate::soniox::{BalanceCheck, ProjectCheck, fetch_balance, verify_project};
use store::{KeyringStore, SecretStore, StoreError, entry_name};

/// Which Soniox key is being read or written.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, PropEnum)]
pub enum CredentialKind {
    /// The project key used for real-time transcription and translation.
    #[default]
    Project,
    /// The organization key used only for balance reads.
    Organization,
}

/// Where a configured key currently lives.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, PropEnum)]
pub enum CredentialPresence {
    /// No key is stored.
    #[default]
    Missing,
    /// The key is in the OS credential store.
    Keychain,
    /// The key exists only in this process.
    Session,
    /// Storage is locked, so the entry cannot be inspected.
    Unknown,
}

/// Whether the OS credential store is usable.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, PropEnum)]
pub enum StorageState {
    /// The store is available and unlocked.
    Available,
    /// The store exists but is locked or denies access.
    Locked,
    /// No store exists in this session.
    #[default]
    Unavailable,
    /// The platform has no supported store.
    Unsupported,
}

/// The result of a credential operation.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, PropEnum)]
pub enum CredentialOutcome {
    /// The key was accepted and saved to secure storage.
    Verified,
    /// The key was accepted but its broader permissions were not confirmed.
    Configured,
    /// The key exists only for this run.
    Session,
    /// The key was removed.
    Removed,
    /// The key was empty, malformed, or had the wrong prefix.
    #[default]
    Invalid,
    /// Soniox authenticated the key but refused the requested permission.
    Permission,
    /// Soniox rate-limited the check.
    RateLimited,
    /// The key could not be sent to Soniox.
    Network,
    /// Soniox did not answer in time.
    Timeout,
    /// Soniox returned a server or protocol error.
    Server,
    /// Soniox returned a billing error.
    Billing,
    /// Secure storage was not available for this operation.
    StorageUnavailable,
    /// Secure storage failed while writing or deleting.
    StorageFailed,
    /// The operation was cancelled by the controller.
    Cancelled,
}

/// Non-secret credential state exposed to the controller.
#[derive(Debug, Clone, Default, PartialEq, JsObject)]
pub struct CredentialStatus {
    /// Whether the OS credential store is usable.
    pub storage: StorageState,
    /// Where the project key lives.
    pub project: CredentialPresence,
    /// Where the organization key lives.
    pub organization: CredentialPresence,
    /// Whether the project key was confirmed by this run's check.
    pub project_verified: bool,
    /// Whether the organization key was confirmed by this run's check.
    pub organization_verified: bool,
}

/// The result of saving or removing one credential.
#[derive(Debug, Clone, Default, PartialEq, JsObject)]
pub struct CredentialResult {
    /// What happened.
    pub outcome: CredentialOutcome,
    /// The resulting non-secret status.
    pub status: CredentialStatus,
    /// A fresh balance when the organization key was saved, or an empty one
    /// when it was removed.
    pub balance: Option<BalanceState>,
}

/// Why an internal key read failed.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum CredentialError {
    /// No key is configured.
    Missing,
    /// The credential store is locked.
    Locked,
    /// The credential store is unavailable.
    Unavailable,
    /// The stored value could not be read.
    Failed,
}

/// One stored credential's non-secret state plus an optional session key.
struct Stored {
    presence: CredentialPresence,
    verified: bool,
    memory: Option<SecretString>,
}

impl Default for Stored {
    fn default() -> Self {
        Self {
            presence: CredentialPresence::Missing,
            verified: false,
            memory: None,
        }
    }
}

/// Process-wide credential state.
struct State {
    storage: StorageState,
    initialized: bool,
    project: Stored,
    organization: Stored,
}

impl Default for State {
    fn default() -> Self {
        Self {
            storage: StorageState::Unavailable,
            initialized: false,
            project: Stored::default(),
            organization: Stored::default(),
        }
    }
}

static STATE: OnceLock<RwLock<State>> = OnceLock::new();
static STORE: OnceLock<Arc<dyn SecretStore>> = OnceLock::new();
static SAVE_LOCK: OnceLock<tokio::sync::Mutex<()>> = OnceLock::new();
static GENERATIONS: [AtomicU64; 2] = [AtomicU64::new(0), AtomicU64::new(0)];

fn state() -> &'static RwLock<State> {
    STATE.get_or_init(|| RwLock::new(State::default()))
}

fn store() -> &'static Arc<dyn SecretStore> {
    STORE.get_or_init(|| Arc::new(KeyringStore))
}

fn save_lock() -> &'static tokio::sync::Mutex<()> {
    SAVE_LOCK.get_or_init(|| tokio::sync::Mutex::new(()))
}

fn slot(kind: CredentialKind) -> usize {
    match kind {
        CredentialKind::Project => 0,
        CredentialKind::Organization => 1,
    }
}

fn generation(kind: CredentialKind) -> u64 {
    GENERATIONS[slot(kind)].load(Ordering::SeqCst)
}

fn cancel_operation(kind: CredentialKind) {
    GENERATIONS[slot(kind)].fetch_add(1, Ordering::SeqCst);
}

fn stored_mut(state: &mut State, kind: CredentialKind) -> &mut Stored {
    match kind {
        CredentialKind::Project => &mut state.project,
        CredentialKind::Organization => &mut state.organization,
    }
}

fn stored(state: &State, kind: CredentialKind) -> &Stored {
    match kind {
        CredentialKind::Project => &state.project,
        CredentialKind::Organization => &state.organization,
    }
}

fn snapshot() -> CredentialStatus {
    let state = state().read().unwrap();
    CredentialStatus {
        storage: state.storage,
        project: state.project.presence,
        organization: state.organization.presence,
        project_verified: state.project.verified,
        organization_verified: state.organization.verified,
    }
}

fn result(outcome: CredentialOutcome, balance: Option<BalanceState>) -> CredentialResult {
    CredentialResult {
        outcome,
        status: snapshot(),
        balance,
    }
}

/// Run a blocking store operation without blocking the core task.
async fn run_blocking<T: Send + 'static>(work: impl FnOnce() -> T + Send + 'static) -> Option<T> {
    if let Ok(handle) = tokio::runtime::Handle::try_current() {
        handle.spawn_blocking(work).await.ok()
    } else {
        Some(work())
    }
}

async fn probe_store() -> StorageState {
    let store = store().clone();
    run_blocking(move || store.probe())
        .await
        .unwrap_or(StorageState::Unavailable)
}

async fn read_store(user: &'static str) -> Result<Option<SecretString>, StoreError> {
    let store = store().clone();
    run_blocking(move || store.read(user))
        .await
        .unwrap_or(Err(StoreError::Failed))
}

async fn write_store(user: &'static str, secret: SecretString) -> Result<(), StoreError> {
    let store = store().clone();
    run_blocking(move || store.write(user, &secret))
        .await
        .unwrap_or(Err(StoreError::Failed))
}

async fn delete_store(user: &'static str) -> Result<(), StoreError> {
    let store = store().clone();
    run_blocking(move || store.delete(user))
        .await
        .unwrap_or(Err(StoreError::Failed))
}

/// Apply a read result without retaining the secret.
fn apply_read(
    stored: &mut Stored,
    result: Result<Option<SecretString>, StoreError>,
) -> Option<StorageState> {
    if stored.memory.is_some() {
        stored.presence = CredentialPresence::Session;
        return None;
    }

    match result {
        Ok(Some(secret)) => {
            stored.presence = CredentialPresence::Keychain;
            stored.verified = false;
            drop(secret);
            None
        }
        Ok(None) => {
            stored.presence = CredentialPresence::Missing;
            stored.verified = false;
            None
        }
        Err(StoreError::Locked) => {
            stored.presence = CredentialPresence::Unknown;
            Some(StorageState::Locked)
        }
        Err(StoreError::Unavailable) => {
            stored.presence = CredentialPresence::Unknown;
            Some(StorageState::Unavailable)
        }
        Err(StoreError::Corrupt | StoreError::Failed) => {
            stored.presence = CredentialPresence::Unknown;
            None
        }
    }
}

/// Probe the store and read both entries when it is available.
async fn initialize_locked() {
    if state().read().unwrap().initialized
        && state().read().unwrap().storage == StorageState::Available
    {
        return;
    }

    refresh_locked().await;
}

/// Re-probe the store and re-read presence without touching session keys.
async fn refresh_locked() {
    let mut storage = probe_store().await;
    let mut project = None;
    let mut organization = None;

    if storage == StorageState::Available {
        project = Some(read_store(entry_name(CredentialKind::Project)).await);
        organization = Some(read_store(entry_name(CredentialKind::Organization)).await);
    }

    let mut current = state().write().unwrap();
    if let Some(read) = project {
        if let Some(next) = apply_read(&mut current.project, read) {
            storage = next;
        }
    } else if current.project.memory.is_none() {
        current.project.presence = CredentialPresence::Unknown;
    }

    if let Some(read) = organization {
        if let Some(next) = apply_read(&mut current.organization, read) {
            storage = next;
        }
    } else if current.organization.memory.is_none() {
        current.organization.presence = CredentialPresence::Unknown;
    }

    current.storage = storage;
    current.initialized = true;
}

/// Validate and normalize a pasted key.
fn validate_key(kind: CredentialKind, raw: String) -> Result<SecretString, CredentialOutcome> {
    let raw = Zeroizing::new(raw);
    let trimmed = raw.trim();

    if trimmed.is_empty() {
        return Err(CredentialOutcome::Invalid);
    }
    if trimmed.len() > 256 {
        return Err(CredentialOutcome::Invalid);
    }
    if !trimmed
        .as_bytes()
        .iter()
        .all(|byte| byte.is_ascii_graphic())
    {
        return Err(CredentialOutcome::Invalid);
    }

    match kind {
        CredentialKind::Project if trimmed.starts_with("snx_org_") => {
            return Err(CredentialOutcome::Invalid);
        }
        CredentialKind::Organization if !trimmed.starts_with("snx_org_") => {
            return Err(CredentialOutcome::Invalid);
        }
        _ => {}
    }

    Ok(SecretString::from(trimmed.to_owned()))
}

/// Soniox credentials, with no read-back of stored values.
#[module]
pub struct Credentials;

#[module]
impl Credentials {
    /// Current non-secret credential and storage state.
    pub async fn get_status() -> CredentialStatus {
        let _guard = save_lock().lock().await;
        initialize_locked().await;
        snapshot()
    }

    /// Re-probe secure storage and refresh presence.
    pub async fn refresh_storage() -> CredentialStatus {
        let _guard = save_lock().lock().await;
        refresh_locked().await;
        snapshot()
    }

    /// Verify and save one key. `session_only` stores it in memory only.
    pub async fn save(kind: CredentialKind, key: String, session_only: bool) -> CredentialResult {
        let operation = generation(kind);
        let _guard = save_lock().lock().await;
        initialize_locked().await;

        if generation(kind) != operation {
            return result(CredentialOutcome::Cancelled, None);
        }

        let secret = match validate_key(kind, key) {
            Ok(secret) => secret,
            Err(outcome) => return result(outcome, None),
        };

        if !session_only && state().read().unwrap().storage != StorageState::Available {
            return result(CredentialOutcome::StorageUnavailable, None);
        }

        let verified;
        let mut pending_balance = None;

        match kind {
            CredentialKind::Project => match verify_project(secret.expose_secret()).await {
                ProjectCheck::Verified => verified = true,
                ProjectCheck::Unconfirmed => verified = false,
                ProjectCheck::Invalid => {
                    return result(CredentialOutcome::Invalid, None);
                }
                ProjectCheck::Billing => {
                    return result(CredentialOutcome::Billing, None);
                }
                ProjectCheck::RateLimited => {
                    return result(CredentialOutcome::RateLimited, None);
                }
                ProjectCheck::Network => {
                    return result(CredentialOutcome::Network, None);
                }
                ProjectCheck::Timeout => {
                    return result(CredentialOutcome::Timeout, None);
                }
                ProjectCheck::Server => {
                    return result(CredentialOutcome::Server, None);
                }
            },
            CredentialKind::Organization => match fetch_balance(secret.expose_secret()).await {
                BalanceCheck::Ok(data) => {
                    verified = true;
                    pending_balance = Some(data);
                }
                BalanceCheck::Invalid => {
                    return result(CredentialOutcome::Invalid, None);
                }
                BalanceCheck::Permission => {
                    return result(CredentialOutcome::Permission, None);
                }
                BalanceCheck::Billing => {
                    return result(CredentialOutcome::Billing, None);
                }
                BalanceCheck::RateLimited => {
                    return result(CredentialOutcome::RateLimited, None);
                }
                BalanceCheck::Network => {
                    return result(CredentialOutcome::Network, None);
                }
                BalanceCheck::Timeout => {
                    return result(CredentialOutcome::Timeout, None);
                }
                BalanceCheck::Server => {
                    return result(CredentialOutcome::Server, None);
                }
            },
        }

        if generation(kind) != operation {
            return result(CredentialOutcome::Cancelled, None);
        }

        if session_only {
            let mut current = state().write().unwrap();
            let stored = stored_mut(&mut current, kind);
            stored.memory = Some(secret);
            stored.presence = CredentialPresence::Session;
            stored.verified = verified;
        } else {
            if let Err(error) = write_store(entry_name(kind), secret).await {
                let mut current = state().write().unwrap();
                match error {
                    StoreError::Locked => {
                        current.storage = StorageState::Locked;
                        let stored = stored_mut(&mut current, kind);
                        if stored.memory.is_none() {
                            stored.presence = CredentialPresence::Unknown;
                        }
                        return result(CredentialOutcome::StorageUnavailable, None);
                    }
                    StoreError::Unavailable => {
                        current.storage = StorageState::Unavailable;
                        let stored = stored_mut(&mut current, kind);
                        if stored.memory.is_none() {
                            stored.presence = CredentialPresence::Unknown;
                        }
                        return result(CredentialOutcome::StorageUnavailable, None);
                    }
                    StoreError::Corrupt | StoreError::Failed => {
                        return result(CredentialOutcome::StorageFailed, None);
                    }
                }
            }

            let mut current = state().write().unwrap();
            let stored = stored_mut(&mut current, kind);
            stored.memory = None;
            stored.presence = CredentialPresence::Keychain;
            stored.verified = verified;
        }

        let outcome = if session_only {
            CredentialOutcome::Session
        } else if verified {
            CredentialOutcome::Verified
        } else {
            CredentialOutcome::Configured
        };

        let balance = pending_balance.map(record_snapshot);
        result(outcome, balance)
    }

    /// Remove one key from memory and, when available, the OS store.
    pub async fn remove(kind: CredentialKind) -> CredentialResult {
        cancel_operation(kind);
        let _guard = save_lock().lock().await;
        initialize_locked().await;

        let had_memory = {
            let mut current = state().write().unwrap();
            let stored = stored_mut(&mut current, kind);
            stored.memory.take().is_some()
        };

        let storage = state().read().unwrap().storage;
        if storage != StorageState::Available {
            let mut current = state().write().unwrap();
            let stored = stored_mut(&mut current, kind);
            stored.verified = false;
            if had_memory {
                stored.presence = CredentialPresence::Unknown;
            }
            if kind == CredentialKind::Organization {
                crate::balance::clear();
            }
            let outcome = if had_memory {
                CredentialOutcome::Removed
            } else {
                CredentialOutcome::StorageUnavailable
            };
            let balance = (kind == CredentialKind::Organization).then(BalanceState::default);
            return result(outcome, balance);
        }

        if let Err(error) = delete_store(entry_name(kind)).await {
            let mut current = state().write().unwrap();
            let stored = stored_mut(&mut current, kind);
            stored.verified = false;
            if stored.memory.is_none() {
                stored.presence = CredentialPresence::Unknown;
            }
            let outcome = match error {
                StoreError::Locked => {
                    current.storage = StorageState::Locked;
                    CredentialOutcome::StorageUnavailable
                }
                StoreError::Unavailable => {
                    current.storage = StorageState::Unavailable;
                    CredentialOutcome::StorageUnavailable
                }
                StoreError::Corrupt | StoreError::Failed => CredentialOutcome::StorageFailed,
            };
            return result(outcome, None);
        }

        {
            let mut current = state().write().unwrap();
            let stored = stored_mut(&mut current, kind);
            stored.presence = CredentialPresence::Missing;
            stored.verified = false;
            stored.memory = None;
        }

        if kind == CredentialKind::Organization {
            crate::balance::clear();
        }

        let balance = (kind == CredentialKind::Organization).then(BalanceState::default);
        result(CredentialOutcome::Removed, balance)
    }

    /// Cancel an in-flight save, if any.
    pub fn cancel(kind: CredentialKind) {
        cancel_operation(kind);
    }
}

/// Whether the organization key is present, for the balance poller.
pub(crate) async fn organization_presence() -> (CredentialPresence, StorageState) {
    let _guard = save_lock().lock().await;
    initialize_locked().await;
    let current = state().read().unwrap();
    (current.organization.presence, current.storage)
}

/// Read the project key for the future real-time client.
#[allow(dead_code)]
pub(crate) async fn project_key() -> Result<SecretString, CredentialError> {
    read_key(CredentialKind::Project).await
}

/// Read the organization key for balance requests.
pub(crate) async fn organization_key() -> Result<SecretString, CredentialError> {
    read_key(CredentialKind::Organization).await
}

async fn read_key(kind: CredentialKind) -> Result<SecretString, CredentialError> {
    let _guard = save_lock().lock().await;
    initialize_locked().await;

    let (memory, presence, storage) = {
        let current = state().read().unwrap();
        let stored = stored(&current, kind);
        (stored.memory.clone(), stored.presence, current.storage)
    };

    if let Some(memory) = memory {
        return Ok(memory);
    }
    if presence == CredentialPresence::Missing {
        return Err(CredentialError::Missing);
    }
    if storage != StorageState::Available {
        return Err(match storage {
            StorageState::Locked => CredentialError::Locked,
            _ => CredentialError::Unavailable,
        });
    }

    match read_store(entry_name(kind)).await {
        Ok(Some(secret)) => {
            let mut current = state().write().unwrap();
            let stored = stored_mut(&mut current, kind);
            stored.presence = CredentialPresence::Keychain;
            Ok(secret)
        }
        Ok(None) => {
            let mut current = state().write().unwrap();
            let stored = stored_mut(&mut current, kind);
            stored.presence = CredentialPresence::Missing;
            stored.verified = false;
            Err(CredentialError::Missing)
        }
        Err(StoreError::Locked) => {
            let mut current = state().write().unwrap();
            current.storage = StorageState::Locked;
            if stored_mut(&mut current, kind).memory.is_none() {
                stored_mut(&mut current, kind).presence = CredentialPresence::Unknown;
            }
            Err(CredentialError::Locked)
        }
        Err(StoreError::Unavailable) => {
            let mut current = state().write().unwrap();
            current.storage = StorageState::Unavailable;
            Err(CredentialError::Unavailable)
        }
        Err(StoreError::Corrupt | StoreError::Failed) => Err(CredentialError::Failed),
    }
}
