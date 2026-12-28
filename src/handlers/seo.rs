use axum::extract::State;
use std::fmt::Write as _;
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
fn sitemap_xml(
    site_url: &str,
    articles: &[(String, chrono::DateTime<chrono::Utc>)],
    paginas_ocultas: &[String],
    plugins_ocultos: &[String],
) -> String {
    let mut xml = String::from(
        r#"<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">"#,
    );

    for path in RUTAS_PUBLICAS {
        /* VIS-2026-12-28: pagina privada o VST con plugin hidden fuera del sitemap. */
        if paginas_ocultas.iter().any(|p| p == path) {
            continue;
        }
        let slug = path.trim_start_matches('/');
        if plugins_ocultos.iter().any(|s| s == slug) {
            continue;
        }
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
    let ocultas = crate::services::visibility_svc::ocultas(&state.pool).await?;
    let xml = sitemap_xml(site_url, &articles, &ocultas.pages, &ocultas.plugins);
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

/// Ficha de un VST web para el HTML servido sin JS: la misma que `VST` en `frontend/src/features/seo/meta.ts`.
pub struct FichaVst {
    pub slug: &'static str,
    pub nombre: &'static str,
    pub descripcion: &'static str,
}

/// Los 4 VST web con deep link propio (`/replica`, `/gramo`, `/separador`, `/pulso`).
pub const VST_WEB: &[FichaVst] = &[
    FichaVst { slug: "replica", nombre: "Réplica", descripcion: "Sintetizador aditivo de Wandorius" },
    FichaVst { slug: "gramo", nombre: "Gramo", descripcion: "Granulador de Wandorius" },
    FichaVst { slug: "separador", nombre: "Separador", descripcion: "Separador de pistas de Wandorius" },
    FichaVst { slug: "pulso", nombre: "Pulso", descripcion: "Secuenciador y sampler de Wandorius" },
];

/// Redes de la marca para `Organization.sameAs` (las mismas que `REDES` del frontend).
const REDES: &[&str] = &[
    "https://instagram.com/wandorius",
    "https://facebook.com/wandorius",
    "https://threads.net/wandorius",
    "https://youtube.com/@wandorius",
    "https://open.spotify.com/user/wandorius",
    "https://github.com/1ndoryu",
];

/// Ficha del VST web si la ruta es la suya (`/pulso` o `/pulso/`).
#[must_use]
pub fn ficha_vst(ruta: &str) -> Option<&'static FichaVst> {
    let slug = ruta.trim_matches('/');
    VST_WEB.iter().find(|f| f.slug == slug)
}

fn descripcion_defecto(site_name: &str) -> String {
    format!("escritorio, blog, portfolio y proyectos de {site_name}")
}

/// Grafo base del JSON-LD: `WebSite` + `Organization` en todas las páginas.
fn grafo_base(site_url: &str, site_name: &str) -> Vec<serde_json::Value> {
    let url = site_url.trim_end_matches('/');
    vec![
        serde_json::json!({
            "@type": "WebSite",
            "@id": format!("{url}/#website"),
            "name": site_name,
            "url": format!("{url}/"),
            "description": descripcion_defecto(site_name),
            "inLanguage": "es",
            "publisher": { "@id": format!("{url}/#organization") },
        }),
        serde_json::json!({
            "@type": "Organization",
            "@id": format!("{url}/#organization"),
            "name": site_name,
            "url": format!("{url}/"),
            "sameAs": REDES,
        }),
    ]
}

/// JSON-LD del HTML servido: `@graph` [`WebSite`, `Organization`] en todas las páginas y, en la de un VST web,
/// también `SoftwareApplication`. Se genera aquí para que el HTML inicial lo lleve aunque el `dist` no se haya
/// reconstruido; el runtime lo reemplaza al navegar.
#[must_use]
pub fn json_ld(site_url: &str, site_name: &str, vst: Option<&FichaVst>) -> String {
    let url = site_url.trim_end_matches('/');
    let mut grafo = grafo_base(site_url, site_name);
    if let Some(f) = vst {
        grafo.push(serde_json::json!({
            "@type": "SoftwareApplication",
            "name": f.nombre,
            "description": f.descripcion,
            "url": format!("{url}/{}", f.slug),
            "applicationCategory": "MusicApplication",
            "operatingSystem": "Windows",
            "isPartOf": { "@type": "WebSite", "name": site_name, "url": format!("{url}/") },
        }));
    }
    serde_json::json!({ "@context": "https://schema.org", "@graph": grafo }).to_string()
}

fn escapar_html(texto: &str) -> String {
    texto.replace('&', "&amp;").replace('"', "&quot;").replace('<', "&lt;").replace('>', "&gt;")
}

/// Sustituye la etiqueta que empieza por `inicio` (hasta su `>`) por `nueva`; si no está, deja el HTML igual.
fn sustituir_etiqueta(html: &str, inicio: &str, nueva: &str) -> String {
    let Some(i) = html.find(inicio) else { return html.to_string() };
    let Some(f) = html[i..].find('>') else { return html.to_string() };
    format!("{}{}{}", &html[..i], nueva, &html[i + f + 1..])
}

fn sustituir_titulo(html: &str, titulo: &str) -> String {
    let Some(i) = html.find("<title>") else { return html.to_string() };
    let Some(f) = html[i..].find("</title>") else { return html.to_string() };
    format!("{}<title>{}</title>{}", &html[..i], escapar_html(titulo), &html[i + f + "</title>".len()..])
}

fn sustituir_json_ld(html: &str, json: &str) -> String {
    let marca = "<script type=\"application/ld+json\">";
    let Some(i) = html.find(marca) else { return html.to_string() };
    let Some(f) = html[i..].find("</script>") else { return html.to_string() };
    let fin = i + f + "</script>".len();
    format!("{}{marca}\n  {json}\n  </script>{}", &html[..i], &html[fin..])
}

/// HTML servido para una ruta: JSON-LD siempre; si es la ficha de un VST web, además título, descripción,
/// canonical y OG propios para que el HTML inicial los lleve sin ejecutar JS.
#[must_use]
pub fn prerender_html(html: &str, site_url: &str, site_name: &str, ruta: &str) -> String {
    let url = site_url.trim_end_matches('/');
    let vst = ficha_vst(ruta);
    let mut out = sustituir_json_ld(html, &json_ld(url, site_name, vst));
    let Some(f) = vst else { return out };
    let titulo = format!("{} - {}", f.nombre, site_name);
    let canonica = format!("{url}/{}", f.slug);
    let descripcion = escapar_html(f.descripcion);
    out = sustituir_titulo(&out, &titulo);
    out = sustituir_etiqueta(&out, "<meta name=\"description\"", &format!("<meta name=\"description\" content=\"{descripcion}\" />"));
    out = sustituir_etiqueta(&out, "<meta property=\"og:title\"", &format!("<meta property=\"og:title\" content=\"{}\" />", escapar_html(&titulo)));
    out = sustituir_etiqueta(&out, "<meta property=\"og:description\"", &format!("<meta property=\"og:description\" content=\"{descripcion}\" />"));
    out = sustituir_etiqueta(&out, "<meta property=\"og:url\"", &format!("<meta property=\"og:url\" content=\"{}\" />", escapar_html(&canonica)));
    out = sustituir_etiqueta(&out, "<link rel=\"canonical\"", &format!("<link rel=\"canonical\" href=\"{}\" />", escapar_html(&canonica)));
    out
}

/// Ficha de un artículo para el HTML servido sin JS (el runtime la reemplaza al navegar).
pub struct FichaArticulo {
    pub titulo: String,
    pub slug: String,
    pub resumen: String,
    pub portada: Option<String>,
    pub publicado: String,
    pub cuerpo: String,
}

impl FichaArticulo {
    /// Arma la ficha desde la fila de `articles`: el cuerpo `TipTap` se reduce a texto plano por bloques.
    #[must_use]
    pub fn de_articulo(a: &crate::models::article::Article) -> Self {
        let publicado = a.published_at.unwrap_or(a.created_at).to_rfc3339();
        Self {
            titulo: a.title.clone(),
            slug: a.slug.clone(),
            resumen: a.excerpt.clone(),
            portada: a.cover_image.clone(),
            publicado,
            cuerpo: texto_tiptap(&a.content),
        }
    }
}

/// Recorre un documento `TipTap`: concatena los nodos `text` y cierra cada bloque con un salto de línea.
fn recoger_texto(nodo: &serde_json::Value, salida: &mut String) {
    let tipo = nodo.get("type").and_then(|t| t.as_str()).unwrap_or("");
    if tipo == "text" {
        if let Some(t) = nodo.get("text").and_then(|t| t.as_str()) {
            salida.push_str(t);
        }
        return;
    }
    if tipo == "hardBreak" {
        salida.push('\n');
        return;
    }
    if let Some(hijos) = nodo.get("content").and_then(|c| c.as_array()) {
        for hijo in hijos {
            recoger_texto(hijo, salida);
        }
    }
    if matches!(
        tipo,
        "paragraph" | "heading" | "listItem" | "blockquote" | "codeBlock" | "horizontalRule"
    ) && !salida.is_empty()
        && !salida.ends_with('\n')
    {
        salida.push('\n');
    }
}

/// Texto plano de un documento `TipTap`: una línea por bloque, sin líneas vacías.
#[must_use]
pub fn texto_tiptap(valor: &serde_json::Value) -> String {
    let mut bruto = String::new();
    recoger_texto(valor, &mut bruto);
    bruto
        .lines()
        .map(str::trim)
        .filter(|l| !l.is_empty())
        .collect::<Vec<_>>()
        .join("\n")
}

/// Slug de la ruta `/article/<slug>` (un solo segmento, sin barras extra).
#[must_use]
pub fn slug_de_articulo(ruta: &str) -> Option<&str> {
    let resto = ruta.strip_prefix("/article/")?;
    let slug = resto.trim_end_matches('/');
    if slug.is_empty() || slug.contains('/') {
        return None;
    }
    Some(slug)
}

fn imagen_absoluta(site_url: &str, portada: &str) -> String {
    if portada.starts_with("http://") || portada.starts_with("https://") {
        portada.to_string()
    } else {
        format!("{}/{}", site_url.trim_end_matches('/'), portada.trim_start_matches('/'))
    }
}

fn json_ld_articulo(site_url: &str, site_name: &str, art: &FichaArticulo) -> String {
    let url = site_url.trim_end_matches('/');
    let canonica = format!("{url}/article/{}", art.slug);
    let resumen = if art.resumen.trim().is_empty() {
        descripcion_defecto(site_name)
    } else {
        art.resumen.clone()
    };
    let mut nodo = serde_json::json!({
        "@type": "BlogPosting",
        "headline": art.titulo,
        "description": resumen,
        "url": canonica.clone(),
        "datePublished": art.publicado,
        "author": { "@type": "Person", "name": site_name },
        "publisher": { "@type": "Person", "name": site_name },
        "mainEntityOfPage": { "@type": "WebPage", "@id": canonica },
        "isPartOf": { "@id": format!("{url}/#website") },
    });
    if let Some(portada) = &art.portada {
        nodo["image"] = serde_json::Value::String(imagen_absoluta(site_url, portada));
    }
    let mut grafo = grafo_base(site_url, site_name);
    grafo.push(nodo);
    serde_json::json!({ "@context": "https://schema.org", "@graph": grafo }).to_string()
}

/// HTML servido para `/article/<slug>`: título, descripción, canonical, OG de artículo, JSON-LD
/// `BlogPosting` y el cuerpo en texto plano dentro de `#app` (el SPA lo reemplaza al arrancar).
pub fn prerender_articulo(html: &str, site_url: &str, site_name: &str, art: &FichaArticulo) -> String {
    let url = site_url.trim_end_matches('/');
    let titulo = format!("{} - {}", art.titulo, site_name);
    let canonica = format!("{url}/article/{}", art.slug);
    let resumen = if art.resumen.trim().is_empty() {
        descripcion_defecto(site_name)
    } else {
        art.resumen.clone()
    };
    let descripcion = escapar_html(&resumen);
    let mut out = sustituir_json_ld(html, &json_ld_articulo(url, site_name, art));
    out = sustituir_titulo(&out, &titulo);
    out = sustituir_etiqueta(&out, "<meta name=\"description\"", &format!("<meta name=\"description\" content=\"{descripcion}\" />"));
    out = sustituir_etiqueta(&out, "<meta property=\"og:title\"", &format!("<meta property=\"og:title\" content=\"{}\" />", escapar_html(&titulo)));
    out = sustituir_etiqueta(&out, "<meta property=\"og:description\"", &format!("<meta property=\"og:description\" content=\"{descripcion}\" />"));
    out = sustituir_etiqueta(&out, "<meta property=\"og:type\"", "<meta property=\"og:type\" content=\"article\" />");
    out = sustituir_etiqueta(&out, "<meta property=\"og:url\"", &format!("<meta property=\"og:url\" content=\"{}\" />", escapar_html(&canonica)));
    out = sustituir_etiqueta(&out, "<link rel=\"canonical\"", &format!("<link rel=\"canonical\" href=\"{}\" />", escapar_html(&canonica)));
    if let Some(portada) = &art.portada {
        let imagen = escapar_html(&imagen_absoluta(site_url, portada));
        out = sustituir_etiqueta(&out, "<meta property=\"og:image\"", &format!("<meta property=\"og:image\" content=\"{imagen}\" />"));
    }
    let parrafos = art
        .cuerpo
        .lines()
        .map(str::trim)
        .filter(|l| !l.is_empty())
        .fold(String::new(), |mut acc, l| {
            let _ = write!(acc, "<p>{}</p>", escapar_html(l));
            acc
        });
    let fecha = art.publicado.get(..10).unwrap_or(&art.publicado);
    let cuerpo = format!(
        "<div id=\"app\"><article class=\"articulo\"><h1 class=\"articulo-titulo\">{}</h1><time class=\"articulo-fecha\" datetime=\"{}\">{}</time><div class=\"articulo-contenido\">{}</div></article></div>",
        escapar_html(&art.titulo),
        escapar_html(&art.publicado),
        escapar_html(fecha),
        parrafos,
    );
    out.replace("<div id=\"app\"></div>", &cuerpo)
}

/// Un artículo inexistente en `/article/<slug>` no se indexa (el SPA pinta «no encontrada»).
#[must_use]
pub fn marcar_noindex(html: &str) -> String {
    sustituir_etiqueta(html, "<meta name=\"robots\"", "<meta name=\"robots\" content=\"noindex, follow\" />")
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
        stripe_publishable_key: None,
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
    fn prerender_da_meta_y_json_ld_al_vst_y_conserva_la_portada() {
        let html = "<title>__SITE_NAME__</title><meta name=\"description\" content=\"__SITE_NAME__ - escritorio\" /><meta property=\"og:title\" content=\"__SITE_NAME__ - escritorio\" /><meta property=\"og:description\" content=\"escritorio\" /><meta property=\"og:url\" content=\"__SITE_URL__/\" /><link rel=\"canonical\" href=\"__SITE_URL__/\" /><script type=\"application/ld+json\">{\"@type\":\"WebSite\"}</script>";
        let pulso = prerender_html(html, "https://ejemplo.test/", "MarcaTest", "/pulso");
        assert!(pulso.contains("<title>Pulso - MarcaTest</title>"), "{pulso}");
        assert!(pulso.contains("content=\"Secuenciador y sampler de Wandorius\""), "{pulso}");
        assert!(pulso.contains("href=\"https://ejemplo.test/pulso\""), "{pulso}");
        assert!(pulso.contains("\"@type\":\"SoftwareApplication\""), "{pulso}");
        assert!(pulso.contains("\"@type\":\"Organization\""), "{pulso}");
        assert!(!pulso.contains("\"@type\":\"WebSite\"}"), "{pulso}");
        let portada = prerender_html(html, "https://ejemplo.test/", "MarcaTest", "/");
        assert!(portada.contains("<title>__SITE_NAME__</title>"), "{portada}");
        assert!(portada.contains("\"@type\":\"WebSite\""), "{portada}");
        assert!(portada.contains("\"@type\":\"Organization\""), "{portada}");
        assert!(!portada.contains("SoftwareApplication"), "{portada}");
    }

    #[test]
    fn sitemap_lista_rutas_publicas_vst_y_escapa_slugs() {
        let fecha = chrono::DateTime::parse_from_rfc3339("2026-12-27T10:00:00Z")
            .expect("fecha")
            .with_timezone(&chrono::Utc);
        let articulos = vec![("mi-post".to_string(), fecha), ("a&b<c".to_string(), fecha)];
        let xml = sitemap_xml("https://ejemplo.test", &articulos, &[], &[]);
        for ruta in [
            "/", "/about", "/gallery", "/projects", "/store", "/replica", "/gramo", "/separador", "/pulso",
        ] {
            assert!(xml.contains(&format!("<loc>https://ejemplo.test{ruta}</loc>")), "{ruta}: {xml}");
        }
        assert!(xml.contains("<loc>https://ejemplo.test/article/mi-post</loc>"), "{xml}");
        assert!(xml.contains("<lastmod>2026-12-27</lastmod>"), "{xml}");
        assert!(xml.contains("<loc>https://ejemplo.test/article/a&amp;b&lt;c</loc>"), "{xml}");
    }

    #[test]
    fn sitemap_excluye_paginas_privadas_y_plugins_hidden() {
        let xml = sitemap_xml(
            "https://ejemplo.test",
            &[],
            &["/about".to_string()],
            &["pulso".to_string()],
        );
        assert!(!xml.contains("<loc>https://ejemplo.test/about</loc>"), "{xml}");
        assert!(!xml.contains("<loc>https://ejemplo.test/pulso</loc>"), "{xml}");
        assert!(xml.contains("<loc>https://ejemplo.test/gallery</loc>"), "{xml}");
        assert!(xml.contains("<loc>https://ejemplo.test/gramo</loc>"), "{xml}");
    }

    #[test]
    fn texto_tiptap_une_bloques_y_separa_parrafos() {
        let doc = serde_json::json!({
            "type": "doc",
            "content": [
                { "type": "heading", "attrs": { "level": 2 }, "content": [{ "type": "text", "text": "Título" }] },
                { "type": "paragraph", "content": [
                    { "type": "text", "text": "Hola " },
                    { "type": "text", "text": "mundo", "marks": [{ "type": "bold" }] },
                    { "type": "hardBreak" },
                    { "type": "text", "text": "segunda línea" }
                ] },
                { "type": "bulletList", "content": [
                    { "type": "listItem", "content": [{ "type": "paragraph", "content": [{ "type": "text", "text": "uno" }] }] },
                    { "type": "listItem", "content": [{ "type": "paragraph", "content": [{ "type": "text", "text": "dos" }] }] }
                ] }
            ]
        });
        assert_eq!(texto_tiptap(&doc), "Título\nHola mundo\nsegunda línea\nuno\ndos");
        assert_eq!(texto_tiptap(&serde_json::json!({})), "");
    }

    #[test]
    fn prerender_articulo_da_meta_json_ld_y_cuerpo_sin_js() {
        let html = "<title>__SITE_NAME__</title><meta name=\"description\" content=\"__SITE_NAME__ - escritorio\" /><meta property=\"og:title\" content=\"__SITE_NAME__ - escritorio\" /><meta property=\"og:description\" content=\"escritorio\" /><meta property=\"og:type\" content=\"website\" /><meta property=\"og:url\" content=\"__SITE_URL__/\" /><meta property=\"og:image\" content=\"__SITE_URL__/og-default.jpg\" /><meta name=\"robots\" content=\"index, follow\" /><link rel=\"canonical\" href=\"__SITE_URL__/\" /><script type=\"application/ld+json\">{\"@type\":\"WebSite\"}</script><body><div id=\"app\"></div></body>";
        let art = FichaArticulo {
            titulo: "Mi <post> & más".to_string(),
            slug: "mi-post".to_string(),
            resumen: "Resumen \"corto\"".to_string(),
            portada: Some("/uploads/portada.jpg".to_string()),
            publicado: "2026-12-27T10:00:00+00:00".to_string(),
            cuerpo: "Primer párrafo\nSegundo <párrafo>".to_string(),
        };
        let out = prerender_articulo(html, "https://ejemplo.test/", "MarcaTest", &art);
        assert!(out.contains("<title>Mi &lt;post&gt; &amp; más - MarcaTest</title>"), "{out}");
        assert!(out.contains("content=\"Resumen &quot;corto&quot;\""), "{out}");
        assert!(out.contains("<meta property=\"og:type\" content=\"article\" />"), "{out}");
        assert!(out.contains("<meta property=\"og:url\" content=\"https://ejemplo.test/article/mi-post\" />"), "{out}");
        assert!(out.contains("<meta property=\"og:image\" content=\"https://ejemplo.test/uploads/portada.jpg\" />"), "{out}");
        assert!(out.contains("<link rel=\"canonical\" href=\"https://ejemplo.test/article/mi-post\" />"), "{out}");
        assert!(out.contains("\"@type\":\"BlogPosting\""), "{out}");
        assert!(out.contains("\"headline\":\"Mi <post> & más\""), "{out}");
        assert!(out.contains("\"datePublished\":\"2026-12-27T10:00:00+00:00\""), "{out}");
        assert!(out.contains("<div id=\"app\"><article class=\"articulo\"><h1 class=\"articulo-titulo\">Mi &lt;post&gt; &amp; más</h1>"), "{out}");
        assert!(out.contains("<p>Primer párrafo</p><p>Segundo &lt;párrafo&gt;</p>"), "{out}");
        assert!(out.contains("datetime=\"2026-12-27T10:00:00+00:00\">2026-12-27</time>"), "{out}");
        assert!(!out.contains("<div id=\"app\"></div>"), "{out}");
    }

    #[test]
    fn slug_de_articulo_solo_acepta_un_segmento() {
        assert_eq!(slug_de_articulo("/article/mi-post"), Some("mi-post"));
        assert_eq!(slug_de_articulo("/article/mi-post/"), Some("mi-post"));
        assert_eq!(slug_de_articulo("/article/"), None);
        assert_eq!(slug_de_articulo("/article/a/b"), None);
        assert_eq!(slug_de_articulo("/pulso"), None);
        assert_eq!(slug_de_articulo("/"), None);
    }

    #[test]
    fn marcar_noindex_cambia_la_meta_de_robots() {
        let html = "<meta name=\"robots\" content=\"index, follow\" /><title>x</title>";
        let out = marcar_noindex(html);
        assert!(out.contains("<meta name=\"robots\" content=\"noindex, follow\" />"), "{out}");
        assert!(!out.contains("content=\"index, follow\""), "{out}");
    }
}
