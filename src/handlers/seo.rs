use axum::extract::State;
use axum::http::header;
use axum::response::IntoResponse;
use axum::routing::get;
use axum::{Json, Router};
use serde::Serialize;

use crate::errors::AppError;
use crate::repositories::ArticleRepository;
use crate::AppState;

#[derive(Serialize)]
pub struct SiteInfo {
    pub url: String,
    pub name: String,
}

/// GET /api/site - marca/dominio publicos para el frontend en runtime.
pub async fn site_info(State(state): State<AppState>) -> Json<SiteInfo> {
    Json(SiteInfo {
        url: state.site_url.trim_end_matches('/').to_string(),
        name: state.site_name.clone(),
    })
}

/// Rutas publicas fijas del sitemap: paginas del OS y los 4 VST web (cada uno con deep link
/// propio en `app-registration-vst.ts`). `/store` es la app Tienda, ruta real del OS.
const RUTAS_PUBLICAS: &[&str] = &[
    "/",
    "/about",
    "/gallery",
    "/projects",
    "/store",
    "/replica",
    "/gramo",
    "/separador",
    "/pulso",
];

/// Escapa lo que XML no admite crudo en un `<loc>`: un slug con `&` o `<` no rompe el sitemap.
fn escapar_xml(texto: &str) -> String {
    texto.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;")
}

/// XML del sitemap a partir de la URL del sitio y los articulos publicados `(slug, fecha)`.
/// Puro para probarlo sin base de datos.
/* format_push_string desactivado a conciencia: escribir en String no puede
 * fallar; la asignacion extra solo existe para no ocultar el format!. */
#[allow(clippy::format_push_string)]
fn sitemap_xml(site_url: &str, articles: &[(String, chrono::DateTime<chrono::Utc>)]) -> String {
    let mut xml = String::from(
        r#"<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">"#,
    );

    for path in RUTAS_PUBLICAS {
        xml.push_str(&format!(
            "\n  <url>\n    <loc>{site_url}{path}</loc>\n    <changefreq>weekly</changefreq>\n    <priority>0.8</priority>\n  </url>"
        ));
    }

    for (slug, date) in articles {
        xml.push_str(&format!(
            "\n  <url>\n    <loc>{site_url}/article/{}</loc>\n    <lastmod>{}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>0.6</priority>\n  </url>",
            escapar_xml(slug),
            date.format("%Y-%m-%d")
        ));
    }

    xml.push_str("\n</urlset>");
    xml
}

/// Genera sitemap.xml dinamicamente desde articulos publicados.
pub async fn sitemap(State(state): State<AppState>) -> Result<impl IntoResponse, AppError> {
    let site_url = state.site_url.trim_end_matches('/');
    let articles = ArticleRepository::list_published_slugs(&state.pool).await?;
    let xml = sitemap_xml(site_url, &articles);
    Ok(([(header::CONTENT_TYPE, "application/xml")], xml))
}

/// robots.txt en la raiz: bloquea rutas privadas y declara el sitemap del `SITE_URL`.
pub async fn robots(State(state): State<AppState>) -> impl IntoResponse {
    let site_url = state.site_url.trim_end_matches('/');
    let content = format!(
        "User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api\nDisallow: /login\nDisallow: /checkout\nDisallow: /verify-email\nDisallow: /reset-password\nDisallow: /auth/plugin\n\nSitemap: {site_url}/sitemap.xml\n"
    );
    ([(header::CONTENT_TYPE, "text/plain")], content)
}

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/sitemap.xml", get(sitemap))
        .route("/robots.txt", get(robots))
        .route("/site", get(site_info))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;
    use std::sync::{Arc, Mutex};

    fn estado() -> AppState {
        AppState {
            pool: sqlx::postgres::PgPoolOptions::new()
                .connect_lazy("postgres://test:test@127.0.0.1:1/none")
                .expect("pool perezoso"),
            upload_dir: "uploads".to_string(),
            resend_api_key: None,
            email_from: "test@example.invalid".to_string(),
            stripe_secret_key: None,
            stripe_webhook_secret: None,
            site_url: "https://ejemplo.test/".to_string(),
            site_name: "MarcaTest".to_string(),
            app_env: "production".to_string(),
            http_client: reqwest::Client::new(),
            release_cache: Arc::new(Mutex::new(None)),
            login_rate_limit: Arc::new(Mutex::new(HashMap::new())),
            auth_action_rate_limit: Arc::new(Mutex::new(HashMap::new())),
            api_rate_limit: Arc::new(Mutex::new(HashMap::new())),
            dev_mailbox: Arc::new(Mutex::new(Vec::new())),
            licensing: crate::config::LicensingConfig::default(),
        }
    }

    #[tokio::test]
    async fn robots_usa_site_url_y_bloquea_privadas() {
        let resp = robots(State(estado())).await.into_response();
        assert_eq!(resp.status(), 200);
        let cuerpo = axum::body::to_bytes(resp.into_body(), 64 * 1024)
            .await
            .expect("cuerpo");
        let texto = String::from_utf8_lossy(&cuerpo);
        assert!(texto.contains("Sitemap: https://ejemplo.test/sitemap.xml"), "{texto}");
        assert!(texto.contains("Disallow: /admin"), "{texto}");
        assert!(texto.contains("Disallow: /verify-email"), "{texto}");
    }

    #[tokio::test]
    async fn site_info_expone_marca_y_dominio() {
        let info = site_info(State(estado())).await;
        assert_eq!(info.url, "https://ejemplo.test");
        assert_eq!(info.name, "MarcaTest");
    }

    #[test]
    fn sitemap_lista_rutas_publicas_vst_y_escapa_slugs() {
        let fecha = chrono::DateTime::parse_from_rfc3339("2026-12-27T10:00:00Z")
            .expect("fecha")
            .with_timezone(&chrono::Utc);
        let articulos = vec![("mi-post".to_string(), fecha), ("a&b<c".to_string(), fecha)];
        let xml = sitemap_xml("https://ejemplo.test", &articulos);
        for ruta in [
            "/", "/about", "/gallery", "/projects", "/store", "/replica", "/gramo", "/separador", "/pulso",
        ] {
            assert!(xml.contains(&format!("<loc>https://ejemplo.test{ruta}</loc>")), "{ruta}: {xml}");
        }
        assert!(xml.contains("<loc>https://ejemplo.test/article/mi-post</loc>"), "{xml}");
        assert!(xml.contains("<lastmod>2026-12-27</lastmod>"), "{xml}");
        assert!(xml.contains("<loc>https://ejemplo.test/article/a&amp;b&lt;c</loc>"), "{xml}");
    }
}
