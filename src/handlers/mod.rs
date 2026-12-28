#![allow(clippy::needless_for_each)] // Generado por utoipa OpenApi derive

#[path = "catalog/articles.rs"]
pub mod articles;
pub mod auth;
pub mod auth_totp;
pub mod billing;
pub mod plugin_catalog;
pub mod llm_relay;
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
pub mod stripe_webhook;
pub mod visibility_handler;
pub mod workspace_handler;
pub mod workspace_overlay_handler;

use std::path::PathBuf;

use axum::body::Body;
use axum::extract::{DefaultBodyLimit, Request};
use axum::http::{header, HeaderName, HeaderValue, Method, StatusCode};
use axum::middleware::{self, Next};
use axum::response::Response;
use axum::routing::{any, get};
use axum::Router;
use rand::TryRngCore;
use tower::ServiceBuilder;
use tower_http::compression::CompressionLayer;
use tower_http::cors::{AllowOrigin, CorsLayer};
use tower_http::services::{ServeDir, ServeFile};
use tower_http::trace::TraceLayer;
use utoipa::OpenApi;
use utoipa_swagger_ui::SwaggerUi;

use crate::AppState;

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

/* Prefijos que NO son rutas del SPA: bajo ellos un 404 se queda en 404.
 * [por que] Si el fallback devolviera el `index.html` con un 200 para
 * `/uploads/x.png`, una imagen ausente seria un HTML con 200 (verde fingido), y
 * ese 404 lo fija un test (`media_handler::tests`). */
const RESERVED: [&str; 7] = [
    "/api",
    "/uploads",
    "/swagger-ui",
    "/api-docs",
    "/vst",
    "/apps",
    "/.well-known",
];

async fn no_encontrado() -> StatusCode {
    StatusCode::NOT_FOUND
}

/* Sirve un artefacto VST (/vst/<id>/...) con no-store: en desarrollo el JS/WASM se
 * recompila a menudo y un cache viejo serviria un motor distinto al ver la interfaz. */
fn vst_de(dir: &std::path::Path) -> Router {
    Router::new()
        .fallback_service(ServeDir::new(dir).append_index_html_on_directories(true))
        .layer(middleware::from_fn(sin_cache))
        /* [por que] `nest_service` se monta después del `CompressionLayer` del router principal: sin esto el
         * `.wasm` y el JS del VST web salen sin comprimir. */
        .layer(CompressionLayer::new())
}

async fn sin_cache(req: Request, next: Next) -> Response {
    let mut respuesta = next.run(req).await;
    respuesta.headers_mut().insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    respuesta
}

/* Sirve `dist` y, para lo que no sea un archivo, el `index.html` (rutas del
 * cliente: `/admin/articulos/1`). `ServeDir` ya trae tipos MIME, rangos y
 * cacheo; lo unico propio son los 404 de los prefijos reservados, que van como
 * rutas de este router en vez de envolver el servicio: envolverlo obligaria al
 * future a retener la respuesta de `ServeDir`, que no es `Send`. */
fn spa_de(dist: &std::path::Path, site_url: String, site_name: String, pool: sqlx::PgPool) -> Router {
    let mut spa = Router::new();
    for prefijo in RESERVED {
        spa = spa.route(&format!("{prefijo}/*resto"), any(no_encontrado));
    }
    /* [por que] `not_found_service` fuerza un 404 sobre la respuesta del fallback (sirve para
     * una pagina 404 propia): con el, una ruta del cliente como `/admin/articulos/1` seria el
     * `index.html` con 404. `.fallback` conserva el 200 del `index.html`. */
    spa.fallback_service(
        ServeDir::new(dist).fallback(ServeFile::new(dist.join("index.html"))),
    )
    .layer(middleware::from_fn_with_state(
        MarcaPagina { site_url, site_name, pool },
        inyectar_marca_spa,
    ))
    /* [por que] El fallback se monta después del `CompressionLayer` del router principal: sin esto el JS/CSS del
     * SPA sale sin gzip (el `index-*.js` pesa 655 KB) y el HTML inyectado tampoco se comprime. */
    .layer(CompressionLayer::new())
}

/* CSP para la API (sin HTML propio, sin nonce). */
const CSP_API: &str = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data: https:; connect-src 'self' https: wss:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'";

/* frame-src: ademas del propio origen, task (dominio propio en produccion) y los Vite de
 * desarrollo del taller en localhost, que el host embebe por flag en local. */
const CSP_SPA: &str = "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data: https:; connect-src 'self' https: wss:; frame-src 'self' https://task.wandori.us http://127.0.0.1:14190 http://127.0.0.1:14191 http://127.0.0.1:14173 http://127.0.0.1:14174 http://127.0.0.1:3184; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'";

#[derive(Clone)]
struct MarcaPagina {
    site_url: String,
    site_name: String,
    pool: sqlx::PgPool,
}

fn generar_nonce() -> String {
    let mut bytes = [0_u8; 16];
    if rand::rngs::OsRng.try_fill_bytes(&mut bytes).is_ok() {
        return hex::encode(bytes);
    }
    let nanos = chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0);
    hex::encode(nanos.to_be_bytes())
}

fn cabeceras_comunes(headers: &mut axum::http::HeaderMap, csp: &str, site_url: &str) {
    headers.insert(header::X_CONTENT_TYPE_OPTIONS, HeaderValue::from_static("nosniff"));
    headers.insert(header::X_FRAME_OPTIONS, HeaderValue::from_static("DENY"));
    headers.insert(
        header::REFERRER_POLICY,
        HeaderValue::from_static("strict-origin-when-cross-origin"),
    );
    headers.insert(
        HeaderName::from_static("permissions-policy"),
        HeaderValue::from_static("camera=(), microphone=(), geolocation=()"),
    );
    headers.insert(
        header::CONTENT_SECURITY_POLICY,
        HeaderValue::from_str(csp).unwrap_or_else(|_| HeaderValue::from_static("default-src 'self'")),
    );
    if site_url.starts_with("https") {
        headers.insert(
            header::STRICT_TRANSPORT_SECURITY,
            HeaderValue::from_static("max-age=31536000; includeSubDomains"),
        );
    }
}

fn es_ruta_privada(ruta: &str) -> bool {
    ruta.split('/').any(|seg| {
        matches!(
            seg,
            "admin" | "login" | "checkout" | "verify-email" | "reset-password" | "orders" | "downloads" | "me" | "auth" | "terminal"
        )
    })
}

/* Segmentos raiz que el router del SPA conoce; fuera de ellos el HTML servido
 * es un 404 real (la vista de no encontrado la pinta el cliente). */
const SEGMENTOS_CONOCIDOS: &[&str] = &[
    "", "article", "about", "gallery", "projects", "login", "verify-email", "reset-password",
    "checkout", "admin", "store", "orders", "downloads", "task", "replica", "gramo",
    "separador", "pulso", "cuenta", "registro", "assets", "vst", "uploads", "auth", "terminal",
    "linux", "navegador",
];

fn es_ruta_spa_conocida(ruta: &str) -> bool {
    let seg = ruta.trim_start_matches('/').split('/').next().unwrap_or("");
    SEGMENTOS_CONOCIDOS.contains(&seg)
}

async fn inyectar_marca_spa(
    axum::extract::State(marca): axum::extract::State<MarcaPagina>,
    req: Request,
    next: Next,
) -> Response {
    let ruta = req.uri().path().to_string();
    let mut resp = next.run(req).await;
    let nonce = generar_nonce();
    /* La Terminal (unkernel) compila WASM y levanta un module worker: solo en su ruta se
     * permite 'wasm-unsafe-eval' y worker-src blob; el resto del OS no se relaja. */
    let es_terminal = ruta.trim_start_matches('/').split('/').next() == Some("terminal");
    let csp = if es_terminal {
        format!("{CSP_SPA}; script-src 'self' 'nonce-{nonce}' 'wasm-unsafe-eval'; worker-src 'self' blob:;")
    } else {
        format!("{CSP_SPA}; script-src 'self' 'nonce-{nonce}';")
    };
    cabeceras_comunes(resp.headers_mut(), &csp, &marca.site_url);
    if es_ruta_privada(&ruta) {
        resp.headers_mut().insert(
            HeaderName::from_static("x-robots-tag"),
            HeaderValue::from_static("noindex"),
        );
    }
    if ruta.starts_with("/assets/") {
        resp.headers_mut().insert(
            header::CACHE_CONTROL,
            HeaderValue::from_static("public, max-age=31536000, immutable"),
        );
    } else if ruta.starts_with("/vst/") {
        let valor = if ruta.to_ascii_lowercase().ends_with(".html") {
            "no-store"
        } else {
            "public, max-age=86400"
        };
        resp.headers_mut()
            .insert(header::CACHE_CONTROL, HeaderValue::from_static(valor));
    }
    let es_html = resp
        .headers()
        .get(header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .is_some_and(|v| v.contains("text/html"));
    if !es_html {
        return resp;
    }
    if !es_ruta_spa_conocida(&ruta) {
        *resp.status_mut() = StatusCode::NOT_FOUND;
    }
    resp.headers_mut()
        .insert(header::CACHE_CONTROL, HeaderValue::from_static("no-cache"));
    let status = resp.status();
    let headers = resp.headers().clone();
    let bytes = axum::body::to_bytes(resp.into_body(), 2 * 1024 * 1024)
        .await
        .unwrap_or_else(|_| axum::body::Bytes::new());
    let texto = String::from_utf8_lossy(&bytes)
        .replace("__SITE_URL__", marca.site_url.trim_end_matches('/'))
        .replace("__SITE_NAME__", &marca.site_name)
        .replace("__CSP_NONCE__", &nonce);
    // JSON-LD del sitio en todas las páginas y meta propia de la ficha en las de un VST web (sin depender del dist).
    let mut texto = seo::prerender_html(&texto, &marca.site_url, &marca.site_name, &ruta);
    // Artículo: meta, JSON-LD BlogPosting y cuerpo en texto plano sin depender de JS; si no existe, noindex.
    if let Some(slug) = seo::slug_de_articulo(&ruta) {
        match crate::services::article::ArticleService::get_by_slug(&marca.pool, slug).await {
            Ok(articulo) => {
                let ficha = seo::FichaArticulo::de_articulo(&articulo);
                texto = seo::prerender_articulo(&texto, &marca.site_url, &marca.site_name, &ficha);
            }
            Err(_) => texto = seo::marcar_noindex(&texto),
        }
    }
    // VIS-2026-12-28: pagina privada o VST con plugin hidden no se indexa.
    if crate::services::visibility_svc::ruta_oculta(&marca.pool, &ruta).await {
        texto = seo::marcar_noindex(&texto);
    }
    let mut builder = Response::builder().status(status);
    for (nombre, valor) in &headers {
        /* El cuerpo sustituido mide distinto que el original: copiar el
         * content-length viejo deja a hyper con un tamano equivocado. */
        if nombre == header::CONTENT_LENGTH {
            continue;
        }
        builder = builder.header(nombre.clone(), valor.clone());
    }
    match builder.body(Body::from(texto.into_bytes())) {
        Ok(r) => r,
        Err(_) => Response::new(Body::empty()),
    }
}

async fn cabeceras_api(
    axum::extract::State(site_url): axum::extract::State<String>,
    req: Request,
    next: Next,
) -> Response {
    const PUBLICAS_CACHE: &[&str] = &[
        "/api/settings",
        "/api/workspace/release",
        "/api/articles",
        "/api/products",
        "/api/projects",
        "/api/notifications",
    ];
    let ruta = req.uri().path().to_string();
    let metodo_get = req.method() == Method::GET;
    let mut resp = next.run(req).await;
    cabeceras_comunes(resp.headers_mut(), CSP_API, &site_url);
    if es_ruta_privada(&ruta) {
        resp.headers_mut().insert(
            HeaderName::from_static("x-robots-tag"),
            HeaderValue::from_static("noindex"),
        );
    }
    if metodo_get
        && PUBLICAS_CACHE.iter().any(|p| ruta.starts_with(p))
        && resp.status().is_success()
        && !resp.headers().contains_key(header::CACHE_CONTROL)
    {
        resp.headers_mut().insert(
            header::CACHE_CONTROL,
            HeaderValue::from_static("public, max-age=60"),
        );
        resp.headers_mut()
            .append(header::VARY, HeaderValue::from_static("Accept-Encoding"));
    }
    resp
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
mod tests {
    use super::*;
    use crate::config::AppConfig;
    use tower::ServiceExt;

    /* [por que] `connect_lazy` no abre conexion: este test mira el router (estatico
     * vs reservado), no la base. */
    fn router_with_dist(dist: &std::path::Path) -> Router {
        let pool = sqlx::postgres::PgPoolOptions::new()
            .acquire_timeout(std::time::Duration::from_millis(300))
            .connect_lazy("postgres://test:test@127.0.0.1:1/none")
            .expect("pool perezoso");
        create_router(
            pool,
            AppConfig {
                database_url: "postgres://test:test@127.0.0.1:1/none".to_string(),
                host: "127.0.0.1".to_string(),
                app_env: "dev".to_string(),
                site_url: "https://ejemplo.test".to_string(),
                site_name: "MarcaTest".to_string(),
                port: 3000,
                stripe_secret_key: None,
        stripe_publishable_key: None,
                stripe_webhook_secret: None,
                upload_dir: "target/spa-test-uploads".to_string(),
                resend_api_key: None,
                email_from: "test@example.invalid".to_string(),
                frontend_dist: dist.display().to_string(),
                vst_dir: dist.join("vst").display().to_string(),
                licensing: crate::config::LicensingConfig::default(),
            },
        )
    }

    async fn get(router: &Router, uri: &str) -> axum::http::Response<axum::body::Body> {
        router
            .clone()
            .oneshot(
                axum::http::Request::builder()
                    .uri(uri)
                    .body(axum::body::Body::empty())
                    .expect("peticion"),
            )
            .await
            .expect("el router debe responder")
    }

    #[tokio::test]
    async fn modo_build_sirve_el_spa_y_respeta_los_prefijos_reservados() {
        let dir = std::env::temp_dir().join(format!("wandorius-spa-{}", std::process::id()));
        std::fs::create_dir_all(&dir).expect("dist de prueba");
        std::fs::write(dir.join("index.html"), "<div id=\"root\">SPA</div>").expect("index");
        std::fs::write(dir.join("app.js"), "console.log(1)").expect("asset");
        let router = router_with_dist(&dir);

        // `/` y una ruta anidada del cliente devuelven el index.html del SPA.
        for uri in ["/", "/admin/articulos/1"] {
            let r = get(&router, uri).await;
            assert_eq!(r.status(), StatusCode::OK, "{uri}");
            let cuerpo = axum::body::to_bytes(r.into_body(), 64 * 1024)
                .await
                .expect("cuerpo");
            assert!(
                String::from_utf8_lossy(&cuerpo).contains("SPA"),
                "{uri} debe ser el index.html"
            );
        }
        // Un archivo real del dist se sirve tal cual, con su tipo.
        let r = get(&router, "/app.js").await;
        assert_eq!(r.status(), StatusCode::OK);
        assert!(r
            .headers()
            .get("content-type")
            .and_then(|v| v.to_str().ok())
            .unwrap_or("")
            .contains("javascript"));

        // [por que] Sin esto, una imagen ausente o una API inexistente responderian
        // el HTML del SPA con 200: un verde fingido que ademas rompe un test existente.
        for uri in ["/uploads/nope.png", "/api/no-existe"] {
            assert_eq!(
                get(&router, uri).await.status(),
                StatusCode::NOT_FOUND,
                "{uri}"
            );
        }
        std::fs::remove_dir_all(&dir).ok();
    }

    #[tokio::test]
    async fn modo_build_sirve_los_vst_con_no_store_y_reserva_el_prefijo() {
        let dir = std::env::temp_dir().join(format!("wandorius-spa-vst-{}", std::process::id()));
        let vst = dir.join("vst/replica");
        std::fs::create_dir_all(&vst).expect("vst de prueba");
        std::fs::write(dir.join("index.html"), "<div>SPA</div>").expect("index");
        std::fs::write(vst.join("index.html"), "REPLICA-VST").expect("vst index");
        std::fs::write(vst.join("replica.wasm"), [0u8, 97, 115, 109]).expect("wasm");
        let router = router_with_dist(&dir);
        let r = get(&router, "/vst/replica/").await;
        assert_eq!(r.status(), StatusCode::OK);
        assert_eq!(r.headers().get("cache-control").and_then(|v| v.to_str().ok()), Some("no-store"));
        let cuerpo = axum::body::to_bytes(r.into_body(), 4096).await.expect("cuerpo");
        assert!(String::from_utf8_lossy(&cuerpo).contains("REPLICA-VST"));
        assert_eq!(get(&router, "/vst/replica/replica.wasm").await.status(), StatusCode::OK);
        assert_eq!(get(&router, "/vst/nope/x.js").await.status(), StatusCode::NOT_FOUND);
        std::fs::remove_dir_all(&dir).ok();
    }

    #[tokio::test]
    async fn lowan_se_sirve_en_apps_lowan_con_no_store_y_sin_fuga_al_spa() {
        let dir = std::env::temp_dir().join(format!("wandorius-spa-lowan-{}", std::process::id()));
        let lowan = dir.join("vst/lowAn");
        std::fs::create_dir_all(&lowan).expect("lowan de prueba");
        std::fs::write(dir.join("index.html"), "<div>SPA</div>").expect("index");
        std::fs::write(lowan.join("index.html"), "<title>lowAn</title>LOWAN").expect("lowan index");
        std::fs::write(lowan.join("lowan_wasm.wasm"), [0u8, 97, 115, 109]).expect("wasm");
        let router = router_with_dist(&dir);
        let r = get(&router, "/apps/lowan/").await;
        assert_eq!(r.status(), StatusCode::OK);
        assert_eq!(r.headers().get("cache-control").and_then(|v| v.to_str().ok()), Some("no-store"));
        let cuerpo = axum::body::to_bytes(r.into_body(), 4096).await.expect("cuerpo");
        assert!(String::from_utf8_lossy(&cuerpo).contains("LOWAN"));
        assert_eq!(get(&router, "/apps/lowan/lowan_wasm.wasm").await.status(), StatusCode::OK);
        // /apps/<otra> no debe caer al index del SPA con 200.
        assert_eq!(get(&router, "/apps/nope/x.js").await.status(), StatusCode::NOT_FOUND);
        std::fs::remove_dir_all(&dir).ok();
    }

    #[tokio::test]
    async fn articulo_sin_base_sale_con_noindex_y_sin_cuerpo() {
        let dir = std::env::temp_dir().join(format!("wandorius-spa-art-{}", std::process::id()));
        std::fs::create_dir_all(&dir).expect("dist de prueba");
        std::fs::write(
            dir.join("index.html"),
            "<title>__SITE_NAME__</title><meta name=\"robots\" content=\"index, follow\" /><div id=\"app\"></div>",
        )
        .expect("index");
        let router = router_with_dist(&dir);
        let r = get(&router, "/article/no-existe").await;
        assert_eq!(r.status(), StatusCode::OK);
        let cuerpo = axum::body::to_bytes(r.into_body(), 64 * 1024).await.expect("cuerpo");
        let texto = String::from_utf8_lossy(&cuerpo);
        assert!(texto.contains("noindex, follow"), "{texto}");
        assert!(texto.contains("<div id=\"app\"></div>"), "{texto}");
        std::fs::remove_dir_all(&dir).ok();
    }

    #[tokio::test]
    async fn el_spa_comprime_los_assets_con_gzip() {
        let dir = std::env::temp_dir().join(format!("wandorius-spa-gz-{}", std::process::id()));
        std::fs::create_dir_all(&dir).expect("dist de prueba");
        std::fs::write(dir.join("index.html"), "<div id=\"root\">SPA</div>").expect("index");
        // Un cuerpo grande: el compresor no gasta en respuestas mínimas.
        let grande = "console.log('x');\n".repeat(400);
        std::fs::write(dir.join("app.js"), &grande).expect("asset");
        let router = router_with_dist(&dir);

        let r = router
            .clone()
            .oneshot(
                axum::http::Request::builder()
                    .uri("/app.js")
                    .header("accept-encoding", "gzip")
                    .body(axum::body::Body::empty())
                    .expect("peticion"),
            )
            .await
            .expect("el router debe responder");
        assert_eq!(r.status(), StatusCode::OK);
        let codificacion = r
            .headers()
            .get("content-encoding")
            .and_then(|v| v.to_str().ok())
            .unwrap_or("");
        assert_eq!(codificacion, "gzip", "el asset del SPA debe salir comprimido");
        let cuerpo = axum::body::to_bytes(r.into_body(), 64 * 1024).await.expect("cuerpo");
        assert!(
            cuerpo.len() < grande.len() / 2,
            "gzip debe encoger el asset: {} de {}",
            cuerpo.len(),
            grande.len()
        );
        std::fs::remove_dir_all(&dir).ok();
    }
    #[tokio::test]
    async fn sin_dist_el_router_no_sirve_ningun_front() {
        let dir = std::env::temp_dir().join(format!("wandorius-spa-vacio-{}", std::process::id()));
        std::fs::create_dir_all(&dir).expect("carpeta vacia");
        assert_eq!(
            get(&router_with_dist(&dir), "/").await.status(),
            StatusCode::NOT_FOUND
        );
        std::fs::remove_dir_all(&dir).ok();
    }

    #[tokio::test]
    async fn robots_en_raiz_y_sustitucion_de_marca_en_el_html() {
        let dir = std::env::temp_dir().join(format!("wandorius-aud-{}", std::process::id()));
        std::fs::create_dir_all(&dir).expect("dist de prueba");
        std::fs::write(
            dir.join("index.html"),
            "<title>__SITE_NAME__</title><link rel=\"canonical\" href=\"__SITE_URL__/__\"><script nonce=\"__CSP_NONCE__\">1</script>",
        )
        .expect("index");
        let router = router_with_dist(&dir);

        let r = get(&router, "/robots.txt").await;
        assert_eq!(r.status(), StatusCode::OK);
        let cuerpo = axum::body::to_bytes(r.into_body(), 64 * 1024).await.expect("cuerpo");
        let texto = String::from_utf8_lossy(&cuerpo);
        assert!(texto.contains("https://ejemplo.test/sitemap.xml"), "{texto}");
        assert!(texto.contains("Disallow: /admin"), "{texto}");

        let r = get(&router, "/").await;
        assert_eq!(r.status(), StatusCode::OK);
        let csp = r.headers().get("content-security-policy").and_then(|v| v.to_str().ok()).unwrap_or("").to_string();
        assert!(csp.contains("'nonce-"), "{csp}");
        let cuerpo = axum::body::to_bytes(r.into_body(), 64 * 1024).await.expect("cuerpo");
        let texto = String::from_utf8_lossy(&cuerpo);
        assert!(texto.contains("MarcaTest"), "{texto}");
        assert!(texto.contains("https://ejemplo.test/"), "{texto}");
        assert!(!texto.contains("__SITE_URL__"), "{texto}");
        assert!(!texto.contains("__CSP_NONCE__"), "{texto}");

        assert_eq!(get(&router, "/no-existe-xyz").await.status(), StatusCode::NOT_FOUND);
        std::fs::remove_dir_all(&dir).ok();
    }

    #[tokio::test]
    async fn el_html_de_un_vst_web_lleva_su_meta_y_json_ld_sin_js() {
        let dir = std::env::temp_dir().join(format!("wandorius-spa-vstmeta-{}", std::process::id()));
        std::fs::create_dir_all(&dir).expect("dist de prueba");
        std::fs::write(
            dir.join("index.html"),
            "<title>__SITE_NAME__</title><meta name=\"description\" content=\"__SITE_NAME__ - escritorio\" /><meta property=\"og:title\" content=\"__SITE_NAME__ - escritorio\" /><meta property=\"og:description\" content=\"escritorio\" /><meta property=\"og:url\" content=\"__SITE_URL__/\" /><link rel=\"canonical\" href=\"__SITE_URL__/\" /><script type=\"application/ld+json\">{\"@type\":\"WebSite\"}</script>",
        )
        .expect("index");
        let router = router_with_dist(&dir);

        let r = get(&router, "/pulso").await;
        assert_eq!(r.status(), StatusCode::OK);
        let cuerpo = axum::body::to_bytes(r.into_body(), 64 * 1024).await.expect("cuerpo");
        let texto = String::from_utf8_lossy(&cuerpo);
        assert!(texto.contains("<title>Pulso - MarcaTest</title>"), "{texto}");
        assert!(texto.contains("content=\"Secuenciador y sampler de Wandorius\""), "{texto}");
        assert!(texto.contains("href=\"https://ejemplo.test/pulso\""), "{texto}");
        assert!(texto.contains("\"@type\":\"SoftwareApplication\""), "{texto}");
        assert!(!texto.contains("__SITE_URL__"), "{texto}");

        let r = get(&router, "/").await;
        let cuerpo = axum::body::to_bytes(r.into_body(), 64 * 1024).await.expect("cuerpo");
        let texto = String::from_utf8_lossy(&cuerpo);
        assert!(texto.contains("<title>MarcaTest</title>"), "{texto}");
        assert!(texto.contains("\"@type\":\"Organization\""), "{texto}");
        assert!(!texto.contains("SoftwareApplication"), "{texto}");
        std::fs::remove_dir_all(&dir).ok();
    }
}
