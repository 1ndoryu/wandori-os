use axum::extract::{ConnectInfo, State};
use axum::http::header::SET_COOKIE;
use axum::http::{HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::{delete, get, post};
use axum::{Json, Router};
use std::collections::HashMap;
use std::net::SocketAddr;
use std::sync::Mutex;
use std::time::Instant;
use uuid::Uuid;
use validator::Validate;

use argon2::PasswordVerifier;

use crate::errors::AppError;
use crate::handlers::dev_mail::DevMailMessage;
use crate::middleware::AuthUser;
use crate::rate_limit::ip_cliente;
use crate::models::user::UserResponse;
use crate::models::{
    ConfirmPasswordResetRequest, LoginMfaRequired, LoginRequest, PasswordResetRequest,
    RegisterRequest, RegistrationResponse, VerifyEmailRequest,
};
use crate::repositories::auth_audit_repo::AuthAuditRepository;
use crate::repositories::UserRepository;
use crate::services::session::Session;
use crate::services::{AuthService, SessionService};
use crate::AppState;

mod rate_limit;
mod session_cookies;
pub(crate) use rate_limit::check_auth_action_rate_limit;
use rate_limit::check_login_rate_limit;
pub(crate) use session_cookies::issue_session;
use session_cookies::{cookie_estatica, CSRF_TOKEN_EXPIRADO, GUEST_GAME_EXPIRADA, SESSION_ID_EXPIRADA};

/// [297A-8] Rate limit: máximo 5 intentos de login por IP por minuto
const MAX_LOGIN_ATTEMPTS: u8 = 5;
const RATE_LIMIT_WINDOW_SECS: u64 = 60;
const MAX_AUTH_ACTION_ATTEMPTS: u8 = 3;
const AUTH_ACTION_WINDOW_SECS: u64 = 300;

/// Almac�rn de rate limit por IP (en memoria)
pub type LoginRateLimit = Mutex<HashMap<String, (u8, Instant)>>;
pub type AuthActionRateLimit = Mutex<HashMap<String, (u8, Instant)>>;

async fn record_auth_audit(
    state: &AppState,
    user_id: Option<Uuid>,
    event_type: &str,
    ip: &str,
    succeeded: bool,
) -> Result<(), AppError> {
    AuthAuditRepository::record(&state.pool, user_id, event_type, ip, succeeded).await?;
    Ok(())
}

/// Registrar nuevo usuario
/// [297A-7] Registro público deshabilitado por defecto.
/// Solo se permite cuando `registration_enabled = 'true'` en `site_settings`.
#[utoipa::path(
    post,
    path = "/api/auth/register",
    request_body = RegisterRequest,
    responses(
        (status = 202, description = "Verificación requerida", body = RegistrationResponse),
        (status = 403, description = "Registro deshabilitado", body = ErrorResponse),
        (status = 409, description = "Email ya registrado", body = ErrorResponse),
        (status = 422, description = "Error de validación", body = ErrorResponse)
    )
)]
pub async fn register(
    State(state): State<AppState>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    Json(req): Json<RegisterRequest>,
) -> Result<(StatusCode, Json<RegistrationResponse>), AppError> {
    let ip = ip_cliente(&headers, Some(&addr.ip().to_string()));
    check_auth_action_rate_limit(&state.auth_action_rate_limit, "register", &ip)?;
    req.validate()
        .map_err(|e| AppError::Validation(e.to_string()))?;

    /* Verificar feature flag de registro */
    let settings = crate::repositories::settings_repo::SettingsRepository::get_keys(&state.pool, &["registration_enabled"])
        .await
        .map_err(|e| AppError::Internal(format!("Error verificando registro: {e}")))?;
    let registration_enabled = settings
        .get("registration_enabled")
        .is_some_and(|v| v == "true");

    if !registration_enabled {
        record_auth_audit(&state, None, "register", &ip, false).await?;
        return Err(AppError::Forbidden(
            "El registro público está deshabilitado".into(),
        ));
    }

    let email = req.email.clone();
    let (user_id, token) = match AuthService::register_verified(&state.pool, &req).await {
        Ok(result) => result,
        Err(error) => {
            record_auth_audit(&state, None, "register", &ip, false).await?;
            return Err(error);
        }
    };
    record_auth_audit(&state, Some(user_id), "register", &ip, true).await?;
    let link = format!("{}/verify-email?token={token}", state.site_url);
    deliver_account_link(
        &state,
        &email,
        "verifica tu cuenta",
        "verifica tu correo",
        &link,
    )
    .await?;
    Ok((
        StatusCode::ACCEPTED,
        Json(RegistrationResponse {
            message: "Revisa tu correo para verificar la cuenta".into(),
        }),
    ))
}

#[utoipa::path(
    post,
    path = "/api/auth/verify-email",
    request_body = VerifyEmailRequest,
    responses((status = 200, body = RegistrationResponse), (status = 400, body = ErrorResponse))
)]
pub async fn verify_email(
    State(state): State<AppState>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    Json(req): Json<VerifyEmailRequest>,
) -> Result<Json<RegistrationResponse>, AppError> {
    let ip = ip_cliente(&headers, Some(&addr.ip().to_string()));
    check_auth_action_rate_limit(&state.auth_action_rate_limit, "verify-email", &ip)?;
    req.validate()
        .map_err(|e| AppError::Validation(e.to_string()))?;
    let result = AuthService::verify_email(&state.pool, &req.token).await;
    record_auth_audit(&state, None, "verify_email", &ip, result.is_ok()).await?;
    result?;
    Ok(Json(RegistrationResponse {
        message: "Cuenta verificada. Ya puedes iniciar sesión".into(),
    }))
}

#[utoipa::path(
    post,
    path = "/api/auth/password-reset",
    request_body = PasswordResetRequest,
    responses((status = 202, body = RegistrationResponse))
)]
pub async fn request_password_reset(
    State(state): State<AppState>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    Json(req): Json<PasswordResetRequest>,
) -> Result<(StatusCode, Json<RegistrationResponse>), AppError> {
    let ip = ip_cliente(&headers, Some(&addr.ip().to_string()));
    check_auth_action_rate_limit(&state.auth_action_rate_limit, "password-reset", &ip)?;
    req.validate()
        .map_err(|e| AppError::Validation(e.to_string()))?;
    let token = match AuthService::issue_password_reset(&state.pool, &req.email).await {
        Ok(token) => {
            record_auth_audit(&state, None, "password_reset_request", &ip, true).await?;
            token
        }
        Err(error) => {
            record_auth_audit(&state, None, "password_reset_request", &ip, false).await?;
            return Err(error);
        }
    };
    if let Some(token) = token {
        let link = format!("{}/reset-password?token={token}", state.site_url);
        deliver_account_link(
            &state,
            &req.email,
            "restablece tu contraseña",
            "restablecer contraseña",
            &link,
        )
        .await?;
    }
    Ok((
        StatusCode::ACCEPTED,
        Json(RegistrationResponse {
            message: "Si la cuenta existe, recibirás instrucciones por correo".into(),
        }),
    ))
}

#[utoipa::path(
    post,
    path = "/api/auth/password-reset/confirm",
    request_body = ConfirmPasswordResetRequest,
    responses((status = 204), (status = 400, body = ErrorResponse))
)]
pub async fn reset_password(
    State(state): State<AppState>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    Json(req): Json<ConfirmPasswordResetRequest>,
) -> Result<StatusCode, AppError> {
    let ip = ip_cliente(&headers, Some(&addr.ip().to_string()));
    check_auth_action_rate_limit(&state.auth_action_rate_limit, "password-reset-confirm", &ip)?;
    req.validate()
        .map_err(|e| AppError::Validation(e.to_string()))?;
    let result = AuthService::reset_password(&state.pool, &req.token, &req.password).await;
    record_auth_audit(&state, None, "password_reset_confirm", &ip, result.is_ok()).await?;
    result?;
    Ok(StatusCode::NO_CONTENT)
}

/// Iniciar sesión O�� [297A-8] crea sesión opaca en cookie `HttpOnly`
/* [018A-63] El contrato declara 204 (no 200): la sesión viaja en Set-Cookie sin
 * cuerpo, igual que logout/resetPassword. Antes el cliente esperaba 200 y
 * mostraba "credenciales incorrectas" pese al login exitoso. */
#[utoipa::path(
    post,
    path = "/api/auth/login",
    request_body = LoginRequest,
    responses(
        (status = 204, description = "Login exitoso; la sesión viaja en cookie Set-Cookie"),
        (status = 202, description = "Segundo factor requerido", body = LoginMfaRequired),
        (status = 401, description = "Credenciales inválidas", body = ErrorResponse),
        (status = 403, description = "Rate limit", body = ErrorResponse)
    )
)]
pub async fn login(
    State(state): State<AppState>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    Json(req): Json<LoginRequest>,
) -> Result<Response, AppError> {
    req.validate()
        .map_err(|e| AppError::Validation(e.to_string()))?;

    /* [297A-8] Rate limit por IP */
    let ip = ip_cliente(&headers, Some(&addr.ip().to_string()));
    let clave_login = format!("{ip}:{}", req.email.trim().to_lowercase());
    check_login_rate_limit(&state.login_rate_limit, &clave_login)?;

    /* Verificar credenciales */
    let Some(user) =
        UserRepository::find_by_email(&state.pool, &req.email.trim().to_lowercase())
        .await
        .map_err(|e| AppError::Internal(format!("Error buscando usuario: {e}")))?
    else {
        crate::repositories::auth_audit_repo::AuthAuditRepository::record(
            &state.pool,
            None,
            "login_failed",
            &ip,
            false,
        )
        .await?;
        return Err(AppError::Unauthorized);
    };

    /* Argon2 fuera del worker async, con semáforo de concurrencia. */
    let password_plana = req.password.clone();
    let hash_guardado = user.password_hash.clone();
    let _permiso_argon2 = crate::services::auth::adquirir_permiso_argon2().await?;
    let verificada = tokio::task::spawn_blocking(move || {
        let parsed = argon2::PasswordHash::new(&hash_guardado)
            .map_err(|e| AppError::Internal(format!("Hash guardado inválido: {e}")))?;
        Ok::<bool, AppError>(
            argon2::Argon2::default()
                .verify_password(password_plana.as_bytes(), &parsed)
                .is_ok(),
        )
    })
    .await
    .map_err(|e| AppError::Internal(format!("Tarea argon2 falló: {e}")))?;

    if !verificada? {
        crate::repositories::auth_audit_repo::AuthAuditRepository::record(
            &state.pool,
            Some(user.id),
            "login_failed",
            &ip,
            false,
        )
        .await?;
        return Err(AppError::Unauthorized);
    }

    if !UserRepository::is_email_verified(&state.pool, user.id).await? {
        return Err(AppError::Forbidden(
            "Debes verificar tu correo antes de iniciar sesión".into(),
        ));
    }

    /* [297A-13] Segundo factor: si la cuenta tiene TOTP activo, el login NO
     * emite sesión todavía; devuelve un reto de un solo uso (TTL 5 min) que
     * el cliente debe confirmar con un código válido en /mfa/totp/verify. */
    if UserRepository::is_totp_enabled(&state.pool, user.id).await? {
        let challenge = AuthService::issue_totp_challenge(&state.pool, user.id).await?;
        AuthAuditRepository::record(
            &state.pool,
            Some(user.id),
            "mfa_challenge_issued",
            &ip,
            true,
        )
        .await?;
        return Ok((
            StatusCode::ACCEPTED,
            Json(LoginMfaRequired {
                mfa: "totp".into(),
                challenge,
            }),
        )
            .into_response());
    }

    AuthAuditRepository::record(&state.pool, Some(user.id), "login_succeeded", &ip, true).await?;
    issue_session(&state, user.id, &ip).await
}

/// Obtener usuario actual O�� [297A-8] lee sesión de cookie
/* [018A-24] Las rutas de sesión se documentan con la misma cookie opaca que
 * consume el middleware; no se expone token ni contrato Bearer. */
#[utoipa::path(
    get,
    path = "/api/auth/me",
    responses(
        (status = 200, description = "Usuario autenticado", body = UserResponse),
        (status = 401, description = "No autorizado", body = ErrorResponse)
    ),
    security(("session_cookie" = []))
)]
pub async fn me(
    State(_state): State<AppState>,
    auth: AuthUser,
) -> Result<Json<UserResponse>, AppError> {
    /* El extractor ya cargó el usuario: sin SELECT extra por request. */
    Ok(Json(UserResponse {
        id: auth.user_id,
        email: auth.email,
        role: auth.role,
        created_at: auth.created_at,
    }))
}

/// Cerrar sesión O�� [297A-8] revoca sesión y limpia cookies
#[utoipa::path(
    post,
    path = "/api/auth/logout",
    responses(
        (status = 204, description = "Sesión cerrada"),
        (status = 401, description = "No autorizado", body = ErrorResponse)
    ),
    security(("session_cookie" = []))
)]
pub async fn logout(
    State(state): State<AppState>,
    _auth: AuthUser,
    headers: HeaderMap,
) -> Result<(HeaderMap, StatusCode), AppError> {
    /* Extraer token de sesión para revocarlo */
    let cookie_header = headers
        .get("cookie")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");

    for pair in cookie_header.split(';') {
        let pair = pair.trim();
        if let Some(token) = pair.strip_prefix("session_id=").filter(|s| !s.is_empty()) {
            let _ = SessionService::revoke_by_token(&state.pool, token).await;
            break;
        }
    }

    /* Limpiar cookies */
    let mut response_headers = HeaderMap::new();
    response_headers.append(SET_COOKIE, cookie_estatica(SESSION_ID_EXPIRADA)?);
    response_headers.append(SET_COOKIE, cookie_estatica(CSRF_TOKEN_EXPIRADO)?);
    /* [297A-76] El logout tambi�rn expira la identidad temporal de juego. */
    response_headers.append(SET_COOKIE, cookie_estatica(GUEST_GAME_EXPIRADA)?);

    Ok((response_headers, StatusCode::NO_CONTENT))
}

/// Listar sesiones activas del usuario O�� [297A-8]
#[utoipa::path(
    get,
    path = "/api/auth/sessions",
    responses(
        (status = 200, description = "Sesiones activas", body = [Session]),
        (status = 401, description = "No autorizado", body = ErrorResponse)
    ),
    security(("session_cookie" = []))
)]
pub async fn list_sessions(
    State(state): State<AppState>,
    auth: AuthUser,
) -> Result<Json<Vec<Session>>, AppError> {
    let sessions = SessionService::list_for_user(&state.pool, auth.user_id).await?;
    Ok(Json(sessions))
}

/// Revocar una sesión específica O�� [297A-8]
#[utoipa::path(
    delete,
    path = "/api/auth/sessions/{id}",
    params(("id" = uuid::Uuid, Path, description = "ID de la sesión")),
    responses(
        (status = 204, description = "Sesión revocada"),
        (status = 401, description = "No autorizado", body = ErrorResponse),
        (status = 404, description = "No encontrado", body = ErrorResponse)
    ),
    security(("session_cookie" = []))
)]
pub async fn revoke_session(
    State(state): State<AppState>,
    auth: AuthUser,
    axum::extract::Path(session_id): axum::extract::Path<uuid::Uuid>,
) -> Result<StatusCode, AppError> {
    /* Verificar que la sesión pertenece al usuario */
    let sessions = SessionService::list_for_user(&state.pool, auth.user_id).await?;
    if !sessions.iter().any(|s| s.id == session_id) {
        return Err(AppError::NotFound("Sesión no encontrada".into()));
    }

    SessionService::revoke_by_id(&state.pool, session_id).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Envía un enlace de cuenta: Resend real si hay proveedor (producción); en
/// desarrollo lo mockea en el buzón dev + log. El token nunca viaja en la API.
/// [297A-13]
async fn deliver_account_link(
    state: &AppState,
    to_email: &str,
    subject: &str,
    heading: &str,
    link: &str,
) -> Result<(), AppError> {
    if let Some(api_key) = state.resend_api_key.as_deref() {
        crate::services::email::EmailService::send_account_link(
            api_key,
            &state.email_from,
            to_email,
            subject,
            heading,
            link,
        )
        .await
    } else {
        tracing::info!(to = %to_email, %link, "[dev-mail] {subject}");
        state
            .dev_mailbox
            .lock()
            .map_err(|e| AppError::Internal(format!("Error escribiendo buzón dev: {e}")))?
            .push(DevMailMessage::new(to_email, subject, link));
        Ok(())
    }
}



#[cfg(test)]
#[path = "auth/tests.rs"]
mod tests;

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/auth/register", post(register))
        .route("/auth/verify-email", post(verify_email))
        .route("/auth/password-reset", post(request_password_reset))
        .route("/auth/password-reset/confirm", post(reset_password))
        .route("/auth/login", post(login))
        .route("/auth/mfa/totp/status", get(super::auth_totp::totp_status))
        .route("/auth/mfa/totp/setup", post(super::auth_totp::totp_setup))
        .route("/auth/mfa/totp/confirm", post(super::auth_totp::totp_confirm))
        .route("/auth/mfa/totp/disable", post(super::auth_totp::totp_disable))
        .route("/auth/mfa/totp/verify", post(super::auth_totp::mfa_verify))
        .route("/auth/me", get(me))
        .route("/auth/logout", post(logout))
        .route("/auth/sessions", get(list_sessions))
        .route("/auth/sessions/:id", delete(revoke_session))
}

