use axum::body::Body;
use axum::extract::{Multipart, Path, Query, State};
use axum::http::{header, HeaderMap, HeaderValue, StatusCode};
use axum::response::Response;
use axum::routing::{delete, get, patch, post};
use axum::{Json, Router};
use utoipa::IntoParams;
use uuid::Uuid;

use crate::errors::AppError;
use crate::middleware::AdminUser;
use crate::models::media::{
    CreateMediaRequest, Media, MediaAdminResponse, MediaPublicResponse, MediaQueryParams,
    MediaUploadResponse, SetMediaVisibilityRequest,
};
use crate::rate_limit::{check_api_rate_limit, CUOTA_ESCRITURA};
use crate::repositories::media_repo::MediaRepository;
use crate::services::commerce::resolve_private_download_path;
use crate::services::media_svc::{classify_media_type, MediaService};
use crate::AppState;

/* Tamano maximo de archivo: 10MB */
const MAX_FILE_SIZE: usize = 10 * 1024 * 1024;

fn public_preview_path(id: Uuid) -> String {
    format!("/api/media/{id}/preview")
}

fn admin_preview_path(id: Uuid) -> String {
    format!("/api/admin/media/{id}/preview")
}

fn media_content_type(media: &Media) -> &'static str {
    let extension = media
        .file_path
        .rsplit('.')
        .next()
        .unwrap_or("")
        .to_ascii_lowercase();
    match extension.as_str() {
        "jpg" | "jpeg" => "image/jpeg",
        "png" => "image/png",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "svg" => "image/svg+xml",
        "avif" => "image/avif",
        "mp3" => "audio/mpeg",
        "wav" => "audio/wav",
        "ogg" => "audio/ogg",
        "flac" => "audio/flac",
        "m4a" => "audio/mp4",
        "aac" => "audio/aac",
        "mp4" => "video/mp4",
        "webm" => "video/webm",
        "mov" => "video/quicktime",
        "mkv" => "video/x-matroska",
        _ => match media.file_type.as_str() {
            "image" => "image/*",
            "audio" => "audio/*",
            "video" => "video/*",
            _ => "application/octet-stream",
        },
    }
}

/// Parsea un Range simple "bytes=inicio-fin" (sin multi-rango ni sufijo).
#[must_use]
pub fn rango_desde_header(headers: &HeaderMap) -> Option<(u64, u64)> {
    let valor = headers.get(header::RANGE)?.to_str().ok()?;
    let rango = valor.strip_prefix("bytes=")?;
    let (inicio, fin) = rango.split_once('-')?;
    let inicio: u64 = inicio.trim().parse().ok()?;
    let fin: u64 = fin.trim().parse().ok()?;
    (fin >= inicio).then_some((inicio, fin))
}

/// Sirve un archivo en streaming (sin cargarlo entero en memoria), con Range.
/// Devuelve (cuerpo, estado, Content-Range si aplica).
pub async fn cuerpo_archivo(
    path: &std::path::Path,
    rango: Option<(u64, u64)>,
) -> Result<(Body, StatusCode, Option<String>), AppError> {
    use tokio::io::{AsyncReadExt, AsyncSeekExt, SeekFrom};
    let mut file = tokio::fs::File::open(path)
        .await
        .map_err(|error| AppError::Internal(format!("Error leyendo archivo: {error}")))?;
    let total = file
        .metadata()
        .await
        .map(|m| m.len())
        .map_err(|error| AppError::Internal(format!("Error leyendo archivo: {error}")))?;
    let (inicio, fin) = match rango {
        Some((i, f)) if total > 0 && i < total => (i, f.min(total - 1)),
        Some(_) => {
            return Ok((
                Body::empty(),
                StatusCode::RANGE_NOT_SATISFIABLE,
                Some(format!("bytes */{total}")),
            ));
        }
        None => (0, total.saturating_sub(1)),
    };
    if inicio > 0 {
        file.seek(SeekFrom::Start(inicio))
            .await
            .map_err(|error| AppError::Internal(format!("Error leyendo archivo: {error}")))?;
    }
    let limite = if total == 0 { 0 } else { fin + 1 - inicio };
    let reader = file.take(limite);
    let stream = tokio_util::io::ReaderStream::new(reader);
    let content_range = rango.map(|_| format!("bytes {inicio}-{fin}/{total}"));
    let estado = if rango.is_some() {
        StatusCode::PARTIAL_CONTENT
    } else {
        StatusCode::OK
    };
    Ok((Body::from_stream(stream), estado, content_range))
}

async fn serve_media(
    state: &AppState,
    media: Media,
    is_public: bool,
    rango: Option<(u64, u64)>,
) -> Result<Response, AppError> {
    let path = resolve_private_download_path(&state.upload_dir, &media.file_path)?;
    let (body, estado, content_range) = cuerpo_archivo(&path, rango).await?;
    let tipo = media_content_type(&media);
    let content_type = HeaderValue::from_static(tipo);
    let cache_control = if is_public {
        "public, max-age=3600"
    } else {
        "private, no-store"
    };
    let mut builder = Response::builder()
        .status(estado)
        .header(header::CONTENT_TYPE, content_type)
        .header(header::X_CONTENT_TYPE_OPTIONS, "nosniff")
        .header(header::CACHE_CONTROL, cache_control)
        .header(header::ACCEPT_RANGES, "bytes");
    if let Some(cr) = &content_range {
        builder = builder.header(header::CONTENT_RANGE, cr);
    }
    /* SVG servido inline sin poder ejecutar script. */
    if tipo == "image/svg+xml" {
        builder = builder.header(
            header::CONTENT_SECURITY_POLICY,
            "default-src 'none'; style-src 'unsafe-inline'; sandbox",
        );
    }
    builder
        .body(body)
        .map_err(|error| AppError::Internal(format!("Error preparando media: {error}")))
}

/// Parametros del listado admin de media.
#[derive(Debug, serde::Deserialize, IntoParams)]
pub struct AdminMediaQueryParams {
    pub file_type: Option<String>,
    pub article_id: Option<Uuid>,
    pub asset_state: Option<String>,
    pub limit: Option<i64>,
    pub offset: Option<i64>,
}

/// Subir archivo (admin) — el backend decide el tipo por extensión.
/* [018A-25] La forma de upload sigue siendo multipart manual; el contrato
 * documenta respuesta/filtros sin permitir que el cliente decida el tipo. */
#[utoipa::path(
    post,
    path = "/api/admin/media",
    responses(
        (status = 201, description = "Media subida", body = MediaUploadResponse),
        (status = 401, description = "No autorizado", body = ErrorResponse),
        (status = 422, description = "Archivo inválido", body = ErrorResponse)
    ),
    security(("session_cookie" = []))
)]
pub async fn upload_media(
    State(state): State<AppState>,
    auth: AdminUser,
    mut multipart: Multipart,
) -> Result<(StatusCode, Json<MediaUploadResponse>), AppError> {
    check_api_rate_limit(
        &state.api_rate_limit,
        "media",
        &auth.user_id.to_string(),
        &CUOTA_ESCRITURA,
    )?;
    let mut file_path = String::new();
    let mut file_type = String::new();
    let mut file_size: i64 = 0;
    let mut alt_text = String::new();
    let mut article_id: Option<Uuid> = None;

    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|e| AppError::BadRequest(format!("Error leyendo multipart: {e}")))?
    {
        let name = field.name().unwrap_or("").to_string();
        if name == "alt_text" {
            alt_text = field.text().await.unwrap_or_default();
            continue;
        }
        if name == "article_id" {
            let text = field.text().await.unwrap_or_default();
            if let Ok(id) = Uuid::parse_str(&text) {
                article_id = Some(id);
            }
            continue;
        }
        if name != "file" {
            continue;
        }

        let file_name = field.file_name().unwrap_or("upload").to_string();
        let data = field
            .bytes()
            .await
            .map_err(|e| AppError::BadRequest(format!("Error leyendo archivo: {e}")))?;
        if data.len() > MAX_FILE_SIZE {
            return Err(AppError::BadRequest(
                "Archivo excede el limite de 10MB".into(),
            ));
        }
        file_size = i64::try_from(data.len())
            .map_err(|_| AppError::BadRequest("Archivo demasiado grande".into()))?;

        /* [297A-14 F4] El tipo lo decide el backend por extensión;
         * extensiones no soportadas se rechazan en el boundary. */
        let ext = file_name.rsplit('.').next().unwrap_or("");
        let Some(classifier) = classify_media_type(ext) else {
            return Err(AppError::BadRequest(format!(
                "Tipo de archivo no soportado: .{ext}"
            )));
        };
        file_type = classifier.to_string();

        /* Sanitizar nombre — prevenir path traversal */
        let sanitized: String = file_name
            .chars()
            .filter(|c| c.is_alphanumeric() || *c == '-' || *c == '_' || *c == '.')
            .collect::<String>()
            .trim_start_matches('.')
            .to_string();
        let safe_name = if sanitized.is_empty() {
            "upload".to_string()
        } else {
            sanitized
        };
        let safe_name = format!("{}-{}", chrono::Utc::now().timestamp(), safe_name);

        /* Guardar archivo usando upload_dir del state */
        tokio::fs::create_dir_all(&state.upload_dir)
            .await
            .map_err(|e| AppError::Internal(format!("Error creando directorio: {e}")))?;
        let dest = format!("{}/{safe_name}", state.upload_dir);
        tokio::fs::write(&dest, &data)
            .await
            .map_err(|e| AppError::Internal(format!("Error guardando archivo: {e}")))?;
        file_path = format!("/uploads/{safe_name}");
    }

    if file_path.is_empty() {
        return Err(AppError::BadRequest("No se proporciono archivo".into()));
    }

    let media = MediaService::create(
        &state.pool,
        CreateMediaRequest {
            article_id,
            file_path,
            file_type,
            file_size,
            alt_text,
        },
    )
    .await?;

    let id = media.id;
    let response = media.into_upload_response(public_preview_path(id), admin_preview_path(id));
    Ok((StatusCode::CREATED, Json(response)))
}

/// Listar archivos media (publico): solo envelope active + public + clean.
#[utoipa::path(
    get,
    path = "/api/media",
    params(MediaQueryParams),
    responses((status = 200, description = "Media pública", body = [MediaPublicResponse]))
)]
pub async fn list_media(
    State(state): State<AppState>,
    Query(params): Query<MediaQueryParams>,
) -> Result<Json<Vec<MediaPublicResponse>>, AppError> {
    let limit = params.limit.unwrap_or(100).clamp(1, 500);
    let offset = params.offset.unwrap_or(0).max(0);
    let media = MediaService::list_public(
        &state.pool,
        params.file_type.as_deref(),
        params.article_id,
        limit,
        offset,
    )
    .await?;
    Ok(Json(
        media
            .into_iter()
            .map(|item| {
                let id = item.id;
                item.into_public_response(public_preview_path(id))
            })
            .collect(),
    ))
}

/// Listar archivos media (admin): envelope activo, todos los estados de asset.
#[utoipa::path(
    get,
    path = "/api/admin/media",
    params(AdminMediaQueryParams),
    responses(
        (status = 200, description = "Media administrable", body = [MediaAdminResponse]),
        (status = 401, description = "No autorizado", body = ErrorResponse)
    ),
    security(("session_cookie" = []))
)]
pub async fn list_admin_media(
    State(state): State<AppState>,
    _auth: AdminUser,
    Query(params): Query<AdminMediaQueryParams>,
) -> Result<Json<Vec<MediaAdminResponse>>, AppError> {
    let limit = params.limit.unwrap_or(100).clamp(1, 500);
    let offset = params.offset.unwrap_or(0).max(0);
    let media = MediaService::list_admin(
        &state.pool,
        params.file_type.as_deref(),
        params.article_id,
        params.asset_state.as_deref(),
        limit,
        offset,
    )
    .await?;
    Ok(Json(
        media
            .into_iter()
            .map(|item| {
                let id = item.id;
                item.into_admin_response(public_preview_path(id), admin_preview_path(id))
            })
            .collect(),
    ))
}

/// Listar media en la papelera (admin): envelope trashed.
#[utoipa::path(
    get,
    path = "/api/admin/media/trashed",
    responses(
        (status = 200, description = "Media en papelera", body = [MediaAdminResponse]),
        (status = 401, description = "No autorizado", body = ErrorResponse)
    ),
    security(("session_cookie" = []))
)]
pub async fn list_trashed_media(
    State(state): State<AppState>,
    _auth: AdminUser,
) -> Result<Json<Vec<MediaAdminResponse>>, AppError> {
    let media = MediaService::list_trashed(&state.pool).await?;
    Ok(Json(
        media
            .into_iter()
            .map(|item| {
                let id = item.id;
                item.into_admin_response(public_preview_path(id), admin_preview_path(id))
            })
            .collect(),
    ))
}

/// Servir un asset público únicamente si su envelope está publicado y limpio.
#[utoipa::path(
    get,
    path = "/api/media/{id}/preview",
    params(("id" = Uuid, Path, description = "ID de media")),
    responses(
        (status = 200, description = "Asset multimedia público"),
        (status = 404, description = "Media no disponible", body = ErrorResponse)
    )
)]
pub async fn preview_media(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Response, AppError> {
    let media = MediaRepository::find_public_by_id(&state.pool, id)
        .await?
        .ok_or_else(|| AppError::NotFound("Media no disponible".into()))?;
    serve_media(&state, media, true, rango_desde_header(&headers)).await
}

/// Servir un asset activo para la biblioteca administrativa.
#[utoipa::path(
    get,
    path = "/api/admin/media/{id}/preview",
    params(("id" = Uuid, Path, description = "ID de media")),
    responses(
        (status = 200, description = "Asset multimedia administrable"),
        (status = 401, description = "No autorizado", body = ErrorResponse),
        (status = 404, description = "Media no disponible", body = ErrorResponse)
    ),
    security(("session_cookie" = []))
)]
pub async fn preview_admin_media(
    State(state): State<AppState>,
    _auth: AdminUser,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Response, AppError> {
    let media = MediaRepository::find_admin_by_id(&state.pool, id)
        .await?
        .ok_or_else(|| AppError::NotFound("Media no disponible".into()))?;
    serve_media(&state, media, false, rango_desde_header(&headers)).await
}

/// Eliminar media (admin) — soft delete del envelope.
#[utoipa::path(
    delete,
    path = "/api/admin/media/{id}",
    params(("id" = Uuid, Path, description = "ID de media")),
    responses(
        (status = 204, description = "Media enviada a papelera"),
        (status = 401, description = "No autorizado", body = ErrorResponse),
        (status = 404, description = "No encontrado", body = ErrorResponse)
    ),
    security(("session_cookie" = []))
)]
pub async fn delete_media(
    State(state): State<AppState>,
    _auth: AdminUser,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, AppError> {
    MediaService::delete(&state.pool, id).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Cambiar la visibilidad de un media sin borrarlo (admin).
#[utoipa::path(
    patch,
    path = "/api/admin/media/{id}/visibility",
    params(("id" = Uuid, Path, description = "ID de media")),
    request_body = SetMediaVisibilityRequest,
    responses(
        (status = 200, description = "Media actualizado", body = MediaAdminResponse),
        (status = 401, description = "No autorizado", body = ErrorResponse),
        (status = 404, description = "No encontrado", body = ErrorResponse)
    ),
    security(("session_cookie" = []))
)]
pub async fn set_media_visibility(
    State(state): State<AppState>,
    _auth: AdminUser,
    Path(id): Path<Uuid>,
    Json(cuerpo): Json<SetMediaVisibilityRequest>,
) -> Result<Json<MediaAdminResponse>, AppError> {
    let media = MediaService::set_visibility(&state.pool, id, cuerpo.public).await?;
    Ok(Json(media.into_admin_response(public_preview_path(id), admin_preview_path(id))))
}

/// Restaurar media desde la papelera (admin).
#[utoipa::path(
    post,
    path = "/api/admin/media/{id}/restore",
    params(("id" = Uuid, Path, description = "ID de media")),
    responses(
        (status = 204, description = "Media restaurada"),
        (status = 401, description = "No autorizado", body = ErrorResponse),
        (status = 404, description = "No encontrado", body = ErrorResponse)
    ),
    security(("session_cookie" = []))
)]
pub async fn restore_media(
    State(state): State<AppState>,
    auth: AdminUser,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, AppError> {
    check_api_rate_limit(
        &state.api_rate_limit,
        "media",
        &auth.user_id.to_string(),
        &CUOTA_ESCRITURA,
    )?;
    MediaService::restore(&state.pool, id).await?;
    Ok(StatusCode::NO_CONTENT)
}

pub fn routes() -> Router<AppState> {
    /* Subida de media: único POST amplio (12 MB); el resto queda en 256 KB. */
    let subida = Router::new()
        .route("/admin/media", post(upload_media))
        .layer(axum::extract::DefaultBodyLimit::max(12 * 1024 * 1024));
    Router::new()
        .merge(subida)
        /* Público: solo assets clean + public + active */
        .route("/media", get(list_media))
        .route("/media/:id/preview", get(preview_media))
        /* Admin - contrato canónico /admin/media; el POST sube hasta 12 MB */
        .route("/admin/media", get(list_admin_media))
        .route("/admin/media/trashed", get(list_trashed_media))
        .route("/admin/media/:id", delete(delete_media))
        .route("/admin/media/:id/restore", post(restore_media))
        .route("/admin/media/:id/preview", get(preview_admin_media))
        .route("/admin/media/:id/visibility", patch(set_media_visibility))
}

#[cfg(test)]
#[path = "media_handler/tests.rs"]
mod tests;
