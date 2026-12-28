//! Ficha y prerender de `/article/<slug>`: meta, JSON-LD `BlogPosting` y cuerpo en texto plano.

use std::fmt::Write as _;

use super::{
    descripcion_defecto, escapar_html, grafo_base, sustituir_etiqueta, sustituir_json_ld,
    sustituir_titulo,
};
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
