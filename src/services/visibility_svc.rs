// VIS-2026-12-28: visibilidad administrable (modo visibilidad).
// Cada tipo conserva su autoridad (articles.status, projects.is_visible,
// products.is_active, resources.visibility, plugins.status); aqui viven solo
// las claves estaticas de apps/aside/paginas (site_visibility) y el catalogo
// agregado que consume el frontend.

use std::collections::HashMap;

use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use utoipa::ToSchema;

use crate::errors::AppError;

/// Clave estatica del registro canonico. toggleable = false significa solo admin fija.
#[derive(Debug, Clone, Copy)]
pub struct ClaveRegistro {
    pub scope: &'static str,
    pub key: &'static str,
    pub title: &'static str,
    pub toggleable: bool,
    pub href: Option<&'static str>,
}

/// Registro canonico (espejo en frontend/src/features/visibility/registro.ts).
pub const REGISTRO: &[ClaveRegistro] = &[
    // Apps con requires public: se pueden hacer privadas.
    ClaveRegistro { scope: "app", key: "replica", title: "Réplica", toggleable: true, href: Some("/replica") },
    ClaveRegistro { scope: "app", key: "gramo", title: "Gramo", toggleable: true, href: Some("/gramo") },
    ClaveRegistro { scope: "app", key: "separador", title: "Separador", toggleable: true, href: Some("/separador") },
    ClaveRegistro { scope: "app", key: "pulso", title: "Pulso", toggleable: true, href: Some("/pulso") },
    ClaveRegistro { scope: "app", key: "task", title: "Task", toggleable: true, href: Some("/task") },
    ClaveRegistro { scope: "app", key: "navegador", title: "Navegador", toggleable: true, href: Some("/navegador") },
    // Terminal publica por defecto (TERM-VIS-2026-12-29): corre local en el
    // navegador; el relay LLM sigue exigiendo admin en servidor.
    ClaveRegistro { scope: "app", key: "terminal-linux", title: "Terminal", toggleable: true, href: Some("/terminal") },
    ClaveRegistro { scope: "app", key: "icon-editor", title: "Editor de iconos", toggleable: true, href: Some("/icon-editor") },
    // Apps administrativas: fijas como solo admin, sin toggle.
    ClaveRegistro { scope: "app", key: "settings", title: "Configuración", toggleable: false, href: None },
    ClaveRegistro { scope: "app", key: "admin", title: "Admin", toggleable: false, href: None },
    ClaveRegistro { scope: "app", key: "media-library", title: "Biblioteca de media", toggleable: false, href: None },
    ClaveRegistro { scope: "app", key: "analytics", title: "Estadísticas", toggleable: false, href: Some("/analytics") },
    // Enlaces fijos y grupos del aside.
    ClaveRegistro { scope: "aside", key: "vst-todos", title: "Todos los VST", toggleable: true, href: Some("/vst") },
    ClaveRegistro { scope: "aside", key: "tienda", title: "Tienda", toggleable: true, href: Some("/store") },
    ClaveRegistro { scope: "aside", key: "about", title: "About", toggleable: true, href: Some("/about") },
    ClaveRegistro { scope: "aside", key: "correo", title: "Correo", toggleable: true, href: None },
    ClaveRegistro { scope: "aside", key: "grupo-music", title: "Música", toggleable: true, href: None },
    ClaveRegistro { scope: "aside", key: "grupo-programming", title: "Programación", toggleable: true, href: None },
    ClaveRegistro { scope: "aside", key: "grupo-art", title: "Arte", toggleable: true, href: None },
    ClaveRegistro { scope: "aside", key: "grupo-blog", title: "Blog", toggleable: true, href: None },
    // Paginas publicas.
    ClaveRegistro { scope: "page", key: "/", title: "Inicio", toggleable: true, href: Some("/") },
    ClaveRegistro { scope: "page", key: "/vst", title: "Todos los VST", toggleable: true, href: Some("/vst") },
    ClaveRegistro { scope: "page", key: "/store", title: "Tienda", toggleable: true, href: Some("/store") },
    ClaveRegistro { scope: "page", key: "/projects", title: "Proyectos", toggleable: true, href: Some("/projects") },
    ClaveRegistro { scope: "page", key: "/gallery", title: "Galería", toggleable: true, href: Some("/gallery") },
    ClaveRegistro { scope: "page", key: "/about", title: "About", toggleable: true, href: Some("/about") },
];

/// Busca una clave registrada para su scope.
#[must_use]
pub fn clave_registrada(scope: &str, key: &str) -> Option<&'static ClaveRegistro> {
    REGISTRO.iter().find(|c| c.scope == scope && c.key == key)
}

/// Claves ocultas que necesita el frontend publico (sin datos internos).
#[derive(Debug, Clone, Default, Serialize, Deserialize, ToSchema)]
pub struct OcultasPublicas {
    /// Apps del OS con visibilidad privada (site_visibility).
    pub apps: Vec<String>,
    /// Enlaces fijos y grupos del aside privados.
    pub aside: Vec<String>,
    /// Paginas privadas (rutas).
    pub pages: Vec<String>,
    /// Plugins con status hidden (para ocultar su app/ruta en el OS).
    pub plugins: Vec<String>,
}

/// GET /api/visibility: solo claves ocultas (nunca contenido privado).
pub async fn ocultas(pool: &PgPool) -> Result<OcultasPublicas, sqlx::Error> {
    // sentinela-ok(sqlx-query-sin-macro-rs): sqlx 0.8 sin feature macros ni BD en compile-time
    let filas: Vec<(String, String)> = sqlx::query_as(
        "SELECT scope, key FROM site_visibility WHERE NOT is_public ORDER BY scope, key",
    )
    .fetch_all(pool)
    .await?;
    // sentinela-ok(sqlx-query-sin-macro-rs): sqlx 0.8 sin feature macros ni BD en compile-time
    let plugins: Vec<String> = sqlx::query_scalar(
        "SELECT slug FROM plugins WHERE status = 'hidden' ORDER BY sort_order, slug",
    )
    .fetch_all(pool)
    .await?;
    let mut ocultas = OcultasPublicas { plugins, ..OcultasPublicas::default() };
    for (scope, key) in filas {
        match scope.as_str() {
            "app" => ocultas.apps.push(key),
            "aside" => ocultas.aside.push(key),
            "page" => ocultas.pages.push(key),
            _ => {}
        }
    }
    Ok(ocultas)
}

/// Indica si una clave estatica (app/aside/page) esta oculta.
pub async fn esta_oculta(pool: &PgPool, scope: &str, key: &str) -> Result<bool, sqlx::Error> {
    // sentinela-ok(sqlx-query-sin-macro-rs): sqlx 0.8 sin feature macros ni BD en compile-time
    let oculta: bool = sqlx::query_scalar(
        "SELECT EXISTS(SELECT 1 FROM site_visibility WHERE scope = $1 AND key = $2 AND NOT is_public)",
    )
    .bind(scope)
    .bind(key)
    .fetch_one(pool)
    .await?;
    Ok(oculta)
}

/// Guarda una desviacion: is_public = true borra la fila (vuelve al defecto).
pub async fn fijar(
    pool: &PgPool,
    scope: &str,
    key: &str,
    is_public: bool,
) -> Result<(), sqlx::Error> {
    if is_public {
    // sentinela-ok(sqlx-query-sin-macro-rs): sqlx 0.8 sin feature macros ni BD en compile-time
        sqlx::query("DELETE FROM site_visibility WHERE scope = $1 AND key = $2")
            .bind(scope)
            .bind(key)
            .execute(pool)
            .await?;
        return Ok(());
    }
    // sentinela-ok(sqlx-query-sin-macro-rs): sqlx 0.8 sin feature macros ni BD en compile-time
    sqlx::query(
        "INSERT INTO site_visibility (scope, key, is_public, updated_at)
         VALUES ($1, $2, FALSE, NOW())
         ON CONFLICT (scope, key) DO UPDATE SET is_public = FALSE, updated_at = NOW()",
    )
    .bind(scope)
    .bind(key)
    .execute(pool)
    .await?;
    Ok(())
}

/// Item agregado del catalogo del modo visibilidad.
#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct ItemVisibilidad {
    /// article | project | product | media | plugin | app | aside | page
    pub kind: String,
    pub key: String,
    pub title: String,
    /// Solo true si el visitante puede verlo hoy.
    pub es_publico: bool,
    /// publico | privado | solo_admin
    pub estado: String,
    /// Autoridad del estado (campo o tabla).
    pub source: String,
    /// Acciones disponibles: hacer-publico / hacer-privado (vacio = fijo).
    pub actions: Vec<String>,
    pub href: Option<String>,
}

/// Totales del catalogo.
#[derive(Debug, Clone, Default, Serialize, ToSchema)]
pub struct TotalesVisibilidad {
    pub total: usize,
    pub publicos: usize,
    pub privados: usize,
    pub solo_admin: usize,
}

/// Respuesta de GET /api/admin/visibility.
#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct CatalogoVisibilidad {
    pub items: Vec<ItemVisibilidad>,
    pub totales: TotalesVisibilidad,
}

/// Cuerpo de PATCH /api/admin/visibility.
#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct CambioVisibilidadRequest {
    pub scope: String,
    pub key: String,
    pub is_public: bool,
}

/// Respuesta de PATCH /api/admin/visibility.
#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct CambioVisibilidadResponse {
    pub scope: String,
    pub key: String,
    pub is_public: bool,
    pub estado: String,
}

fn item_toggle(
    kind: &str,
    key: String,
    title: String,
    es_publico: bool,
    source: &str,
    href: Option<String>,
) -> ItemVisibilidad {
    let (estado, actions) = if es_publico {
        ("publico", vec!["hacer-privado".to_string()])
    } else {
        ("privado", vec!["hacer-publico".to_string()])
    };
    ItemVisibilidad {
        kind: kind.to_string(),
        key,
        title,
        es_publico,
        estado: estado.to_string(),
        source: source.to_string(),
        actions,
        href,
    }
}

/// Catalogo agregado (solo admin). Incluye privados y borradores, nunca papelera.
pub async fn catalogo_admin(pool: &PgPool) -> Result<CatalogoVisibilidad, AppError> {
    let mut items: Vec<ItemVisibilidad> = Vec::new();
    items.extend(catalogo_articulos(pool).await?);
    items.extend(catalogo_proyectos(pool).await?);
    items.extend(catalogo_productos(pool).await?);
    items.extend(catalogo_medios(pool).await?);
    items.extend(catalogo_plugins(pool).await?);
    items.extend(catalogo_sitio(pool).await?);
    let mut totales = TotalesVisibilidad::default();
    for item in &items {
        totales.total += 1;
        match item.estado.as_str() {
            "publico" => totales.publicos += 1,
            "privado" => totales.privados += 1,
            _ => totales.solo_admin += 1,
        }
    }
    Ok(CatalogoVisibilidad { items, totales })
}

async fn catalogo_articulos(pool: &PgPool) -> Result<Vec<ItemVisibilidad>, sqlx::Error> {
    // sentinela-ok(sqlx-query-sin-macro-rs): sqlx 0.8 sin feature macros ni BD en compile-time
    let filas: Vec<(uuid::Uuid, String, String, String)> = sqlx::query_as(
        "SELECT id, title, status, slug FROM articles
          WHERE trashed = FALSE
          ORDER BY COALESCE(published_at, updated_at) DESC LIMIT 300",
    )
    .fetch_all(pool)
    .await?;
    Ok(filas
        .into_iter()
        .map(|(id, title, status, slug)| {
            item_toggle(
                "article",
                id.to_string(),
                title,
                status == "published",
                "articles.status",
                Some(format!("/article/{slug}")),
            )
        })
        .collect())
}

async fn catalogo_proyectos(pool: &PgPool) -> Result<Vec<ItemVisibilidad>, sqlx::Error> {
    // sentinela-ok(sqlx-query-sin-macro-rs): sqlx 0.8 sin feature macros ni BD en compile-time
    let filas: Vec<(uuid::Uuid, String, bool)> = sqlx::query_as(
        "SELECT id, title, is_visible FROM projects ORDER BY sort_order, created_at DESC LIMIT 300",
    )
    .fetch_all(pool)
    .await?;
    Ok(filas
        .into_iter()
        .map(|(id, title, es_publico)| {
            item_toggle("project", id.to_string(), title, es_publico, "projects.is_visible", Some("/projects".to_string()))
        })
        .collect())
}

async fn catalogo_productos(pool: &PgPool) -> Result<Vec<ItemVisibilidad>, sqlx::Error> {
    // sentinela-ok(sqlx-query-sin-macro-rs): sqlx 0.8 sin feature macros ni BD en compile-time
    let filas: Vec<(uuid::Uuid, String, bool)> = sqlx::query_as(
        "SELECT id, name, is_active FROM products ORDER BY created_at DESC LIMIT 300",
    )
    .fetch_all(pool)
    .await?;
    Ok(filas
        .into_iter()
        .map(|(id, name, es_publico)| {
            item_toggle("product", id.to_string(), name, es_publico, "products.is_active", Some("/store".to_string()))
        })
        .collect())
}

async fn catalogo_medios(pool: &PgPool) -> Result<Vec<ItemVisibilidad>, sqlx::Error> {
    // sentinela-ok(sqlx-query-sin-macro-rs): sqlx 0.8 sin feature macros ni BD en compile-time
    let filas: Vec<(uuid::Uuid, String, String, String)> = sqlx::query_as(
        "SELECT m.id, COALESCE(NULLIF(m.alt_text, ''), m.file_path), r.visibility::text, m.asset_state::text
           FROM media m
           JOIN resources r ON r.id = m.id
          WHERE r.lifecycle = 'active'
          ORDER BY m.created_at DESC LIMIT 300",
    )
    .fetch_all(pool)
    .await?;
    Ok(filas
        .into_iter()
        .map(|(id, title, visibilidad, asset)| {
            let es_publico = visibilidad == "public" && asset == "clean";
            item_toggle("media", id.to_string(), title, es_publico, "resources.visibility", Some("/gallery".to_string()))
        })
        .collect())
}

async fn catalogo_plugins(pool: &PgPool) -> Result<Vec<ItemVisibilidad>, sqlx::Error> {
    // sentinela-ok(sqlx-query-sin-macro-rs): sqlx 0.8 sin feature macros ni BD en compile-time
    let filas: Vec<(String, String, String)> = sqlx::query_as(
        "SELECT slug, name, status FROM plugins ORDER BY sort_order, slug",
    )
    .fetch_all(pool)
    .await?;
    Ok(filas
        .into_iter()
        .map(|(slug, name, status)| {
            item_toggle("plugin", slug.clone(), name, status != "hidden", "plugins.status", Some(format!("/{slug}")))
        })
        .collect())
}

async fn catalogo_sitio(pool: &PgPool) -> Result<Vec<ItemVisibilidad>, sqlx::Error> {
    // sentinela-ok(sqlx-query-sin-macro-rs): sqlx 0.8 sin feature macros ni BD en compile-time
    let ocultas: HashMap<(String, String), bool> = sqlx::query_as::<_, (String, String)>(
        "SELECT scope, key FROM site_visibility WHERE NOT is_public",
    )
    .fetch_all(pool)
    .await?
    .into_iter()
    .map(|(scope, key)| ((scope, key), false))
    .collect();
    let mut items = Vec::new();
    for clave in REGISTRO {
        let visible = !ocultas.contains_key(&(clave.scope.to_string(), clave.key.to_string()));
        if !clave.toggleable {
            items.push(ItemVisibilidad {
                kind: clave.scope.to_string(),
                key: clave.key.to_string(),
                title: clave.title.to_string(),
                es_publico: false,
                estado: "solo_admin".to_string(),
                source: "site_visibility".to_string(),
                actions: Vec::new(),
                href: clave.href.map(str::to_string),
            });
            continue;
        }
        items.push(item_toggle(
            clave.scope,
            clave.key.to_string(),
            clave.title.to_string(),
            visible,
            "site_visibility",
            clave.href.map(str::to_string),
        ));
    }
    Ok(items)
}

/// Ruta SPA oculta para visitantes (pagina privada o VST con plugin hidden).
pub async fn ruta_oculta(pool: &PgPool, ruta: &str) -> bool {
    let limpia = if ruta == "/" { "/" } else { ruta.trim_end_matches('/') };
    if clave_registrada("page", limpia).is_some() {
        return esta_oculta(pool, "page", limpia).await.unwrap_or(false);
    }
    // App cuya ruta publica difiere de su clave (p. ej. /terminal ->
    // terminal-linux): si esta privada en el modo visibilidad, no indexar.
    if let Some(clave) = REGISTRO.iter().find(|c| c.scope == "app" && c.href == Some(limpia)) {
        if esta_oculta(pool, "app", clave.key).await.unwrap_or(false) {
            return true;
        }
    }
    let Some(slug) = limpia.strip_prefix('/').filter(|s| !s.contains('/')) else {
        return false;
    };
    if clave_registrada("app", slug).is_none() {
        return false;
    }
    sqlx::query_scalar::<_, bool>(
        "SELECT EXISTS(SELECT 1 FROM plugins WHERE slug = $1 AND status = 'hidden')",
    )
    .bind(slug)
    .fetch_one(pool)
    .await
    .unwrap_or(false)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashSet;

    #[test]
    fn registro_sin_claves_duplicadas_y_con_scopes_validos() {
        let mut vistas = HashSet::new();
        for clave in REGISTRO {
            assert!(
                matches!(clave.scope, "app" | "aside" | "page"),
                "scope invalido: {}",
                clave.scope
            );
            assert!(!clave.key.is_empty());
            assert!(
                vistas.insert((clave.scope, clave.key)),
                "clave duplicada: {} {}",
                clave.scope,
                clave.key
            );
        }
    }

    #[test]
    fn apps_administrativas_no_son_toggleables() {
        for app in ["settings", "admin", "media-library", "analytics"] {
            let clave = clave_registrada("app", app).expect("app registrada");
            assert!(!clave.toggleable, "{app} no debe poder publicarse");
        }
        for app in ["replica", "gramo", "separador", "pulso", "task", "navegador", "icon-editor", "terminal-linux"] {
            let clave = clave_registrada("app", app).expect("app registrada");
            assert!(clave.toggleable, "{app} debe ser toggleable");
        }
    }

    #[test]
    fn paginas_y_aside_tienen_las_claves_del_contrato() {
        for page in ["/", "/vst", "/store", "/projects", "/gallery", "/about"] {
            assert!(clave_registrada("page", page).is_some(), "pagina {page}");
        }
        for key in [
            "vst-todos", "tienda", "about", "correo",
            "grupo-music", "grupo-programming", "grupo-art", "grupo-blog",
        ] {
            assert!(clave_registrada("aside", key).is_some(), "aside {key}");
        }
    }
}
