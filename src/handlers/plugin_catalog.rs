// Catálogo de plugins, versiones, changelogs, descargas y la subida de releases.
// Todo lo público es de solo lectura: la única escritura es `/api/admin/releases`,
// autenticada con `X-Admin-Token`.

use base64::Engine;

use crate::middleware::{AdminUser, AuthUser};
use crate::repositories::licensing_repo as repo;
use crate::repositories::UserRepository;
use crate::services::almacen::{Destino, Entrega};
use crate::services::licensing::{
    cod, constante_igual, evaluar_licencia, Estado, ErrorLicencia as Api, Resultado,
};
use crate::AppState;
use axum::body::Bytes;
use axum::extract::{DefaultBodyLimit, Path, Query, State};
use axum::http::{header, HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, patch};
use axum::{Json, Router};
use serde::Deserialize;
use serde_json::{json, Value};
use utoipa::ToSchema;
use uuid::Uuid;

/// `GET /api/plugins` — el catálogo con la última versión estable de cada uno.
/// Cuerpo de PATCH /api/admin/plugins/:slug/status.
#[derive(Deserialize, ToSchema)]
pub struct EstadoPluginRequest {
    /// available | coming_soon | hidden
    pub status: String,
}

/// GET /api/admin/plugins - catalogo completo para administracion (incluye hidden).
#[utoipa::path(
    get,
    path = "/api/admin/plugins",
    responses(
        (status = 200, description = "Catalogo admin de plugins"),
        (status = 401, description = "No autorizado", body = crate::errors::ErrorResponse)
    ),
    security(("session_cookie" = []))
)]
pub async fn admin_plugins(
    State(e): State<AppState>,
    _auth: AdminUser,
) -> Resultado<Json<Value>> {
    let lista = repo::listar_plugins_admin(&e.pool).await?;
    Ok(Json(json!({ "plugins": lista })))
}

/// PATCH /api/admin/plugins/:slug/status - oculta o publica un plugin.
#[utoipa::path(
    patch,
    path = "/api/admin/plugins/{slug}/status",
    params(("slug" = String, Path, description = "Slug del plugin")),
    request_body = EstadoPluginRequest,
    responses(
        (status = 200, description = "Estado actualizado"),
        (status = 400, description = "Estado invalido", body = crate::errors::ErrorResponse),
        (status = 401, description = "No autorizado", body = crate::errors::ErrorResponse),
        (status = 404, description = "Plugin desconocido", body = crate::errors::ErrorResponse)
    ),
    security(("session_cookie" = []))
)]
pub async fn admin_plugin_status(
    State(e): State<AppState>,
    _auth: AdminUser,
    Path(slug): Path<String>,
    Json(cuerpo): Json<EstadoPluginRequest>,
) -> Resultado<Json<Value>> {
    if !matches!(cuerpo.status.as_str(), "available" | "coming_soon" | "hidden") {
        return Err(Api::mala_peticion("status debe ser available, coming_soon o hidden"));
    }
    if !repo::actualizar_estado_plugin(&e.pool, &slug, &cuerpo.status).await? {
        return Err(Api::no_encontrado("plugin desconocido"));
    }
    Ok(Json(json!({ "slug": slug, "status": cuerpo.status })))
}

pub async fn plugins(State(e): State<AppState>) -> Resultado<Json<Value>> {
    let lista = repo::listar_plugins(&e.pool).await?;
    Ok(Json(json!({ "plugins": lista })))
}

#[derive(Deserialize)]
pub struct Ultima {
    plugin: String,
    os: Option<String>,
    version: Option<String>,
}

/// `GET /api/releases/latest` — lo consulta el updater del plugin. Público a
/// propósito: el plugin sin licencia también debe poder avisar de una versión.
pub async fn ultima(State(e): State<AppState>, Query(q): Query<Ultima>) -> Resultado<Json<Value>> {
    let fila = repo::ultima_version(&e.pool, &q.plugin, q.os.as_deref().unwrap_or("win-x64"))
        .await?
        .ok_or_else(|| Api::no_encontrado("no hay versiones publicadas para ese plugin"))?;

    let repo::FilaUltima { version, changelog_en, changelog_es, channel: _canal, min_supported,
                           id: artefacto, filename, size_bytes: tamano, sha256 } = fila;
    let actual = q.version.as_deref().unwrap_or_default();
    // `force_update` cuando la instalada es anterior a la mínima soportada; sin
    // `min_supported` nunca se fuerza.
    let force = match (min_supported.as_deref(), actual.is_empty()) {
        (Some(min), false) => comparar_semver(actual, min) == std::cmp::Ordering::Less,
        _ => false,
    };
    let disponible = actual.is_empty() || comparar_semver(actual, &version) == std::cmp::Ordering::Less;

    Ok(Json(json!({
        "latest_version": version,
        "update_available": disponible,
        "force_update": force,
        "changelog_en": changelog_en,
        "changelog_es": changelog_es,
        "artifact": { "id": artefacto, "filename": filename, "size_bytes": tamano, "sha256": sha256 },
        // A la página de descargas y no a la cuenta: allí está el instalador de la versión nueva.
        "download_page_url": format!("{}/downloads?plugin={}", e.site_url.trim_end_matches('/'), q.plugin),
        // [UNIF] Descarga directa del instalador (sin colisionar con
        // /api/downloads/:token de compras): la consume la app Cuenta/Tienda.
        "download_url": format!("{}/api/plugins/downloads/{}", e.site_url.trim_end_matches('/'), artefacto),
    })))
}

/// Comparación `SemVer` por números; los pre-release cuentan como anteriores.
fn comparar_semver(a: &str, b: &str) -> std::cmp::Ordering {
    fn partes(v: &str) -> (Vec<u64>, bool) {
        let (nucleo, pre) = v.split_once('-').unwrap_or((v, ""));
        let numeros = nucleo.split('.').map(|n| n.parse().unwrap_or(0)).collect();
        (numeros, pre.is_empty())
    }
    let ((na, estable_a), (nb, estable_b)) = (partes(a), partes(b));
    na.cmp(&nb).then(estable_a.cmp(&estable_b))
}

/// `GET /api/plugins/:slug/changelog` — historial completo, más nuevo primero.
pub async fn changelog(State(e): State<AppState>, Path(slug): Path<String>) -> Resultado<Json<Value>> {
    let existe = sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM plugins WHERE slug = $1 AND status <> 'hidden'")
        .bind(&slug)
        .fetch_one(&e.pool)
        .await?;
    if existe == 0 {
        return Err(Api::no_encontrado("plugin desconocido"));
    }
    let versiones = repo::versiones_plugin(&e.pool, &slug).await?;
    let versiones: Vec<Value> = versiones
        .into_iter()
        .map(|repo::Versiones { version, channel: canal, changelog_en: en, changelog_es: es, published_at: fecha }| {
            json!({ "version": version, "channel": canal, "changelog_en": en, "changelog_es": es, "published_at": fecha })
        })
        .collect();
    Ok(Json(json!({ "slug": slug, "releases": versiones })))
}

/// `GET /api/plugins/downloads/:artifact_id` — exige sesión con correo confirmado; con
/// almacenamiento local sirve el archivo, con R2 redirige a una URL prefirmada
/// de cinco minutos para que el instalador no pase por la 66.
pub async fn descargar(
    State(e): State<AppState>,
    usuario: AuthUser,
    Path(artefacto): Path<Uuid>,
) -> Resultado<Response> {
    if !UserRepository::is_email_verified(&e.pool, usuario.user_id).await? {
        return Err(Api::prohibido(cod::EMAIL_NOT_VERIFIED, "confirma tu correo para descargar"));
    }
    /* Con la prueba apagada solo descarga quien tenga suscripción activa o una prueba ya concedida aún vigente. */
    if !e.licensing.trial_activa
        && matches!(evaluar_licencia(&e.pool, usuario.user_id).await?.estado, Estado::SinLicencia)
    {
        return Err(Api::prohibido(cod::SUBSCRIPTION_REQUIRED, "suscríbete para descargar"));
    }

    let fichero = repo::fichero_artefacto(&e.pool, artefacto)
        .await?
        .ok_or_else(|| Api::no_encontrado("artefacto desconocido"))?;
    let (clave, archivo) = (fichero.storage_key, fichero.filename);

    let destino = Destino::desde(&e.licensing);
    let datos = match destino.entrega(&clave).await? {
        // Con R2 el archivo no pasa por el servidor: el navegador va directo al
        // bucket. `303 See Other` conserva el método GET y el destino temporal.
        Entrega::Redirigir(url) => {
            return Ok((StatusCode::SEE_OTHER, [(header::LOCATION, url)]).into_response())
        }
        Entrega::Bytes(datos) => datos,
    };

    // Nombre en ASCII sin comillas: la cabecera no admite el nombre original si
    // trae acentos o comillas, y ahí es donde se cuela una inyección.
    let seguro: String = archivo
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_') { c } else { '_' })
        .collect();
    Ok((
        [
            (header::CONTENT_TYPE, "application/octet-stream".to_string()),
            (header::CONTENT_DISPOSITION, format!("attachment; filename=\"{seguro}\"")),
        ],
        datos,
    )
        .into_response())
}

/// Cuerpo de `/api/admin/releases`: JSON con el binario en base64. Evita montar
/// un parser multipart para un único cliente, `release-plugin.mjs`.
#[derive(Deserialize)]
pub struct NuevaRelease {
    plugin: String,
    version: String,
    channel: Option<String>,
    changelog_en: String,
    changelog_es: String,
    min_supported: Option<String>,
    os_arch: Option<String>,
    format: String,
    filename: String,
    #[serde(default)]
    force: bool,
    artifact_base64: String,
}

pub async fn subir_release(
    State(e): State<AppState>,
    cabeceras: HeaderMap,
    cuerpo: Bytes,
) -> Resultado<Response> {
    let token = cabeceras
        .get("x-admin-token")
        .and_then(|v| v.to_str().ok())
        .ok_or_else(|| Api::no_autorizado("NO_ADMIN_TOKEN", "falta X-Admin-Token"))?;
    let Some(admin_token) = e.licensing.admin_release_token.as_deref() else {
        return Err(Api::nueva(
            StatusCode::SERVICE_UNAVAILABLE,
            cod::LICENCIA_NO_CONFIGURADA,
            "subida de releases no configurada en este servidor",
        ));
    };
    // Comparación en tiempo constante: el token se adivina byte a byte si no.
    if !constante_igual(token, admin_token) {
        return Err(Api::no_autorizado("NO_ADMIN_TOKEN", "token de administración no válido"));
    }

    let peticion: NuevaRelease =
        serde_json::from_slice(&cuerpo).map_err(|_| Api::mala_peticion("cuerpo JSON no válido"))?;
    let canal = match peticion.channel.as_deref() {
        Some("beta") => "beta",
        _ => "stable",
    };
    let formato_ok = matches!(peticion.format.as_str(), "installer_exe" | "suite_exe" | "vst3_zip");
    if !formato_ok {
        return Err(Api::mala_peticion("format debe ser installer_exe, suite_exe o vst3_zip"));
    }
    let existe = sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM plugins WHERE slug = $1")
        .bind(&peticion.plugin)
        .fetch_one(&e.pool)
        .await?;
    if existe == 0 {
        return Err(Api::mala_peticion("plugin desconocido"));
    }

    let datos = base64::engine::general_purpose::STANDARD
        .decode(peticion.artifact_base64.trim())
        .map_err(|_| Api::mala_peticion("artifact_base64 no es base64"))?;
    if datos.is_empty() {
        return Err(Api::mala_peticion("el artefacto está vacío"));
    }

    // La clave incluye versión y archivo: dos subidas nunca se pisan y la URL de
    // descarga no adivina la siguiente versión a partir de la anterior.
    let clave = format!("{}-{}-{}", peticion.plugin, peticion.version, peticion.filename);
    let guardado = Destino::desde(&e.licensing).guardar(&clave, &datos).await?;

    let mut tx = e.pool.begin().await?;
    let release = sqlx::query_scalar::<_, Uuid>(
        "INSERT INTO releases (plugin_slug, version, channel, changelog_en, changelog_es, min_supported)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (plugin_slug, version, channel) DO UPDATE
           SET changelog_en = EXCLUDED.changelog_en,
               changelog_es = EXCLUDED.changelog_es,
               min_supported = EXCLUDED.min_supported
         RETURNING id",
    )
    .bind(&peticion.plugin)
    .bind(&peticion.version)
    .bind(canal)
    .bind(&peticion.changelog_en)
    .bind(&peticion.changelog_es)
    .bind(&peticion.min_supported)
    .fetch_one(&mut *tx)
    .await?;

    let artefacto = sqlx::query_scalar::<_, Uuid>(
        "INSERT INTO release_artifacts
           (release_id, os_arch, format, filename, storage_key, size_bytes, sha256)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (release_id, os_arch, format) DO UPDATE
           SET filename = EXCLUDED.filename, storage_key = EXCLUDED.storage_key,
               size_bytes = EXCLUDED.size_bytes, sha256 = EXCLUDED.sha256
         RETURNING id",
    )
    .bind(release)
    .bind(peticion.os_arch.as_deref().unwrap_or("win-x64"))
    .bind(&peticion.format)
    .bind(&peticion.filename)
    .bind(&guardado.clave)
    .bind(guardado.tamano)
    .bind(&guardado.sha256)
    .fetch_one(&mut *tx)
    .await?;
    tx.commit().await?;

    tracing::info!(plugin = %peticion.plugin, version = %peticion.version, sha256 = %guardado.sha256, "release publicada");
    Ok((
        StatusCode::CREATED,
        Json(json!({
            "release_id": release,
            "artifact_id": artefacto,
            "sha256": guardado.sha256,
            "size_bytes": guardado.tamano,
            "force": peticion.force,
        })),
    )
        .into_response())
}

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/plugins", get(plugins))
        .route("/admin/plugins", get(admin_plugins))
        .route("/admin/plugins/:slug/status", patch(admin_plugin_status))
        .route("/releases/latest", get(ultima))
        .route("/plugins/:slug/changelog", get(changelog))
        // [UNIF punto 2] Sin colision con /api/downloads/:token (compras):
        // los instaladores VST cuelgan de /api/plugins/downloads/:artifact_id.
        .route("/plugins/downloads/:artifact_id", get(descargar))
        .route(
            "/admin/releases",
            // Un instalador de 30 MB en base64 pasa de los 2 MB por defecto.
            axum::routing::post(subir_release).layer(DefaultBodyLimit::max(80 * 1024 * 1024)),
        )
}

#[cfg(test)]
mod tests {
    use super::comparar_semver;
    use std::cmp::Ordering;

    #[test]
    fn semver_ordena_por_numeros_y_pre_release() {
        assert_eq!(comparar_semver("1.0.0", "1.0.0"), Ordering::Equal);
        assert_eq!(comparar_semver("1.0.1", "1.0.0"), Ordering::Greater);
        assert_eq!(comparar_semver("1.10.0", "1.9.0"), Ordering::Greater);
        // Un pre-release es anterior a su versión final.
        assert_eq!(comparar_semver("1.0.0-beta", "1.0.0"), Ordering::Less);
    }
}
