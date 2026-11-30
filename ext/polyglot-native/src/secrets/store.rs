//! OS credential-store access behind a narrow, sync interface.
//!
//! Every call runs on a blocking worker; nothing here touches the UI thread.

use keyring::{Entry, Error as KeyringError};
use secrecy::{ExposeSecret, SecretString};

use super::StorageState;

/// The OS credential-store service namespace.
const SERVICE: &str = "dev.christopher2k.polyglot";

/// Entry names from the specification.
const PROJECT_ENTRY: &str = "soniox-project-api-key";
const ORGANIZATION_ENTRY: &str = "soniox-organization-api-key";

/// A non-existent entry used only to probe for access and lock state.
const PROBE_ENTRY: &str = "polyglot-storage-probe";

/// How a credential-store operation failed.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum StoreError {
    /// The store holds entries but is locked or denies access.
    Locked,
    /// No usable store exists on this platform/session.
    Unavailable,
    /// An entry exists but could not be decoded.
    Corrupt,
    /// The store failed for another reason.
    Failed,
}

/// The two named entries, as the service addresses them.
pub(crate) const fn entry_name(kind: super::CredentialKind) -> &'static str {
    match kind {
        super::CredentialKind::Project => PROJECT_ENTRY,
        super::CredentialKind::Organization => ORGANIZATION_ENTRY,
    }
}

/// Synchronous access to the OS credential store.
pub(crate) trait SecretStore: Send + Sync {
    /// Probe whether the store is available and unlocked.
    fn probe(&self) -> StorageState;
    /// Read one entry; `None` when it does not exist.
    fn read(&self, user: &str) -> Result<Option<SecretString>, StoreError>;
    /// Create or replace one entry.
    fn write(&self, user: &str, secret: &SecretString) -> Result<(), StoreError>;
    /// Delete one entry; a missing entry is success.
    fn delete(&self, user: &str) -> Result<(), StoreError>;
}

/// The production store: Keychain, Credential Manager, or Secret Service.
pub(crate) struct KeyringStore;

impl SecretStore for KeyringStore {
    fn probe(&self) -> StorageState {
        if let Err(error) = Entry::store_status() {
            return storage_state(error);
        }

        let entry = match Entry::new(SERVICE, PROBE_ENTRY) {
            Ok(entry) => entry,
            Err(error) => return storage_state(&error),
        };

        match entry.get_password() {
            // A probe entry with a value is still a usable store.
            Ok(_) | Err(KeyringError::NoEntry) => StorageState::Available,
            Err(error) => storage_state(&error),
        }
    }

    fn read(&self, user: &str) -> Result<Option<SecretString>, StoreError> {
        let entry = Entry::new(SERVICE, user).map_err(store_error)?;
        match entry.get_password() {
            Ok(password) => Ok(Some(SecretString::from(password))),
            Err(KeyringError::NoEntry) => Ok(None),
            Err(error) => Err(store_error(error)),
        }
    }

    fn write(&self, user: &str, secret: &SecretString) -> Result<(), StoreError> {
        let entry = Entry::new(SERVICE, user).map_err(store_error)?;
        entry
            .set_password(secret.expose_secret())
            .map_err(store_error)
    }

    fn delete(&self, user: &str) -> Result<(), StoreError> {
        let entry = Entry::new(SERVICE, user).map_err(store_error)?;
        match entry.delete_credential() {
            Ok(()) | Err(KeyringError::NoEntry) => Ok(()),
            Err(error) => Err(store_error(error)),
        }
    }
}

/// The storage state a keyring error means while probing the store.
///
/// The `v1` feature selects one native store per platform:
///
/// - **Keychain** returns `NoStorageAccess` when the login keychain is
///   locked, disabled, read-only, missing, or corrupt, `NoEntry` when the
///   item is absent, and `PlatformFailure` for its other OSStatus codes
///   (including a missing entitlement).
/// - **Credential Manager** returns `NoEntry` for `ERROR_NOT_FOUND`,
///   `NoStorageAccess` for `ERROR_NO_SUCH_LOGON_SESSION`, and
///   `PlatformFailure` for its other Win32 errors.
/// - **Secret Service** returns `NoStorageAccess` while the service or item is
///   locked, prompts, or has no result, `NoEntry` when nothing matches,
///   `Ambiguous` for duplicate matches, `NotSupportedByStore` for operations
///   it does not implement, and `PlatformFailure` when the service cannot be
///   reached.
///
/// `NoDefaultStore` is how `v1` reports that the platform store failed to
/// initialize, so it means no usable store rather than a failed operation.
/// `Invalid("platform", _)` identifies a platform the `v1` dispatcher does not
/// support.
fn storage_state(error: &KeyringError) -> StorageState {
    match error {
        KeyringError::NoStorageAccess(_) => StorageState::Locked,
        KeyringError::NoDefaultStore | KeyringError::PlatformFailure(_) => {
            StorageState::Unavailable
        }
        // Secret Service reports unsupported operations (such as deleting the
        // default collection); a probe never asks for one.
        KeyringError::NotSupportedByStore(_) => StorageState::Unavailable,
        KeyringError::Invalid(parameter, _) if parameter == "platform" => StorageState::Unsupported,
        // A duplicated probe entry means the store answered but holds
        // inconsistent data; it is still reachable.
        KeyringError::Ambiguous(_) => StorageState::Available,
        _ => StorageState::Unavailable,
    }
}

/// The store error a keyring error means for read, write, and delete.
///
/// The platform origins are the same as [`storage_state`]. `NoDefaultStore`
/// and `PlatformFailure` keep their probe meaning; the decoding variants mean
/// the stored value or the store's own format is unusable. `TooLong` comes from
/// Credential Manager's attribute limits, and `Invalid` covers empty names or
/// invalid modifiers on all three stores, so both are operation failures rather
/// than corruption. Secret Service's `Ambiguous` means more than one credential
/// matched, which is a data problem in the store.
fn store_error(error: KeyringError) -> StoreError {
    match error {
        KeyringError::NoStorageAccess(_) => StoreError::Locked,
        KeyringError::NoDefaultStore
        | KeyringError::PlatformFailure(_)
        | KeyringError::NotSupportedByStore(_) => StoreError::Unavailable,
        KeyringError::BadEncoding(_)
        | KeyringError::BadDataFormat(_, _)
        | KeyringError::BadStoreFormat(_)
        | KeyringError::Ambiguous(_) => StoreError::Corrupt,
        KeyringError::TooLong(_, _) | KeyringError::Invalid(_, _) => StoreError::Failed,
        _ => StoreError::Failed,
    }
}
