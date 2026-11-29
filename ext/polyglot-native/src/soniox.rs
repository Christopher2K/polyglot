//! The small Soniox REST surface Polyglot owns: credential checks and balance.

use std::sync::OnceLock;
use std::time::Duration;

use reqwest::{Client, StatusCode, header::ACCEPT, redirect::Policy};
use serde::Deserialize;

/// The global API origin, never a regional project endpoint.
const API_ORIGIN: &str = "https://api.soniox.com";
const MODELS_PATH: &str = "/v1/models";
const BALANCE_PATH: &str = "/v1/organization/balance";

/// How a project authentication probe ended.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum ProjectCheck {
    /// The key authenticated and model listing is allowed.
    Verified,
    /// The key authenticated but lacks model listing.
    Unconfirmed,
    /// Soniox rejected the key.
    Invalid,
    /// The key authenticated but the organization is out of funds.
    Billing,
    /// Soniox rate-limited the probe.
    RateLimited,
    /// The probe never reached Soniox.
    Network,
    /// Soniox did not answer in time.
    Timeout,
    /// Soniox returned a server or protocol error.
    Server,
}

/// One successful balance response, before it enters the controller cache.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct BalanceData {
    pub(crate) available_balance_usd: String,
    pub(crate) free_balance_usd: String,
    pub(crate) used_balance_usd: String,
    pub(crate) invoice_billing_enabled: bool,
    pub(crate) balance_exhausted: bool,
    pub(crate) autopay_enabled: bool,
    pub(crate) has_payment_error: bool,
}

/// How an organization balance check ended.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum BalanceCheck {
    /// The key authenticated and the balance parsed.
    Ok(BalanceData),
    /// Soniox rejected the key.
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

#[derive(Debug, Deserialize)]
struct ApiError {
    error_type: Option<String>,
    request_id: Option<String>,
}

#[derive(Debug, Deserialize)]
struct BalanceBody {
    available_balance_usd: String,
    free_balance_usd: String,
    used_balance_usd: String,
    invoice_billing_enabled: bool,
    balance_exhausted: bool,
    autopay_enabled: bool,
    has_payment_error: bool,
}

static CLIENT: OnceLock<Result<Client, String>> = OnceLock::new();

/// The shared HTTP client, built once.
fn client() -> Result<&'static Client, ()> {
    CLIENT
        .get_or_init(|| {
            Client::builder()
                .https_only(true)
                .redirect(Policy::none())
                .connect_timeout(Duration::from_secs(5))
                .timeout(Duration::from_secs(10))
                .user_agent("polyglot/0.1")
                .build()
                .map_err(|error| error.to_string())
        })
        .as_ref()
        .map_err(|_| ())
}

/// Probe a project key without starting a stream.
pub(crate) async fn verify_project(key: &str) -> ProjectCheck {
    let Ok(client) = client() else {
        return ProjectCheck::Server;
    };

    let response = match client
        .get(format!("{API_ORIGIN}{MODELS_PATH}"))
        .header(ACCEPT, "application/json")
        .bearer_auth(key)
        .send()
        .await
    {
        Ok(response) => response,
        Err(error) => return project_transport(&error),
    };

    let status = response.status();
    if status == StatusCode::OK {
        return ProjectCheck::Verified;
    }

    log_api_error("project-key", response).await;

    match status {
        StatusCode::UNAUTHORIZED => ProjectCheck::Invalid,
        StatusCode::FORBIDDEN => ProjectCheck::Unconfirmed,
        StatusCode::PAYMENT_REQUIRED => ProjectCheck::Billing,
        StatusCode::REQUEST_TIMEOUT => ProjectCheck::Timeout,
        StatusCode::TOO_MANY_REQUESTS => ProjectCheck::RateLimited,
        status if status.is_server_error() => ProjectCheck::Server,
        _ => ProjectCheck::Server,
    }
}

/// Read the prepaid organization balance with an organization key.
pub(crate) async fn fetch_balance(key: &str) -> BalanceCheck {
    let Ok(client) = client() else {
        return BalanceCheck::Server;
    };

    let response = match client
        .get(format!("{API_ORIGIN}{BALANCE_PATH}"))
        .header(ACCEPT, "application/json")
        .bearer_auth(key)
        .send()
        .await
    {
        Ok(response) => response,
        Err(error) => return balance_transport(&error),
    };

    let status = response.status();
    if status == StatusCode::OK {
        return match response.json::<BalanceBody>().await {
            Ok(body) => BalanceCheck::Ok(BalanceData {
                available_balance_usd: body.available_balance_usd,
                free_balance_usd: body.free_balance_usd,
                used_balance_usd: body.used_balance_usd,
                invoice_billing_enabled: body.invoice_billing_enabled,
                balance_exhausted: body.balance_exhausted,
                autopay_enabled: body.autopay_enabled,
                has_payment_error: body.has_payment_error,
            }),
            Err(_) => {
                eprintln!("polyglot: soniox balance response could not be parsed");
                BalanceCheck::Server
            }
        };
    }

    log_api_error("balance", response).await;

    match status {
        StatusCode::UNAUTHORIZED => BalanceCheck::Invalid,
        StatusCode::FORBIDDEN => BalanceCheck::Permission,
        StatusCode::PAYMENT_REQUIRED => BalanceCheck::Billing,
        StatusCode::REQUEST_TIMEOUT => BalanceCheck::Timeout,
        StatusCode::TOO_MANY_REQUESTS => BalanceCheck::RateLimited,
        status if status.is_server_error() => BalanceCheck::Server,
        _ => BalanceCheck::Server,
    }
}

/// Log the stable error fields, never the response body or the key.
async fn log_api_error(scope: &str, response: reqwest::Response) {
    let status = response.status();
    let details = response.json::<ApiError>().await.ok();
    match details {
        Some(details) => eprintln!(
            "polyglot: soniox {scope} failed: {status} error_type={:?} request_id={:?}",
            details.error_type, details.request_id
        ),
        None => eprintln!("polyglot: soniox {scope} failed: {status}"),
    }
}

fn project_transport(error: &reqwest::Error) -> ProjectCheck {
    if error.is_timeout() {
        ProjectCheck::Timeout
    } else {
        ProjectCheck::Network
    }
}

fn balance_transport(error: &reqwest::Error) -> BalanceCheck {
    if error.is_timeout() {
        BalanceCheck::Timeout
    } else {
        BalanceCheck::Network
    }
}
