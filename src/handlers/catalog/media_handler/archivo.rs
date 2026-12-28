//! Lectura y servido de archivos de media: rangos HTTP, tipo MIME y respuesta con cache.

use axum::body::Body;
use axum::http::{header, HeaderMap, HeaderValue, StatusCode};
use axum::response::Response;
use uuid::Uuid;

use crate::errors::AppError;
use crate::models::media::Media;
use crate::services::commerce::resolve_private_download_path;
use crate::AppState;
pub(super) fn public_preview_path(id: Uuid) -> String {
    format!("/api/media/{id}/preview")
}

pub(super) fn admin_preview_path(id: Uuid) -> String {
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

pub(super) async fn serve_media(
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
