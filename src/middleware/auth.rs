use axum::async_trait;
use axum::extract::FromRequestParts;
use axum::http::request::Parts;
use axum::http::Method;
use chrono::{DateTime, Utc};
use uuid::Uuid;

use crate::errors::AppError;
use crate::models::user::UserRole;
use crate::models::User;
use crate::repositories::UserRepository;
use crate::services::SessionService;
use crate::AppState;

/// Nombre de la cookie de sesión
const SESSION_COOKIE: &str = "session_id";

/// Extractor que valida la sesión opaca `HttpOnly` y deja el usuario ya cargado
/// (sin SELECT extra en cada handler). La cookie es la única autoridad.
pub struct AuthUser {
    pub user_id: Uuid,
    pub email: String,
    pub role: UserRole,
    pub created_at: DateTime<Utc>,
}

#[async_trait]
impl FromRequestParts<AppState> for AuthUser {
    type Rejection = AppError;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        let user = resolve_user(parts, state).await?;

        if is_mutation(&parts.method) && has_session_cookie(parts) {
            verify_csrf(parts, state).await?;
        }

        Ok(Self {
            user_id: user.id,
            email: user.email,
            role: user.role,
            created_at: user.created_at,
        })
    }
}

/// Extractor opcional para endpoints que aceptan cuenta o identidad temporal.
/// Nunca interpreta `guest_game` como una cuenta; solo resuelve `session_id`.
pub struct OptionalAuthUser {
    pub user_id: Option<Uuid>,
}

#[async_trait]
impl FromRequestParts<AppState> for OptionalAuthUser {
    type Rejection = AppError;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        let has_session = has_session_cookie(parts);
        let user = resolve_optional_user(parts, state).await?;
        let user_id = user.map(|u| u.id);
        if has_session && user_id.is_none() {
            return Err(AppError::Unauthorized);
        }
        if is_mutation(&parts.method) && has_session {
            verify_csrf(parts, state).await?;
        }
        Ok(Self { user_id })
    }
}

/// Extractor que valida sesión Y verifica que el usuario sea admin.
pub struct AdminUser {
    pub user_id: Uuid,
}

#[async_trait]
impl FromRequestParts<AppState> for AdminUser {
    type Rejection = AppError;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        let user = resolve_user(parts, state).await?;

        if is_mutation(&parts.method) && has_session_cookie(parts) {
            verify_csrf(parts, state).await?;
        }

        if user.role != UserRole::Admin {
            return Err(AppError::Forbidden("Se requiere rol administrador".into()));
        }

        Ok(Self { user_id: user.id })
    }
}

/// Resuelve el usuario únicamente desde la cookie de sesión opaca.
async fn resolve_user(parts: &Parts, state: &AppState) -> Result<User, AppError> {
    resolve_optional_user(parts, state)
        .await?
        .ok_or(AppError::Unauthorized)
}

/// Resuelve una sesión válida sin interpretar cookies de juego como cuentas.
pub(crate) async fn resolve_optional_user(
    parts: &Parts,
    state: &AppState,
) -> Result<Option<User>, AppError> {
    let Some(raw_token) = extract_cookie(parts, SESSION_COOKIE) else {
        return Ok(None);
    };
    let Some(session) = SessionService::validate(&state.pool, raw_token)
        .await
        .map_err(|e| AppError::Internal(format!("Error validando sesión: {e}")))?
    else {
        return Ok(None);
    };
    let user = UserRepository::find_by_id(&state.pool, session.user_id)
        .await
        .map_err(|e| AppError::Internal(format!("Error verificando usuario: {e}")))?;
    Ok(user)
}

/// CSRF ligado a la sesión: el header debe hashear igual que el `csrf_hash`
/// guardado al crear la sesión (no basta que cookie y header coincidan).
async fn verify_csrf(parts: &Parts, state: &AppState) -> Result<(), AppError> {
    let raw_token = extract_cookie(parts, SESSION_COOKIE)
        .ok_or_else(|| AppError::Forbidden("CSRF token missing from cookie".into()))?;
    let csrf_header = parts
        .headers
        .get("X-CSRF-Token")
        .and_then(|v| v.to_str().ok())
        .ok_or_else(|| AppError::Forbidden("CSRF token missing from header".into()))?;
    let ok = SessionService::validate_csrf(&state.pool, raw_token, csrf_header)
        .await
        .map_err(|e| AppError::Internal(format!("Error validando CSRF: {e}")))?;
    if !ok {
        return Err(AppError::Forbidden("CSRF token mismatch".into()));
    }
    Ok(())
}

/// Extrae una cookie por nombre del header Cookie
fn extract_cookie<'a>(parts: &'a Parts, name: &str) -> Option<&'a str> {
    let cookie_header = parts.headers.get("cookie")?.to_str().ok()?;
    for pair in cookie_header.split(';') {
        let pair = pair.trim();
        if let Some(value) = pair.strip_prefix(name).and_then(|s| s.strip_prefix('=')) {
            return Some(value);
        }
    }
    None
}

/// Determina si el método HTTP es una mutación
fn is_mutation(method: &Method) -> bool {
    matches!(
        *method,
        Method::POST | Method::PUT | Method::PATCH | Method::DELETE
    )
}

/// Verifica si existe cookie de sesión
fn has_session_cookie(parts: &Parts) -> bool {
    extract_cookie(parts, SESSION_COOKIE).is_some()
}
