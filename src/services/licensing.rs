// Leases firmados con Ed25519 y estado de licencia (trasplantado de
// WANDORIUS/src/licencia.rs, UNIF-2026-12-24). Formato compacto:
//   BASE64URL(json) + "." + BASE64URL(firma de 64 bytes)
// La clave privada solo existe en el servidor (AppState.licensing); los VST
// embeben la publica y verifican sin red. Mismo contrato: iss "wandorius",
// kid y endpoints que ya consumen los 4 plugins instalados.

use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::Json;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use chrono::{DateTime, Utc};
use ed25519_dalek::Signer;
use rand::TryRngCore;
use serde::{Deserialize, Serialize};
use serde_json::json;
use sha2::{Digest, Sha256};
use uuid::Uuid;

/// Cupo del plan: tres equipos activos por cuenta.
pub const MAX_DISPOSITIVOS: i64 = 3;

/// Error del contrato de licencias: `{error, detalle}` como en WANDORIUS
/// (el cliente de los VST decide por el codigo HTTP y el codigo de error).
#[derive(Debug)]
pub struct ErrorLicencia {
    pub estado: StatusCode,
    pub codigo: &'static str,
    pub detalle: String,
}

pub type Resultado<T> = Result<T, ErrorLicencia>;

/// Codigos del contrato de licencias/suscripcion.
pub mod cod {
    pub const EMAIL_NOT_VERIFIED: &str = "EMAIL_NOT_VERIFIED";
    pub const DEVICE_LIMIT_REACHED: &str = "DEVICE_LIMIT_REACHED";
    pub const TRIAL_ALREADY_USED_ON_DEVICE: &str = "TRIAL_ALREADY_USED_ON_DEVICE";
    pub const DEVICE_REVOKED: &str = "DEVICE_REVOKED";
    pub const SUBSCRIPTION_REQUIRED: &str = "SUBSCRIPTION_REQUIRED";
    pub const LICENCIA_NO_CONFIGURADA: &str = "LICENCIA_NO_CONFIGURADA";
    pub const STRIPE_NO_CONFIGURADO: &str = "STRIPE_NO_CONFIGURADO";
}

impl ErrorLicencia {
    pub fn nueva(estado: StatusCode, codigo: &'static str, detalle: impl Into<String>) -> Self {
        Self { estado, codigo, detalle: detalle.into() }
    }
    pub fn mala_peticion(detalle: impl Into<String>) -> Self {
        Self::nueva(StatusCode::BAD_REQUEST, "BAD_REQUEST", detalle)
    }
    pub fn no_autorizado(codigo: &'static str, detalle: impl Into<String>) -> Self {
        Self::nueva(StatusCode::UNAUTHORIZED, codigo, detalle)
    }
    pub fn prohibido(codigo: &'static str, detalle: impl Into<String>) -> Self {
        Self::nueva(StatusCode::FORBIDDEN, codigo, detalle)
    }
    pub fn no_encontrado(detalle: impl Into<String>) -> Self {
        Self::nueva(StatusCode::NOT_FOUND, "NOT_FOUND", detalle)
    }
    pub fn conflicto(codigo: &'static str, detalle: impl Into<String>) -> Self {
        Self::nueva(StatusCode::CONFLICT, codigo, detalle)
    }
    pub fn interno<E: std::fmt::Display>(e: E) -> Self {
        tracing::error!("error interno (licencias): {e}");
        Self::nueva(StatusCode::INTERNAL_SERVER_ERROR, "INTERNAL", "error interno")
    }
}

impl IntoResponse for ErrorLicencia {
    fn into_response(self) -> Response {
        (
            self.estado,
            Json(json!({ "error": self.codigo, "detalle": self.detalle })),
        )
            .into_response()
    }
}

impl From<sqlx::Error> for ErrorLicencia {
    fn from(e: sqlx::Error) -> Self {
        Self::interno(e)
    }
}

impl From<reqwest::Error> for ErrorLicencia {
    fn from(e: reqwest::Error) -> Self {
        Self::interno(e)
    }
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Lease {
    pub kid: String,
    pub iss: String,
    pub sub: String,
    pub email: String,
    pub machine_hash: String,
    /// "trial" o "active"; el cliente lo pinta, no lo decide.
    pub status: String,
    pub entitlements: Vec<String>,
    pub trial_until: Option<DateTime<Utc>>,
    pub valid_until: DateTime<Utc>,
    pub issued_at: DateTime<Utc>,
}

impl Lease {
    pub fn firmar(&self, firma: &ed25519_dalek::SigningKey) -> Result<String, String> {
        let json = serde_json::to_vec(self).map_err(|e| e.to_string())?;
        let sig = firma.sign(&json);
        Ok(format!(
            "{}.{}",
            URL_SAFE_NO_PAD.encode(&json),
            URL_SAFE_NO_PAD.encode(sig.to_bytes())
        ))
    }
}

/// Clave publica en el formato que publica `/.well-known/wandorius-keys.json`.
#[must_use]
pub fn publica_b64url(firma: &ed25519_dalek::SigningKey) -> String {
    URL_SAFE_NO_PAD.encode(firma.verifying_key().to_bytes())
}

/// Estado actual del usuario segun su suscripcion y su trial.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Estado {
    Activa,
    Prueba,
    SinLicencia,
}

impl Estado {
    #[must_use]
    pub fn nombre(self) -> &'static str {
        match self {
            Estado::Activa => "active",
            Estado::Prueba => "trial",
            Estado::SinLicencia => "none",
        }
    }
}

/// Calcula el estado y hasta cuando vale el lease. La regla del plan: nunca
/// mas de 14 dias por delante, y nunca mas alla del trial o del periodo pagado.
#[must_use]
pub fn calcular(
    suscripcion_activa: bool,
    fin_periodo: Option<DateTime<Utc>>,
    fin_trial: Option<DateTime<Utc>>,
    ahora: DateTime<Utc>,
) -> (Estado, Option<DateTime<Utc>>) {
    let tope = ahora + chrono::Duration::days(14);
    if suscripcion_activa {
        let hasta = fin_periodo.map_or(tope, |f| f.min(tope));
        // Un periodo ya vencido con estado "activo" en la BD no da licencia:
        // Stripe puede tardar en mandar `subscription.updated`.
        if hasta <= ahora {
            return (Estado::SinLicencia, None);
        }
        return (Estado::Activa, Some(hasta));
    }
    match fin_trial {
        Some(fin) if fin > ahora => (Estado::Prueba, Some(fin.min(tope))),
        _ => (Estado::SinLicencia, None),
    }
}

/// Estado de licencia del usuario ahora mismo, con el fin del trial.
pub struct Licencia {
    pub estado: Estado,
    pub hasta: Option<DateTime<Utc>>,
    pub fin_trial: Option<DateTime<Utc>>,
}

/// Guarda reutilizable de suscripcion activa (UNIF F2): la usan el canje y la
/// renovacion de leases, y queda lista para la futura API de Separador
/// (`/api/separador/jobs`, SV-41) sin duplicar la regla en cada endpoint.
pub async fn verificar_suscripcion_activa(
    pool: &sqlx::PgPool,
    usuario: Uuid,
) -> Resultado<bool> {
    let sub = sqlx::query_as::<_, (String, Option<DateTime<Utc>>)>(
        "SELECT status, current_period_end FROM subscriptions WHERE user_id = $1",
    )
    .bind(usuario)
    .fetch_optional(pool)
    .await?;
    let ahora = Utc::now();
    Ok(matches!(&sub, Some((s, fin)) if s == "active" && fin.is_none_or(|f| f > ahora)))
}

pub async fn evaluar_licencia(pool: &sqlx::PgPool, usuario: Uuid) -> Resultado<Licencia> {
    let sub = sqlx::query_as::<_, (String, Option<DateTime<Utc>>)>(
        "SELECT status, current_period_end FROM subscriptions WHERE user_id = $1",
    )
    .bind(usuario)
    .fetch_optional(pool)
    .await?;
    let activa = matches!(&sub, Some((s, _)) if s == "active");
    let fin_periodo = sub.and_then(|(_, fin)| fin);
    let fin_trial = sqlx::query_scalar::<_, DateTime<Utc>>(
        "SELECT ends_at FROM trials WHERE user_id = $1 AND revoked_at IS NULL",
    )
    .bind(usuario)
    .fetch_optional(pool)
    .await?;

    let (estado, hasta) = calcular(activa, fin_periodo, fin_trial, Utc::now());
    Ok(Licencia { estado, hasta, fin_trial })
}

// Utilidades compartidas del trasplante.

#[must_use]
pub fn token_aleatorio() -> String {
    let mut bytes = [0u8; 32];
    // Sin sodio: si el SO no da aleatoriedad, los ceros serian visibles; se
    // panica en el arranque del token (nunca deberia pasar) en vez de emitir
    // un token predecible.
    rand::rngs::OsRng
        .try_fill_bytes(&mut bytes)
        .expect("el sistema operativo debe dar aleatoriedad"); // sentinela-ok(panico-en-produccion-rs): sin aleatoriedad del SO no se emite un token predecible; se prefiere fallar en el arranque
    URL_SAFE_NO_PAD.encode(bytes)
}

#[must_use]
pub fn sha256_hex(datos: &[u8]) -> String {
    hex::encode(Sha256::digest(datos))
}

#[must_use]
pub fn base64url_sha256(datos: &[u8]) -> String {
    URL_SAFE_NO_PAD.encode(Sha256::digest(datos))
}

/// Comparacion en tiempo constante para tokens y firmas cortas.
#[must_use]
pub fn constante_igual(a: &str, b: &str) -> bool {
    let (a, b) = (a.as_bytes(), b.as_bytes());
    a.len() == b.len() && a.iter().zip(b).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::TimeZone;

    fn t(dias: i64) -> DateTime<Utc> {
        Utc.with_ymd_and_hms(2026, 12, 1, 0, 0, 0).unwrap() + chrono::Duration::days(dias)
    }

    #[test]
    fn suscripcion_activa_vale_hasta_el_periodo_sin_pasar_de_14_dias() {
        let (estado, hasta) = calcular(true, Some(t(30)), None, t(0));
        assert_eq!(estado, Estado::Activa);
        assert_eq!(hasta, Some(t(14)));
    }

    #[test]
    fn trial_vigente_y_trial_vencido() {
        assert_eq!(calcular(false, None, Some(t(10)), t(0)).0, Estado::Prueba);
        assert_eq!(calcular(false, None, Some(t(-1)), t(0)).0, Estado::SinLicencia);
        assert_eq!(calcular(false, None, None, t(0)).0, Estado::SinLicencia);
    }

    #[test]
    fn periodo_vencido_no_es_licencia() {
        assert_eq!(calcular(true, Some(t(-1)), None, t(0)).0, Estado::SinLicencia);
    }

    #[test]
    fn la_firma_se_verifica_y_detecta_manipulacion() {
        use ed25519_dalek::{Signature, Verifier, VerifyingKey};
        let firma = ed25519_dalek::SigningKey::from_bytes(&[7u8; 32]);
        let lease = Lease {
            kid: "k1".into(),
            iss: "wandorius".into(),
            sub: "u".into(),
            email: "a@b.c".into(),
            machine_hash: "m".into(),
            status: "trial".into(),
            entitlements: vec!["plugins".into()],
            trial_until: Some(t(14)),
            valid_until: t(14),
            issued_at: t(0),
        };
        let token = lease.firmar(&firma).unwrap();
        let (cuerpo, sig) = token.split_once('.').unwrap();
        let json = URL_SAFE_NO_PAD.decode(cuerpo).unwrap();
        let sig = Signature::from_slice(&URL_SAFE_NO_PAD.decode(sig).unwrap()).unwrap();
        let publica: VerifyingKey = firma.verifying_key();
        assert!(publica.verify(&json, &sig).is_ok());

        // Cambiar un byte del payload invalida la firma: es lo que verifica el VST.
        let mut roto = json.clone();
        roto[0] ^= 0xFF;
        assert!(publica.verify(&roto, &sig).is_err());
    }
}