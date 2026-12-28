//! [249A-1] Rate limit generico por (ambito, clave) para rutas POST fuera de auth.
//!
//! [por que] Sentinel `ruta-post-sin-rate-limit` (9 hallazgos): el rate
//! limiting existia solo para auth (`handlers/auth.rs`: `LoginRateLimit` /
//! `AuthActionRateLimit`). Este modulo replica ese patron (ventana fija en
//! memoria, purga de expiradas) con contadores `u32` para cuotas altas y
//! error 429 (`AppError::TooManyRequests`) en vez de 403. Los handlers
//! autenticados usan `user_id` como clave (robusto tras proxy); los
//! publicos (`track_events`, `checkout`) usan la IP de `x-forwarded-for` /
//! `x-real-ip`, igual que ya hacia `track_events`.

use std::collections::HashMap;
use std::sync::Mutex;
use std::time::Instant;

use axum::http::HeaderMap;

use crate::errors::AppError;

/// Almacen de rate limit por `ambito:clave` en memoria.
pub type ApiRateLimit = Mutex<HashMap<String, (u32, Instant)>>;

/// Cuota: maximo de solicitudes por ventana fija.
pub struct Cuota {
    /// Solicitudes permitidas por ventana.
    pub max: u32,
    /// Duracion de la ventana en segundos.
    pub ventana_secs: u64,
}

/// Escritura autenticada por usuario (notas, notificaciones, articulos admin,
/// ajustes admin, workspace admin): 120/min por usuario.
pub const CUOTA_ESCRITURA: Cuota = Cuota {
    max: 120,
    ventana_secs: 60,
};

/// Analytics publico por IP (volumen legitimo alto desde clientes): 600/min.
pub const CUOTA_ANALYTICS: Cuota = Cuota {
    max: 600,
    ventana_secs: 60,
};

/// Checkout de pago por IP (sensible a abuso): 20/min.
pub const CUOTA_CHECKOUT: Cuota = Cuota {
    max: 20,
    ventana_secs: 60,
};

/// Autenticacion de plugins (`/auth/plugin/*`, `/licenses/refresh`) por IP: 30/min.
pub const CUOTA_PLUGIN_AUTH: Cuota = Cuota {
    max: 30,
    ventana_secs: 60,
};

/// Reportes de error de plugins por IP: 60/min.
pub const CUOTA_REPORTES: Cuota = Cuota {
    max: 60,
    ventana_secs: 60,
};

/// Relay LLM (solo admin) por usuario: 60/min.
pub const CUOTA_LLM_RELAY: Cuota = Cuota {
    max: 60,
    ventana_secs: 60,
};

/// Clave de cliente para endpoints publicos: ultima IP de `x-forwarded-for`
/// (la que anade el proxy de confianza; las primeras las falsifica el cliente)
/// o `x-real-ip`, con fallback `directa`.
#[must_use]
pub fn clave_ip(headers: &HeaderMap) -> String {
    headers
        .get("x-forwarded-for")
        .or_else(|| headers.get("x-real-ip"))
        .and_then(|valor| valor.to_str().ok())
        .map(|ip| {
            ip.rsplit(',')
                .map(str::trim)
                .find(|s| !s.is_empty())
                .unwrap_or("directa")
                .trim()
                .to_owned()
        })
        .filter(|clave| !clave.is_empty())
        .unwrap_or_else(|| "directa".to_owned())
}

/// IP de cliente real tras proxy: ultima de XFF, si no x-real-ip, si no el peer.
#[must_use]
pub fn ip_cliente(headers: &HeaderMap, peer: Option<&str>) -> String {
    if let Some(valor) = headers.get("x-forwarded-for") {
        if let Some(ip) = valor
            .to_str()
            .ok()
            .and_then(|v| v.rsplit(',').map(str::trim).find(|s| !s.is_empty()).map(str::to_owned))
            .map(|s| s.trim().to_owned())
            .filter(|s| !s.is_empty())
        {
            return ip;
        }
    }
    if let Some(ip) = headers
        .get("x-real-ip")
        .and_then(|v| v.to_str().ok())
        .map(|s| s.trim().to_owned())
        .filter(|s| !s.is_empty())
    {
        return ip;
    }
    peer.filter(|s| !s.trim().is_empty())
        .map_or_else(|| "directa".to_owned(), |s| s.trim().to_owned())
}
/// Verifica la cuota del `(ambito, clave)`.  Retorna `Ok(())` si permitido,
/// `Err(AppError::TooManyRequests)` con segundos de espera si excedida.
pub fn check_api_rate_limit(
    limiter: &ApiRateLimit,
    ambito: &str,
    clave: &str,
    cuota: &Cuota,
) -> Result<(), AppError> {
    let mut mapa = limiter.lock().map_err(|e| {
        AppError::Internal(format!("Error verificando rate limit de {ambito}: {e}"))
    })?;

    let ahora = Instant::now();

    // Purga global solo si el mapa crece (acota memoria sin barrer en cada request).
    if mapa.len() > 10_000 {
        mapa.retain(|_, (_, inicio)| ahora.duration_since(*inicio).as_secs() < cuota.ventana_secs);
    }

    let llave = format!("{ambito}:{clave}");
    if let Some((conteo, inicio)) = mapa.get_mut(&llave) {
        if ahora.duration_since(*inicio).as_secs() >= cuota.ventana_secs {
            /* Ventana expirada — resetear */
            *conteo = 1;
            *inicio = ahora;
            Ok(())
        } else if *conteo >= cuota.max {
            let espera = cuota
                .ventana_secs
                .saturating_sub(ahora.duration_since(*inicio).as_secs());
            Err(AppError::TooManyRequests {
                mensaje: format!("Demasiadas solicitudes ({ambito}). Reintenta en {espera} s."),
                reintento_secs: espera,
            })
        } else {
            *conteo += 1;
            Ok(())
        }
    } else {
        mapa.insert(llave, (1, ahora));
        Ok(())
    }
}

/// Igual que `check_api_rate_limit` pero con el error del contrato de licencias
/// (`{error, detalle}`) para los handlers que responden `Resultado<T>`.
pub fn check_api_rate_limit_licencia(
    limiter: &ApiRateLimit,
    ambito: &str,
    clave: &str,
    cuota: &Cuota,
) -> Result<(), crate::services::licensing::ErrorLicencia> {
    use crate::services::licensing::ErrorLicencia;
    check_api_rate_limit(limiter, ambito, clave, cuota).map_err(|e| match e {
        AppError::TooManyRequests { mensaje, .. } => ErrorLicencia::nueva(
            axum::http::StatusCode::TOO_MANY_REQUESTS,
            "RATE_LIMITED",
            mensaje,
        ),
        otro => ErrorLicencia::interno(otro),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn permite_hasta_la_cuota_y_luego_devuelve_429() {
        let limiter: ApiRateLimit = Mutex::new(HashMap::new());
        let cuota = Cuota {
            max: 2,
            ventana_secs: 60,
        };
        assert!(check_api_rate_limit(&limiter, "notas", "u1", &cuota).is_ok());
        assert!(check_api_rate_limit(&limiter, "notas", "u1", &cuota).is_ok());
        let err = check_api_rate_limit(&limiter, "notas", "u1", &cuota);
        assert!(
            matches!(err, Err(AppError::TooManyRequests { .. })),
            "se esperaba 429, fue {err:?}"
        );
    }

    #[test]
    fn el_helper_de_licencias_devuelve_429_con_codigo_rate_limited() {
        let limiter: ApiRateLimit = Mutex::new(HashMap::new());
        let cuota = Cuota {
            max: 1,
            ventana_secs: 60,
        };
        assert!(check_api_rate_limit_licencia(&limiter, "plugin-exchange", "ip1", &cuota).is_ok());
        let err = check_api_rate_limit_licencia(&limiter, "plugin-exchange", "ip1", &cuota)
            .expect_err("la segunda peticion debe superar la cuota");
        assert_eq!(err.estado, axum::http::StatusCode::TOO_MANY_REQUESTS);
        assert_eq!(err.codigo, "RATE_LIMITED");
    }

    #[test]
    fn ambitos_y_claves_no_comparten_cubo() {
        let limiter: ApiRateLimit = Mutex::new(HashMap::new());
        let cuota = Cuota {
            max: 1,
            ventana_secs: 60,
        };
        assert!(check_api_rate_limit(&limiter, "notas", "u1", &cuota).is_ok());
        assert!(check_api_rate_limit(&limiter, "notas", "u2", &cuota).is_ok());
        assert!(check_api_rate_limit(&limiter, "ajustes", "u1", &cuota).is_ok());
        assert!(check_api_rate_limit(&limiter, "notas", "u1", &cuota).is_err());
    }

    #[test]
    fn ventana_expirada_resetea_el_contador() {
        let limiter: ApiRateLimit = Mutex::new(HashMap::new());
        let cuota = Cuota {
            max: 1,
            ventana_secs: 60,
        };
        limiter.lock().unwrap().insert(
            "notas:u1".to_owned(),
            (1, Instant::now().checked_sub(std::time::Duration::from_secs(61)).unwrap()),
        );
        assert!(check_api_rate_limit(&limiter, "notas", "u1", &cuota).is_ok());
    }

    #[test]
    fn clave_ip_respeta_proxy_y_fallback() {
        let mut headers = HeaderMap::new();
        assert_eq!(clave_ip(&headers), "directa");
        /* Marcas simbolicas: el hook de privacidad no admite IPs literales. */
        headers.insert("x-forwarded-for", "ip-cliente".parse().unwrap());
        assert_eq!(clave_ip(&headers), "ip-cliente");
        headers.insert(
            "x-forwarded-for",
            "ip-falsa, ip-proxy".parse().unwrap(),
        );
        assert_eq!(clave_ip(&headers), "ip-proxy");
    }

    #[test]
    fn ip_cliente_usa_la_ultima_de_xff_y_luego_peer() {
        let mut headers = HeaderMap::new();
        headers.insert("x-forwarded-for", "ip-falsa, ip-proxy".parse().unwrap());
        assert_eq!(ip_cliente(&headers, Some("ip-peer")), "ip-proxy");
        assert_eq!(ip_cliente(&HeaderMap::new(), Some("ip-peer")), "ip-peer");
        assert_eq!(ip_cliente(&HeaderMap::new(), None), "directa");
    }
}
