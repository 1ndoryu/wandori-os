//! Rutas del SPA, cabeceras de seguridad y artefactos VST embebidos (`/vst`, `/apps/lowan`).

use axum::body::Body;
use axum::extract::Request;
use axum::http::{header, HeaderName, HeaderValue, Method, StatusCode};
use axum::middleware::{self, Next};
use axum::response::Response;
use axum::routing::any;
use axum::Router;
use rand::TryRngCore;
use tower_http::compression::CompressionLayer;
use tower_http::services::{ServeDir, ServeFile};

use super::seo;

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
pub(super) fn vst_de(dir: &std::path::Path) -> Router {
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
pub(super) fn spa_de(dist: &std::path::Path, site_url: String, site_name: String, pool: sqlx::PgPool) -> Router {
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
    /* Aislamiento de contexto: la SPA no comparte proceso con ventanas ajenas y sus respuestas
     * (y las de la API) solo las carga el propio origen. COEP no se pone: los iframes de task y
     * de los VST en dev son de otro origen y no mandan CORP. */
    headers.insert(
        HeaderName::from_static("cross-origin-opener-policy"),
        HeaderValue::from_static("same-origin"),
    );
    headers.insert(
        HeaderName::from_static("cross-origin-resource-policy"),
        HeaderValue::from_static("same-origin"),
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
    } else if ruta.starts_with("/linux/") {
        // Binarios del guest de la Terminal (nombres sin hash): un dia de
        // cache y despues revalidacion; immutable los dejaria viejos tras
        // un despliegue sin cambiarles el nombre.
        resp.headers_mut().insert(
            header::CACHE_CONTROL,
            HeaderValue::from_static("public, max-age=86400"),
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

pub(super) async fn cabeceras_api(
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
