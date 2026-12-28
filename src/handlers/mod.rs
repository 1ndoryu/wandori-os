#![allow(clippy::needless_for_each)] // Generado por utoipa OpenApi derive

#[path = "catalog/articles.rs"]
pub mod articles;
pub mod auth;
#[path = "auth/auth_totp.rs"]
pub mod auth_totp;
#[path = "commerce/billing.rs"]
pub mod billing;
#[path = "catalog/plugin_catalog.rs"]
pub mod plugin_catalog;
pub mod llm_relay;
#[path = "catalog/plugins.rs"]
pub mod plugins;
pub mod reports;
pub mod dev_mail;
#[path = "catalog/download_handler.rs"]
pub mod download_handler;
mod health;
#[path = "catalog/media_handler.rs"]
pub mod media_handler;
#[path = "catalog/notes.rs"]
mod notes;
pub mod notifications;
#[path = "catalog/orders_handler.rs"]
pub mod orders_handler;
pub mod preferences_handler;
#[path = "catalog/products_handler.rs"]
pub mod products_handler;
#[path = "catalog/projects_handler.rs"]
pub mod projects_handler;
pub mod seo;
pub mod settings_handler;
mod spa;
#[path = "commerce/stripe_webhook.rs"]
pub mod stripe_webhook;
#[path = "catalog/visibility_handler.rs"]
pub mod visibility_handler;
#[path = "workspace/workspace_handler.rs"]
pub mod workspace_handler;
#[path = "workspace/workspace_overlay_handler.rs"]
pub mod workspace_overlay_handler;

use std::path::PathBuf;

use axum::extract::DefaultBodyLimit;
use axum::http::{header, HeaderValue, Method};
use axum::middleware;
use axum::routing::get;
use axum::Router;
use tower::ServiceBuilder;
use tower_http::compression::CompressionLayer;
use tower_http::cors::{AllowOrigin, CorsLayer};
use tower_http::trace::TraceLayer;
use utoipa::OpenApi;
use utoipa_swagger_ui::SwaggerUi;

use crate::AppState;
use spa::{cabeceras_api, spa_de, vst_de};

/// Define el esquema de seguridad de la sesión opaca para Swagger UI.
struct SecurityAddon;

impl utoipa::Modify for SecurityAddon {
    fn modify(&self, openapi: &mut utoipa::openapi::OpenApi) {
        /* components existe porque el derive ya registra schemas */
        if let Some(components) = openapi.components.as_mut() {
            /* [018A-19] La cookie HttpOnly es la autoridad única; documentarla
             * como ApiKey de cookie evita que Swagger y los clientes generados
             * vuelvan a ofrecer un Bearer JWT retirado. CSRF se envía como
             * header en mutaciones y no se modela como autorización separada. */
            components.add_security_scheme(
                "session_cookie",
                utoipa::openapi::security::SecurityScheme::ApiKey(
                    utoipa::openapi::security::ApiKey::Cookie(
                        utoipa::openapi::security::ApiKeyValue::new("session_id"),
                    ),
                ),
            );
        }
    }
}

#[derive(OpenApi)]
#[openapi(
    paths(
        health::health_check,
        auth::register,
        auth::login,
        auth::verify_email,
        auth::request_password_reset,
        auth::reset_password,
        auth::me,
        auth::logout,
        auth::list_sessions,
        auth::revoke_session,
        auth_totp::totp_status,
        auth_totp::totp_setup,
        auth_totp::totp_confirm,
        auth_totp::totp_disable,
        auth_totp::mfa_verify,
        dev_mail::list_dev_mail,
        preferences_handler::get_preferences,
        preferences_handler::update_preferences,
        preferences_handler::get_icon_edits,
        preferences_handler::update_icon_edits,
        workspace_overlay_handler::get_overlay,
        workspace_overlay_handler::update_overlay,
        articles::create_article,
        articles::get_article,
        articles::get_article_by_slug,
        articles::list_articles,
        articles::list_articles_admin,
        articles::update_article,
        articles::delete_article,
        articles::get_article_by_alias,
        articles::set_article_alias,
        projects_handler::create_project,
        projects_handler::list_projects,
        projects_handler::list_all_projects,
        projects_handler::get_project,
        projects_handler::update_project,
        projects_handler::delete_project,
        products_handler::create_product,
        products_handler::get_product,
        products_handler::list_all_products,
        products_handler::list_products_by_article,
        products_handler::list_public_products,
        products_handler::update_product,
        products_handler::delete_product,
        products_handler::checkout,
        notifications::list_public,
        notifications::list_mine,
        notifications::mark_read,
        notifications::list_admin,
        notifications::create_admin,
        notifications::update_status_admin,
        notifications::delete_notification,
        settings_handler::get_settings,
        settings_handler::update_settings,
        settings_handler::track_events,
        settings_handler::purge_analytics,
        settings_handler::get_analytics_stats,
        workspace_handler::get_active_release,
        workspace_handler::get_release_by_version,
        workspace_handler::list_releases,
        workspace_handler::publish_release,
        workspace_handler::get_workspace_control,
        workspace_handler::validate_release,
        workspace_handler::activate_release,
        media_handler::upload_media,
        media_handler::list_media,
        media_handler::list_admin_media,
        media_handler::list_trashed_media,
        media_handler::delete_media,
        media_handler::restore_media,
        media_handler::preview_media,
        media_handler::preview_admin_media,
        media_handler::set_media_visibility,
        plugin_catalog::admin_plugins,
        plugin_catalog::admin_plugin_status,
        visibility_handler::ocultas_publicas,
        visibility_handler::catalogo_admin,
        visibility_handler::cambiar_visibilidad,
        download_handler::download,
        stripe_webhook::stripe_webhook,
        orders_handler::my_orders,
        orders_handler::my_downloads,
        orders_handler::refund_order,
        notes::create_note,
        notes::get_note,
        notes::list_notes,
        notes::update_note,
        notes::delete_note,
    ),
    components(schemas(
        health::HealthResponse,
        crate::models::RegisterRequest,
        crate::models::LoginRequest,
        crate::models::RegistrationResponse,
        crate::models::VerifyEmailRequest,
        crate::models::PasswordResetRequest,
        crate::models::ConfirmPasswordResetRequest,
        crate::models::LoginMfaRequired,
        crate::models::MfaVerifyRequest,
        crate::models::TotpCodeRequest,
        crate::models::TotpSetupResponse,
        crate::models::TotpStatusResponse,
        crate::handlers::dev_mail::DevMailMessage,
        crate::models::preferences::UserPreferences,
        crate::models::preferences::UpdateUserPreferencesRequest,
        crate::handlers::preferences_handler::UserPreferencesResponse,
        crate::handlers::preferences_handler::IconEditsResponse,
        crate::handlers::preferences_handler::UpdateIconEditsRequest,
        crate::models::workspace_overlay::WorkspaceOverlayDocument,
        crate::models::workspace_overlay::UpdateWorkspaceOverlayRequest,
        crate::handlers::workspace_overlay_handler::WorkspaceOverlayApiResponse,
        crate::models::article::Article,
        crate::models::article::ArticlePublic,
        crate::models::article::CreateArticleRequest,
        crate::models::article::UpdateArticleRequest,
        crate::models::article::PaginatedArticles,
        crate::models::article::PaginatedArticlesPublic,
        crate::models::article::ArticleSummary,
        crate::models::article::PaginatedArticlesSummary,
        crate::handlers::articles::SetAliasRequest,
        crate::models::project::ProjectAdminResponse,
        crate::models::project::ProjectPublicResponse,
        crate::models::project::CreateProjectRequest,
        crate::models::project::UpdateProjectRequest,
        crate::models::project::ProjectUrlUpdate,
        crate::models::product::ProductAdminResponse,
        crate::models::product::ProductPublicResponse,
        crate::models::product::CreateProductRequest,
        crate::models::product::UpdateProductRequest,
        crate::models::product::CheckoutRequest,
        crate::handlers::products_handler::CheckoutResponse,
        crate::models::product::OrderHistoryItem,
        crate::models::product::DownloadHistoryItem,
        crate::models::product::RefundResponse,
        crate::models::notification::NotificationAccountList,
        crate::models::notification::NotificationAccountResponse,
        crate::models::notification::NotificationAdminList,
        crate::models::notification::NotificationAdminResponse,
        crate::models::notification::NotificationPublicList,
        crate::models::notification::NotificationPublicResponse,
        crate::models::notification::CreateNotificationRequest,
        crate::models::notification::UpdateNotificationStatusRequest,
        crate::models::settings::UpdateSettingsRequest,
        crate::models::settings::TrackEventsRequest,
        crate::models::settings::TrackEvent,
        crate::models::settings::AnalyticsRetentionRequest,
        crate::models::settings::AnalyticsRetentionResponse,
        crate::models::settings::AnalyticsStats,
        crate::models::settings::TopArticle,
        crate::models::settings::RecentEvent,
        crate::models::user::UserResponse,
        crate::models::user::UserRole,
        crate::services::session::Session,
        crate::models::workspace::WorkspaceRelease,
        crate::models::workspace::WorkspaceReleasePublic,
        crate::models::workspace::PublishReleaseRequest,
        crate::models::workspace::ReleaseListItem,
        crate::models::workspace::ReleaseControlResponse,
        crate::models::workspace::ReleaseValidationResponse,
        crate::models::workspace::BrokenResourceRef,
        crate::models::workspace::ReleaseTreeIssue,
        crate::handlers::workspace_handler::ActivateReleaseQuery,
        crate::handlers::workspace_handler::ReleaseListResponse,
        crate::models::media::MediaAdminResponse,
        crate::models::media::MediaPublicResponse,
        crate::models::media::MediaUploadResponse,
        crate::models::media::AssetProcessingState,
        crate::models::media::SetMediaVisibilityRequest,
        crate::services::visibility_svc::OcultasPublicas,
        crate::services::visibility_svc::ItemVisibilidad,
        crate::services::visibility_svc::TotalesVisibilidad,
        crate::services::visibility_svc::CatalogoVisibilidad,
        crate::services::visibility_svc::CambioVisibilidadRequest,
        crate::services::visibility_svc::CambioVisibilidadResponse,
        crate::handlers::plugin_catalog::EstadoPluginRequest,
        crate::models::Note,
        crate::models::CreateNoteRequest,
        crate::models::UpdateNoteRequest,
        crate::models::PaginatedNotes,
        crate::errors::ErrorResponse,
    )),
    modifiers(&SecurityAddon),
    info(
        title = "Glory RS API",
        version = "0.1.0",
        description = "Template API O�� Rust + Axum + OpenAPI"
    )
)]
// La macro de utoipa genera un `for_each` interno que clippy marca sin motivo.
#[allow(clippy::needless_for_each)]
pub struct ApiDoc;

/// Crea el router principal con CORS, tracing, Swagger UI y todas las rutas.
pub fn create_router(pool: sqlx::PgPool, config: crate::config::AppConfig) -> Router {
    let http_client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(15))
        .connect_timeout(std::time::Duration::from_secs(5))
        .build()
        .unwrap_or_default();
    let site_url_spa = config.site_url.clone();
    let site_name_spa = config.site_name.clone();

    let pool_spa = pool.clone();
    let state = AppState {
        pool,
        upload_dir: config.upload_dir,
        resend_api_key: config.resend_api_key,
        email_from: config.email_from,
        stripe_secret_key: config.stripe_secret_key,
        stripe_publishable_key: config.stripe_publishable_key,
        stripe_webhook_secret: config.stripe_webhook_secret,
        site_url: config.site_url,
        site_name: config.site_name,
        app_env: config.app_env,
        http_client,
        release_cache: std::sync::Arc::new(std::sync::Mutex::new(None)),
        login_rate_limit: std::sync::Arc::new(std::sync::Mutex::new(
            std::collections::HashMap::new(),
        )),
        auth_action_rate_limit: std::sync::Arc::new(std::sync::Mutex::new(
            std::collections::HashMap::new(),
        )),
        api_rate_limit: std::sync::Arc::new(
            std::sync::Mutex::new(std::collections::HashMap::new()),
        ),
        dev_mailbox: std::sync::Arc::new(std::sync::Mutex::new(Vec::new())),
        licensing: config.licensing,
    };
    /* [16AA-18] Modo build: el front vive en `frontend/dist` y lo sirve este
     * backend, como en produccion (en dev lo sirve vite). Solo se activa si el
     * `index.html` existe, asi que en dev el router es exactamente el de antes. */
    let mut router = create_router_with_state(state);
    /* [VSTREP F3] VST propios embebidos: /vst/<id>/ sirve el artefacto web (dist-web) del
     * plugin tal cual, sin pasar por el SPA. vst_dir vacio o inexistente = nada que montar. */
    let vst_dir = PathBuf::from(&config.vst_dir);
    if !config.vst_dir.is_empty() && vst_dir.is_dir() {
        tracing::info!("Sirviendo artefactos VST desde {}", vst_dir.display());
        router = router.nest_service("/vst", vst_de(&vst_dir));
    }
    /* [LOWAN] lowAn embebido: /apps/lowan/ sirve su dist-web (WASM + WebGL2) segun LOWAN_DIR
     * o, por defecto, <vst_dir>/lowAn; misma politica que los VST (sin SPA, no-store, gzip). */
    let lowan_dir = std::env::var("LOWAN_DIR")
        .ok()
        .filter(|s| !s.trim().is_empty())
        .map(PathBuf::from)
        .unwrap_or_else(|| vst_dir.join("lowAn"));
    if lowan_dir.is_dir() {
        tracing::info!("Sirviendo lowAn desde {}", lowan_dir.display());
        router = router.nest_service("/apps/lowan", vst_de(&lowan_dir));
    }
    let dist = PathBuf::from(&config.frontend_dist);
    if dist.join("index.html").is_file() {
        tracing::info!("Sirviendo el front estatico de {}", dist.display());
        router.fallback_service(spa_de(&dist, site_url_spa, site_name_spa, pool_spa))
    } else {
        router
    }
}

/// Crea el router usando un estado ya construido.
pub fn create_router_with_state(state: AppState) -> Router {
    /* CORS: el origen por defecto es SITE_URL (+ dev local); sin Authorization
     * porque la autoridad es la cookie de sesión opaca. */
    let origen_defecto = format!(
        "{},http://localhost:5173,http://localhost:3000",
        state.site_url.trim_end_matches('/')
    );
    let allowed_origins: Vec<HeaderValue> = std::env::var("CORS_ORIGINS")
        .unwrap_or(origen_defecto)
        .split(',')
        .map(|s| s.trim().parse())
        .filter_map(Result::ok)
        .collect();

    let cors = CorsLayer::new()
        .allow_origin(AllowOrigin::list(allowed_origins))
        .allow_credentials(true)
        .allow_methods([
            Method::GET,
            Method::POST,
            Method::PUT,
            Method::DELETE,
            Method::PATCH,
        ])
        .allow_headers([
            header::CONTENT_TYPE,
            header::HeaderName::from_static("x-csrf-token"),
        ]);

    /* Swagger/OpenAPI solo en dev: en producción las rutas no existen. */
    let mut router = Router::new();
    if state.app_env == "dev" {
        router = router
            .merge(SwaggerUi::new("/swagger-ui").url("/api-docs/openapi.json", ApiDoc::openapi()));
    }
    let site_url_cabeceras = state.site_url.clone();

    router
        /* [UNIF-2026-12-24] Claves publicas de licencias: fuera de /api para
         * que el SPA jamas responda index.html aqui (RESERVED lo blinda). */
        .route("/.well-known/wandorius-keys.json", get(plugins::claves))
        .route("/robots.txt", get(seo::robots))
        .route("/sitemap.xml", get(seo::sitemap))
        .nest("/api", api_routes())
        .layer(
            ServiceBuilder::new()
                .layer(TraceLayer::new_for_http())
                .layer(cors)
                .layer(CompressionLayer::new())
                .layer(middleware::from_fn_with_state(
                    site_url_cabeceras,
                    cabeceras_api,
                ))
                /* Global 256 KB; media (12 MB), webhook (64 KB) y workspace
                 * (8 MB) estrechan/amplian solo en su ruta. */
                .layer(DefaultBodyLimit::max(256 * 1024))
                .into_inner(),
        )
        .with_state(state)
}

fn api_routes() -> Router<AppState> {
    /* [297A-14] Sintaxis de rutas: este build (axum 0.7.9 + matchit 0.7.3)
     * parsea parámetros con `:param`, NO con `{param}` (el `{id}` de la doc
     * de axum 0.7 devuelve 404 silencioso). Usar SIEMPRE `:id` en `.route()`;
     * los atributos `utoipa::path` sí conservan `{id}` (formato OpenAPI). */
    Router::new()
        .merge(health::routes())
        .merge(auth::routes())
        .merge(dev_mail::routes())
        .merge(notes::routes())
        .merge(articles::routes())
        .merge(media_handler::routes())
        .merge(notifications::routes())
        .merge(download_handler::routes())
        .merge(preferences_handler::routes())
        .merge(settings_handler::routes())
        .merge(products_handler::routes())
        .merge(orders_handler::routes())
        .merge(projects_handler::routes())
        .merge(seo::routes())
        .merge(stripe_webhook::routes())
        .merge(plugins::routes())
        .merge(billing::routes())
        .merge(plugin_catalog::routes())
        .merge(visibility_handler::routes())
        .merge(reports::routes())
        .merge(llm_relay::routes())
        .merge(workspace_handler::routes())
        .merge(workspace_overlay_handler::routes())
}

#[cfg(test)]
mod tests;
