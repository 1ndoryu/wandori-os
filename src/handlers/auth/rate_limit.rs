use std::time::Instant;

use crate::errors::AppError;

use super::{AuthActionRateLimit, LoginRateLimit, MAX_LOGIN_ATTEMPTS, RATE_LIMIT_WINDOW_SECS, MAX_AUTH_ACTION_ATTEMPTS, AUTH_ACTION_WINDOW_SECS};

/// Verifica rate limit para una IP. Retorna Ok(()) si permitido, Err si bloqueado.
fn check_rate_limit(
    rate_limit: &AuthActionRateLimit,
    key: &str,
    max_attempts: u8,
    window_secs: u64,
    message: &'static str,
) -> Result<(), AppError> {
    let mut map = rate_limit
        .lock()
        .map_err(|e| AppError::Internal(format!("Error verificando rate limit: {e}")))?;

    let now = Instant::now();

    // Limpiar entradas expiradas
    map.retain(|_, (_, instant)| now.duration_since(*instant).as_secs() < window_secs);

    if let Some((count, first)) = map.get_mut(key) {
        if now.duration_since(*first).as_secs() >= window_secs {
            /* Ventana expirada — resetear */
            map.insert(key.to_string(), (1, now));
            Ok(())
        } else if *count >= max_attempts {
            Err(AppError::Forbidden(message.into()))
        } else {
            *count += 1;
            Ok(())
        }
    } else {
        map.insert(key.to_string(), (1, now));
        Ok(())
    }
}

pub(super) fn check_login_rate_limit(rate_limit: &LoginRateLimit, ip: &str) -> Result<(), AppError> {
    check_rate_limit(
        rate_limit,
        ip,
        MAX_LOGIN_ATTEMPTS,
        RATE_LIMIT_WINDOW_SECS,
        "Demasiados intentos de login. Intenta de nuevo en un minuto.",
    )
}

pub(crate) fn check_auth_action_rate_limit(
    rate_limit: &AuthActionRateLimit,
    action: &str,
    ip: &str,
) -> Result<(), AppError> {
    let key = format!("{action}:{ip}");
    check_rate_limit(
        rate_limit,
        &key,
        MAX_AUTH_ACTION_ATTEMPTS,
        AUTH_ACTION_WINDOW_SECS,
        "Demasiadas solicitudes. Intenta de nuevo más tarde.",
    )
}
