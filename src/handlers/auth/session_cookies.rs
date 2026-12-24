use axum::http::header::SET_COOKIE;
use axum::http::{HeaderMap, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};
use uuid::Uuid;

use crate::errors::AppError;
use crate::services::SessionService;
use crate::AppState;

/// Emite sesión opaca + cookies (sesión `HttpOnly`, `CSRF` y expiración de la
/// identidad invitada del juego) y devuelve la respuesta `204`.
/// [297A-13] Compartido por el login directo y la verificación de segundo
/// factor para que ambas rutas construyan exactamente las mismas cookies.
pub(crate) async fn issue_session(
    state: &AppState,
    user_id: Uuid,
    ip: &str,
) -> Result<Response, AppError> {
    let session_result = SessionService::create(&state.pool, user_id, Some(ip), None).await?;

    let mut headers = HeaderMap::new();

    let session_cookie = format!(
        "session_id={}; Path=/; HttpOnly; SameSite=Lax; Max-Age={}",
        session_result.raw_token,
        7 * 24 * 60 * 60, // 7 días
    );
    let session_cookie = if state.site_url.starts_with("https") {
        format!("{session_cookie}; Secure")
    } else {
        session_cookie
    };
    headers.append(
        SET_COOKIE,
        session_cookie
            .parse()
            .map_err(|e| AppError::Internal(format!("Error construyendo cookie de sesión: {e}")))?,
    );

    let csrf_cookie = format!(
        "csrf_token={}; Path=/; SameSite=Lax; Max-Age={}",
        session_result.csrf_token,
        7 * 24 * 60 * 60,
    );
    let csrf_cookie = if state.site_url.starts_with("https") {
        format!("{csrf_cookie}; Secure")
    } else {
        csrf_cookie
    };
    headers.append(
        SET_COOKIE,
        csrf_cookie
            .parse()
            .map_err(|e| AppError::Internal(format!("Error construyendo cookie CSRF: {e}")))?,
    );

    /* [297A-76] Reclamación invitado→cuenta: al autenticarse, la identidad
     * temporal de juego deja de aplicarse. Se expira la cookie `guest_game`. */
    headers.append(SET_COOKIE, cookie_estatica(GUEST_GAME_EXPIRADA)?);

    Ok((headers, StatusCode::NO_CONTENT).into_response())
}

/* Valores CONSTANTES de expiración de cookies. */
pub(super) const SESSION_ID_EXPIRADA: &str = "session_id=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0";
pub(super) const CSRF_TOKEN_EXPIRADO: &str = "csrf_token=; Path=/; SameSite=Lax; Max-Age=0";
pub(super) const GUEST_GAME_EXPIRADA: &str = "guest_game=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0";

/* Cabecera `Set-Cookie` a partir de un valor constante ya conocido. [por que]
 * Antes cada constante se construía con `"...".parse().expect(..)`: el valor es
 * válido por construcción, así que el pánico era inalcanzable y el gate lo
 * contaba como deuda. Con `from_str` + `?` un fallo imposible se convierte en
 * error HTTP explícito en lugar de pánico, y el valor sale del handler. */
pub(super) fn cookie_estatica(valor: &str) -> Result<HeaderValue, AppError> {
    HeaderValue::from_str(valor)
        .map_err(|e| AppError::Internal(format!("Error construyendo cookie estática: {e}")))
}
