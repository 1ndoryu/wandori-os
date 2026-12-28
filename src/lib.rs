#![deny(clippy::all)]
#![warn(clippy::pedantic)]
#![allow(clippy::module_name_repetitions)] // por que: los nombres repiten el dominio (article_repo, media_handler) y se leen mejor asi
#![allow(clippy::missing_errors_doc)] // por que: los errores van con AppError y se documentan en el handler, no en cada funcion
#![allow(clippy::missing_panics_doc)] // por que: no hay panics deliberados en produccion; los invariantes van con sentinela-ok

pub mod config;
pub mod errors;
pub mod handlers;
pub mod middleware;
pub mod models;
pub mod rate_limit;
pub mod repositories;
pub mod services;

use sqlx::PgPool;
use std::sync::{Arc, Mutex};

use crate::handlers::auth::{AuthActionRateLimit, LoginRateLimit};
use crate::handlers::dev_mail::DevMailbox;
use crate::rate_limit::ApiRateLimit;

/// Estado compartido de la aplicacion — accesible desde handlers y middleware
#[derive(Clone)]
pub struct AppState {
    pub pool: PgPool,
    pub upload_dir: String,
    pub resend_api_key: Option<String>,
    pub email_from: String,
    pub stripe_secret_key: Option<String>,
    pub stripe_publishable_key: Option<String>,
    pub stripe_webhook_secret: Option<String>,
    pub site_url: String,
    /// Marca visible (`SITE_NAME`) y entorno resuelto (dev/production).
    pub site_name: String,
    pub app_env: String,
    /// Cliente HTTP compartido (checkout, reembolsos, email): un solo pool.
    pub http_client: reqwest::Client,
    /// Cache del release activo: (version, release) hasta publicar/activar otro.
    pub release_cache: Arc<Mutex<Option<(i32, crate::models::workspace::WorkspaceReleasePublic)>>>,
    /// [297A-8] Rate limit para login por IP
    pub login_rate_limit: Arc<LoginRateLimit>,
    /// Rate limit independiente para registro y recuperación por IP
    pub auth_action_rate_limit: Arc<AuthActionRateLimit>,
    /// [249A-1] Rate limit por (ambito, clave) para POST fuera de auth
    pub api_rate_limit: Arc<ApiRateLimit>,
    /// [297A-13] Buzón de correo mockeado en desarrollo (fail-closed en prod)
    pub dev_mailbox: Arc<DevMailbox>,
    /// [UNIF-2026-12-24] Licencias/suscripciones VST trasplantadas (WANDORIUS).
    pub licensing: crate::config::LicensingConfig,
}

impl AppState {
    /// [297A-15] Modo mock de pagos: SOLO cuando no hay secretos reales de
    /// Stripe configurados. Fail-closed: con claves reales (producción), el
    /// mock nunca se activa; el checkout llama al proveedor y el webhook exige
    /// firma HMAC. El mismo patrón que Resend/DevMailbox: real solo en prod.
    #[must_use]
    pub fn stripe_mock_enabled(&self) -> bool {
        self.stripe_secret_key.is_none() && self.stripe_webhook_secret.is_none()
    }
}
