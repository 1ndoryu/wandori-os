use std::sync::Arc;

use ed25519_dalek::SigningKey;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum ConfigError {
    #[error("Variable de entorno requerida no encontrada: {0}")]
    MissingEnvVar(String),
    #[error("Puerto inválido: {0}")]
    InvalidPort(#[from] std::num::ParseIntError),
    #[error("Variable de entorno inválida: {0}")]
    InvalidEnvVar(String),
}

/// Normaliza `SITE_URL`: sin espacios ni barra final.
#[must_use]
pub fn normalizar_site_url(valor: &str) -> String {
    valor.trim().trim_end_matches('/').to_string()
}

/// Host de una URL (<https://ejemplo.com:8443/ruta> -> ejemplo.com).
#[must_use]
pub fn host_de_url(url: &str) -> Option<String> {
    let resto = url.split("://").nth(1)?;
    let host = resto.split(['/', ':', '?', '#']).next()?;
    (!host.is_empty()).then(|| host.to_string())
}

/// `EMAIL_FROM` por defecto derivado de `SITE_URL` (sin dominio fijo suelto).
#[must_use]
pub fn email_por_defecto(site_url: &str) -> String {
    let host = host_de_url(site_url).unwrap_or_else(|| "wandori.os".to_string());
    format!("noreply@{host}")
}

/// Resuelve el entorno: `APP_ENV` dev/development/local es desarrollo; cualquier
/// otro valor explicito es produccion. Sin variable, loopback es dev y el resto
/// produccion (fail-closed para swagger, dev-mail y webhook mock).
#[must_use]
pub fn resolver_app_env(explicito: Option<String>, host: &str) -> String {
    if let Some(valor) = explicito.filter(|v| !v.trim().is_empty()) {
        return match valor.trim().to_ascii_lowercase().as_str() {
            "dev" | "development" | "local" => "dev".to_string(),
            _ => "production".to_string(),
        };
    }
    match host {
        "127.0.0.1" | "localhost" | "::1" => "dev".to_string(),
        _ => "production".to_string(),
    }
}

/// [UNIF-2026-12-24] Configuracion de licencias/suscripciones VST trasplantada
/// desde WANDORIUS. Sin clave Ed25519 los endpoints de licencias responden
/// 503 y el resto del OS funciona (dev sin montar el trasplante).
#[derive(Clone)]
pub struct LicensingConfig {
    pub signing_key: Option<Arc<SigningKey>>,
    pub kid: String,
    pub stripe_price_id: Option<String>,
    pub stripe_mock: bool,
    pub trial_activa: bool,
    pub admin_release_token: Option<String>,
    pub storage_dir: String,
    pub s3: Option<S3Config>,
}

impl Default for LicensingConfig {
    fn default() -> Self {
        Self {
            signing_key: None,
            kid: "k1".to_string(),
            stripe_price_id: None,
            stripe_mock: false,
            trial_activa: true,
            admin_release_token: None,
            storage_dir: "uploads/releases".to_string(),
            s3: None,
        }
    }
}

impl std::fmt::Debug for LicensingConfig {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("LicensingConfig")
            .field("signing_key", &self.signing_key.as_ref().map(|_| "<redacted>"))
            .field("kid", &self.kid)
            .field("stripe_price_id", &self.stripe_price_id)
            .field("stripe_mock", &self.stripe_mock)
            .field("trial_activa", &self.trial_activa)
            .field(
                "admin_release_token",
                &self.admin_release_token.as_ref().map(|_| "<redacted>"),
            )
            .field("storage_dir", &self.storage_dir)
            .field("s3", &self.s3.as_ref().map(|_| "<configurado>"))
            .finish()
    }
}

#[derive(Clone)]
pub struct S3Config {
    pub bucket: String,
    pub endpoint: String,
    pub access_key: String,
    pub secret_key: String,
    pub region: String,
}

impl std::fmt::Debug for S3Config {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("S3Config")
            .field("bucket", &self.bucket)
            .field("endpoint", &self.endpoint)
            .field("access_key", &self.access_key)
            .field("secret_key", &"<redacted>")
            .field("region", &self.region)
            .finish()
    }
}

impl LicensingConfig {
    /// Lee el entorno de licencias. Sin clave ni S3 a medias: la ausencia se
    /// declara (endpoints 503); un S3 declarado incompleto es error de arranque.
    pub fn desde_entorno() -> Result<Self, ConfigError> {
        let s3 = if std::env::var("STORAGE_MODE").unwrap_or_default() == "s3" {
            let requerido = |clave: &str| {
                std::env::var(clave).map_err(|_| ConfigError::MissingEnvVar(clave.into()))
            };
            Some(S3Config {
                bucket: requerido("S3_BUCKET")?,
                endpoint: requerido("S3_ENDPOINT")?,
                access_key: requerido("S3_ACCESS_KEY")?,
                secret_key: requerido("S3_SECRET_KEY")?,
                region: std::env::var("S3_REGION")
                    .ok()
                    .filter(|v| !v.trim().is_empty())
                    .unwrap_or_else(|| "auto".to_string()),
            })
        } else {
            None
        };
        let upload_dir = std::env::var("UPLOAD_DIR").unwrap_or_else(|_| "uploads".to_string());
        Ok(Self {
            signing_key: leer_clave_licencia()?,
            kid: std::env::var("ED25519_KEY_ID")
                .or_else(|_| std::env::var("LICENSE_KEY_ID"))
                .unwrap_or_else(|_| "k1".to_string()),
            stripe_price_id: std::env::var("STRIPE_PRICE_ID").ok().filter(|v| !v.is_empty()),
            stripe_mock: std::env::var("STRIPE_MODE").unwrap_or_default() == "mock",
            trial_activa: std::env::var("LICENCIA_TRIAL_ACTIVA").map_or(true, |v| {
                !matches!(v.trim().to_ascii_lowercase().as_str(), "false" | "0" | "no" | "off")
            }),
            admin_release_token: std::env::var("ADMIN_RELEASE_TOKEN")
                .or_else(|_| std::env::var("ADMIN_TOKEN"))
                .ok()
                .filter(|v| !v.is_empty()),
            storage_dir: std::env::var("UPLOADS_DIR")
                .ok()
                .filter(|v| !v.trim().is_empty())
                .unwrap_or_else(|| format!("{}/releases", upload_dir.trim_end_matches('/'))),
            s3,
        })
    }
}

fn leer_clave_licencia() -> Result<Option<Arc<SigningKey>>, ConfigError> {
    use base64::Engine;
    let cruda = std::env::var("ED25519_PRIVATE_KEY_B64")
        .or_else(|_| std::env::var("LICENSE_PRIVATE_KEY_B64"))
        .or_else(|_| std::env::var("LICENSE_PRIVATE_KEY"))
        .ok();
    let Some(cruda) = cruda.filter(|v| !v.trim().is_empty()) else {
        return Ok(None);
    };
    /* La clave viaja en base64 (semilla de 32 bytes); otro tamano es error de
     * despliegue y se detecta al arrancar, no en la primera firma. */
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(cruda.trim())
        .map_err(|_| ConfigError::InvalidEnvVar("clave de licencias no es base64".into()))?;
    let semilla: [u8; 32] = bytes
        .try_into()
        .map_err(|_| ConfigError::InvalidEnvVar("clave de licencias: semilla de 32 bytes".into()))?;
    Ok(Some(Arc::new(SigningKey::from_bytes(&semilla))))
}

/// Configuracion de la aplicacion cargada desde variables de entorno
#[derive(Debug, Clone)]
pub struct AppConfig {
    pub database_url: String,
    pub host: String,
    pub port: u16,
    /// dev o production (ver `resolver_app_env`).
    pub app_env: String,
    /// Dominio publico configurable (`SITE_URL`); unico origen de URLs.
    pub site_url: String,
    /// Marca visible configurable (`SITE_NAME`, opcional con default temporal).
    pub site_name: String,
    pub stripe_secret_key: Option<String>,
    pub stripe_publishable_key: Option<String>,
    pub stripe_webhook_secret: Option<String>,
    pub upload_dir: String,
    pub resend_api_key: Option<String>,
    pub email_from: String,
    pub frontend_dist: String,
    /// Artefactos web de VST (/vst/<id>/): vacio = sin VST.
    pub vst_dir: String,
    /// [UNIF-2026-12-24] Licencias/suscripciones VST (trasplante).
    pub licensing: LicensingConfig,
}

impl AppConfig {
    /// Carga la configuración desde variables de entorno.
    /// Requiere `DATABASE_URL`; `HOST` y `PORT` son opcionales.
    pub fn from_env() -> Result<Self, ConfigError> {
        let host = std::env::var("HOST").unwrap_or_else(|_| "127.0.0.1".to_string());
        let site_url = normalizar_site_url(
            &std::env::var("SITE_URL").unwrap_or_else(|_| "https://wandori.os".to_string()),
        );
        Ok(Self {
            database_url: std::env::var("DATABASE_URL")
                .map_err(|_| ConfigError::MissingEnvVar("DATABASE_URL".into()))?,
            app_env: resolver_app_env(std::env::var("APP_ENV").ok(), &host.clone()),
            site_url: site_url.clone(),
            site_name: std::env::var("SITE_NAME")
                .ok()
                .filter(|v| !v.trim().is_empty())
                .unwrap_or_else(|| "Wandori.OS".to_string()),
            host,
            port: std::env::var("PORT")
                .unwrap_or_else(|_| "3000".to_string())
                .parse()?,
            stripe_secret_key: std::env::var("GLORY_STRIPE_SECRET_KEY")
                .or_else(|_| std::env::var("STRIPE_SECRET_KEY"))
                .ok(),
            stripe_publishable_key: std::env::var("GLORY_STRIPE_PUBLISHABLE_KEY")
                .or_else(|_| std::env::var("STRIPE_PUBLISHABLE_KEY"))
                .ok(),
            stripe_webhook_secret: std::env::var("GLORY_STRIPE_WEBHOOK_SECRET")
                .or_else(|_| std::env::var("STRIPE_WEBHOOK_SECRET"))
                .ok(),
            upload_dir: std::env::var("UPLOAD_DIR").unwrap_or_else(|_| "uploads".to_string()),
            resend_api_key: std::env::var("RESEND_API_KEY").ok(),
            email_from: std::env::var("EMAIL_FROM")
                .unwrap_or_else(|_| email_por_defecto(&site_url.clone())),
            frontend_dist: std::env::var("FRONTEND_DIST")
                .unwrap_or_else(|_| "frontend/dist".to_string()),
            // [por que] Por defecto vst-artifacts junto al backend: en el taller se apunta
            // con un enlace a ~/taller/<vst>/dist-web (plan VSTREP F3); VST_DIR vacio lo apaga.
            vst_dir: std::env::var("VST_DIR").unwrap_or_else(|_| "vst-artifacts".to_string()),
            licensing: LicensingConfig::desde_entorno()?,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::{email_por_defecto, host_de_url, normalizar_site_url, resolver_app_env};

    #[test]
    fn site_url_se_normaliza_sin_barra_final() {
        assert_eq!(normalizar_site_url(" https://ejemplo.com/ "), "https://ejemplo.com");
    }

    #[test]
    fn email_deriva_del_host_de_site_url() {
        assert_eq!(host_de_url("https://ejemplo.com:8443/x").as_deref(), Some("ejemplo.com"));
        assert_eq!(email_por_defecto("https://ejemplo.com"), "noreply@ejemplo.com");
    }

    #[test]
    fn entorno_explicito_manda_y_sin_variable_manda_loopback() {
        assert_eq!(resolver_app_env(Some("dev".into()), "0.0.0.0"), "dev");
        assert_eq!(resolver_app_env(Some("production".into()), "127.0.0.1"), "production");
        assert_eq!(resolver_app_env(Some("staging".into()), "127.0.0.1"), "production");
        assert_eq!(resolver_app_env(None, "127.0.0.1"), "dev");
        assert_eq!(resolver_app_env(None, "0.0.0.0"), "production");
    }
}
