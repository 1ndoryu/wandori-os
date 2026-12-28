// Relay LLM para la consola unkernel del OS (plan UNK F4).
//
// El guest (glory-harness dentro de la Terminal) no tiene red directa: sus
// proveedores son HTTPS fijos y fetchRoutes solo intercepta HTTP plano. Por
// eso glory usa GLORY_URL_<PROVEEDOR>=http://llm.local/<proveedor>/... y el
// host traduce esa peticion a POST /api/llm-relay/<proveedor>/<ruta>, que es
// lo unico que sale a internet desde aqui: allowlist cerrada de host+ruta,
// sesion admin obligatoria y la Authorization del usuario nunca se registra.

use crate::middleware::AuthUser;
use crate::models::user::UserRole;
use crate::rate_limit::{check_api_rate_limit, CUOTA_LLM_RELAY};
use crate::AppState;
use axum::body::Bytes;
use axum::extract::{Path, State};
use axum::http::{header, HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::post;
use axum::{Json, Router};
use serde_json::json;
use std::sync::OnceLock;
use std::time::Duration;

/// Tope del cuerpo que se reenvia (un turno de chat cabe de sobra).
const MAX_CUERPO: usize = 1024 * 1024;

/// Destino permitido para (proveedor, ruta del guest): URL HTTPS completa o
/// None si no esta en la allowlist. La ruta llega sin la barra inicial.
fn destino(proveedor: &str, ruta: &str) -> Option<String> {
    let (base, permitidas): (&str, &[&str]) = match proveedor {
        "deepseek" => ("https://api.deepseek.com", &["chat/completions"]),
        "groq" => ("https://api.groq.com/openai/v1", &["chat/completions"]),
        "cerebras" => ("https://api.cerebras.ai/v1", &["chat/completions"]),
        "commandcode" => ("https://api.commandcode.ai/provider/v1", &["chat/completions"]),
        "opencode-go" => (
            "https://opencode.ai/zen/go/v1",
            &["chat/completions", "responses"],
        ),
        _ => return None,
    };
    permitidas
        .iter()
        .find(|p| **p == ruta)
        .map(|p| format!("{base}/{p}"))
}

fn cliente() -> &'static reqwest::Client {
    static CLIENTE: OnceLock<reqwest::Client> = OnceLock::new();
    CLIENTE.get_or_init(|| {
        reqwest::Client::builder()
            .timeout(Duration::from_secs(180))
            .connect_timeout(Duration::from_secs(10))
            .build()
            .unwrap_or_else(|_| reqwest::Client::new())
    })
}

fn error(status: StatusCode, codigo: &str) -> Response {
    (status, Json(json!({ "error": codigo }))).into_response()
}

/// POST /api/llm-relay/:proveedor/*ruta — reenvia el turno al proveedor.
pub async fn retransmitir(
    State(estado): State<AppState>,
    usuario: AuthUser,
    Path((proveedor, ruta)): Path<(String, String)>,
    headers: HeaderMap,
    cuerpo: Bytes,
) -> Response {
    if usuario.role != UserRole::Admin {
        return error(StatusCode::FORBIDDEN, "relay_solo_admin");
    }
    /* [V49] Rate limit del relay LLM por usuario (solo admin). */
    if let Err(e) = check_api_rate_limit(
        &estado.api_rate_limit,
        "llm-relay",
        &usuario.user_id.to_string(),
        &CUOTA_LLM_RELAY,
    ) {
        return e.into_response();
    }
    let Some(url) = destino(&proveedor, &ruta) else {
        return error(StatusCode::NOT_FOUND, "relay_destino_no_permitido");
    };
    if cuerpo.len() > MAX_CUERPO {
        return error(StatusCode::PAYLOAD_TOO_LARGE, "relay_cuerpo_demasiado_grande");
    }

    let mut peticion = cliente().post(&url).body(cuerpo.to_vec());
    for nombre in [header::AUTHORIZATION, header::CONTENT_TYPE, header::ACCEPT] {
        if let Some(valor) = headers.get(&nombre) {
            peticion = peticion.header(nombre, valor.clone());
        }
    }

    let Ok(respuesta) = peticion.send().await else {
        return error(StatusCode::BAD_GATEWAY, "relay_sin_proveedor");
    };
    let estado = StatusCode::from_u16(respuesta.status().as_u16())
        .unwrap_or(StatusCode::BAD_GATEWAY);
    let tipo = respuesta
        .headers()
        .get(header::CONTENT_TYPE)
        .cloned()
        .unwrap_or_else(|| header::HeaderValue::from_static("application/json"));
    let Ok(datos) = respuesta.bytes().await else {
        return error(StatusCode::BAD_GATEWAY, "relay_respuesta_ilegible");
    };
    let mut salida = Response::new(axum::body::Body::from(datos));
    *salida.status_mut() = estado;
    salida.headers_mut().insert(header::CONTENT_TYPE, tipo);
    salida
}

/// Rutas bajo /api (el router anade el prefijo).
pub fn routes() -> Router<AppState> {
    Router::new().route("/llm-relay/:proveedor/*ruta", post(retransmitir))
}

#[cfg(test)]
mod pruebas {
    use super::destino;

    #[test]
    fn allowlist_solo_destinos_conocidos() {
        assert_eq!(
            destino("deepseek", "chat/completions").as_deref(),
            Some("https://api.deepseek.com/chat/completions")
        );
        assert_eq!(
            destino("groq", "chat/completions").as_deref(),
            Some("https://api.groq.com/openai/v1/chat/completions")
        );
        assert_eq!(
            destino("opencode-go", "responses").as_deref(),
            Some("https://opencode.ai/zen/go/v1/responses")
        );
        assert!(destino("deepseek", "models").is_none());
        assert!(destino("evil", "chat/completions").is_none());
        assert!(destino("deepseek", "../chat/completions").is_none());
    }
}
