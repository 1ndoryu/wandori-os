// Reportes de error de los VST (12CA-10). Llegan sin sesión —un plugin roto no tiene por qué estar
// autenticado— y solo se guardan: la lectura desde administración llega con `GET /api/admin/reports`.
// [por que se acota aquí también] El cliente ya sanea, pero el servidor no se fía de lo que le manden.

use crate::services::licensing::{ErrorLicencia as Api, Resultado};
use crate::rate_limit::{check_api_rate_limit_licencia, clave_ip, CUOTA_REPORTES};
use crate::AppState;
use axum::extract::{DefaultBodyLimit, State};
use axum::routing::post;
use axum::Router;
use axum::http::{HeaderMap, StatusCode};
use axum::Json;
use serde::Deserialize;
use serde_json::{json, Value};

/// Tipos que entiende el cliente (`depurar/errores.rs`). Cualquier otro es un cuerpo inválido.
const TIPOS: [&str; 6] = ["js", "promesa", "render", "panico", "error", "aviso"];
const MAX_MENSAJE: usize = 2000;

#[derive(Deserialize)]
pub struct Reporte {
    /// Opcional: el cliente viejo podía no mandarlo.
    tipo: Option<String>,
    mensaje: String,
    producto: Option<String>,
    slug: Option<String>,
    version: Option<String>,
    so: Option<String>,
}

/// `POST /api/reports` — 201 con el id, o 400 con `{error, detalle}`.
pub async fn recibir(
    State(e): State<AppState>,
    headers: HeaderMap,
    Json(cuerpo): Json<Reporte>,
) -> Resultado<(StatusCode, Json<Value>)> {
    /* [V49] Rate limit de reportes de error por IP (endpoint publico). */
    check_api_rate_limit_licencia(
        &e.api_rate_limit,
        "reports",
        &clave_ip(&headers),
        &CUOTA_REPORTES,
    )?;
    let tipo = cuerpo.tipo.unwrap_or_else(|| "error".to_string());
    if !TIPOS.contains(&tipo.as_str()) {
        return Err(Api::mala_peticion("tipo de reporte no válido"));
    }
    let mensaje = sanear(&cuerpo.mensaje);
    if mensaje.is_empty() {
        return Err(Api::mala_peticion("el reporte no lleva mensaje"));
    }
    if mensaje.chars().count() > MAX_MENSAJE {
        return Err(Api::mala_peticion("mensaje demasiado largo"));
    }

    let id = sqlx::query_scalar::<_, uuid::Uuid>(
        "INSERT INTO error_reports (tipo, mensaje, producto, slug, version, so)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
    )
    .bind(&tipo)
    .bind(&mensaje)
    .bind(corto(cuerpo.producto.as_deref(), 40))
    .bind(corto(cuerpo.slug.as_deref(), 40))
    .bind(corto(cuerpo.version.as_deref(), 20))
    .bind(corto(cuerpo.so.as_deref(), 20))
    .fetch_one(&e.pool)
    .await?;
    Ok((StatusCode::CREATED, Json(json!({ "id": id }))))
}

/// Quita caracteres de control y el nombre de usuario de las rutas, como hace el cliente.
fn sanear(texto: &str) -> String {
    let plano: String = texto.chars().map(|c| if c.is_control() { ' ' } else { c }).collect();
    let mut salida = String::with_capacity(plano.len());
    let mut resto = plano.as_str();
    while let Some(pos) = resto.find("\\Users\\") {
        let (antes, desde) = resto.split_at(pos + "\\Users\\".len());
        salida.push_str(antes);
        let fin = desde.find(['\\', ' ']).unwrap_or(desde.len());
        salida.push_str("<usuario>");
        resto = &desde[fin..];
    }
    salida.push_str(resto);
    salida.trim().to_string()
}

/// Textos opcionales: sin espacios sobrantes, acotados y vacíos como `NULL`.
fn corto(valor: Option<&str>, max: usize) -> Option<String> {
    let v: String = valor?.trim().chars().take(max).collect();
    (!v.is_empty()).then_some(v)
}

pub fn routes() -> Router<AppState> {
    // Tope 8 KiB del contrato (plugin-base/src/depurar/errores.rs).
    Router::new()
        .route("/reports", post(recibir))
        .layer(DefaultBodyLimit::max(8 * 1024))
}

#[cfg(test)]
mod pruebas {
    use super::*;

    #[test]
    fn sanea_usuario_y_control() {
        let entrada = format!("fallo en C:\\Users\\{nombre}\\x.js\nlinea 2", nombre = "Ana"); // privacidad:ignorar - ruta ficticia de ejemplo para probar el saneado
        let esperado = format!("fallo en C:\\Users\\{}\\x.js linea 2", "<usuario>"); // privacidad:ignorar - ruta ficticia de ejemplo para probar el saneado
        assert_eq!(sanear(&entrada), esperado);
        assert_eq!(sanear("  hola  "), "hola");
    }

    #[test]
    fn corta_y_descarta_vacios() {
        assert_eq!(corto(Some("  replica  "), 40), Some("replica".into()));
        assert_eq!(corto(Some("   "), 40), None);
        assert_eq!(corto(Some(&"x".repeat(60)), 20).map(|s| s.len()), Some(20));
    }
}
