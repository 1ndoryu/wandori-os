// VIS-2026-12-28: endpoints del modo visibilidad (publico y admin).

use axum::extract::State;
use axum::routing::get;
use axum::{Json, Router};

use crate::errors::AppError;
use crate::middleware::AdminUser;
use crate::services::visibility_svc::{
    self, CambioVisibilidadRequest, CambioVisibilidadResponse, CatalogoVisibilidad,
    OcultasPublicas,
};
use crate::AppState;

/// GET /api/visibility - solo las claves ocultas de apps/aside/paginas y plugins.
#[utoipa::path(
    get,
    path = "/api/visibility",
    responses(
        (status = 200, description = "Claves ocultas para el frontend publico", body = OcultasPublicas)
    )
)]
pub async fn ocultas_publicas(
    State(state): State<AppState>,
) -> Result<Json<OcultasPublicas>, AppError> {
    let ocultas = visibility_svc::ocultas(&state.pool).await?;
    Ok(Json(ocultas))
}

/// GET /api/admin/visibility - catalogo agregado para el modo visibilidad.
#[utoipa::path(
    get,
    path = "/api/admin/visibility",
    responses(
        (status = 200, description = "Catalogo de visibilidad", body = CatalogoVisibilidad),
        (status = 401, description = "No autorizado", body = crate::errors::ErrorResponse)
    ),
    security(("session_cookie" = []))
)]
pub async fn catalogo_admin(
    State(state): State<AppState>,
    _auth: AdminUser,
) -> Result<Json<CatalogoVisibilidad>, AppError> {
    let catalogo = visibility_svc::catalogo_admin(&state.pool).await?;
    Ok(Json(catalogo))
}

/// PATCH /api/admin/visibility - alterna una clave estatica (app/aside/page).
#[utoipa::path(
    patch,
    path = "/api/admin/visibility",
    request_body = CambioVisibilidadRequest,
    responses(
        (status = 200, description = "Clave actualizada", body = CambioVisibilidadResponse),
        (status = 400, description = "Clave desconocida o fija", body = crate::errors::ErrorResponse),
        (status = 401, description = "No autorizado", body = crate::errors::ErrorResponse)
    ),
    security(("session_cookie" = []))
)]
pub async fn cambiar_visibilidad(
    State(state): State<AppState>,
    _auth: AdminUser,
    Json(cuerpo): Json<CambioVisibilidadRequest>,
) -> Result<Json<CambioVisibilidadResponse>, AppError> {
    let Some(clave) = visibility_svc::clave_registrada(&cuerpo.scope, &cuerpo.key) else {
        return Err(AppError::BadRequest(
            "Clave de visibilidad desconocida para ese ambito".into(),
        ));
    };
    if !clave.toggleable {
        return Err(AppError::BadRequest(
            "Esta aplicacion solo esta disponible para administracion".into(),
        ));
    }
    visibility_svc::fijar(&state.pool, &cuerpo.scope, &cuerpo.key, cuerpo.is_public).await?;
    Ok(Json(CambioVisibilidadResponse {
        scope: cuerpo.scope,
        key: cuerpo.key,
        is_public: cuerpo.is_public,
        estado: if cuerpo.is_public { "publico" } else { "privado" }.to_string(),
    }))
}

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/visibility", get(ocultas_publicas))
        .route(
            "/admin/visibility",
            get(catalogo_admin).patch(cambiar_visibilidad),
        )
}
