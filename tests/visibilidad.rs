//! VIS-2026-12-28: modo visibilidad (site_visibility, medios, plugins, SEO).
//! Necesita DATABASE_URL (sentinela test-archivo visibilidad).

mod common;
use common::*;

use axum::http::StatusCode;
use glory_backend::models::media::CreateMediaRequest;
use glory_backend::services::media_svc::MediaService;
use glory_backend::AppState;
use serde_json::{json, Value};
use tower::ServiceExt;
use uuid::Uuid;

async fn estado() -> AppState {
    let state = test_state().await;
    sqlx::migrate!()
        .run(&state.pool)
        .await
        .expect("las migraciones deben aplicar limpias");
    state
}

async fn admin(state: &AppState) -> (String, String) {
    let (id, _email) = create_user(state, "admin", "vis").await;
    session(state, id).await
}

async fn pedir_json(
    router: &axum::Router,
    method: &str,
    path: &str,
    sesion: Option<(&str, &str)>,
    cuerpo: Option<Value>,
) -> (StatusCode, Value) {
    let request = match sesion {
        Some((token, csrf)) => admin_request(method, path, token, csrf, Some(csrf), cuerpo),
        None => public_request(method, path, cuerpo),
    };
    let response = router.clone().oneshot(request).await.expect("respuesta");
    let status = response.status();
    let value = body_json(response).await;
    (status, value)
}

#[tokio::test]
async fn site_visibility_admin_publico_y_sitemap() {
    let state = estado().await;
    let router = production_router(&state);
    let (token, csrf) = admin(&state).await;

    // Sin sesion no hay catalogo admin.
    let (status, _) = pedir_json(&router, "GET", "/api/admin/visibility", None, None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);

    // Ocultar la tienda del aside se refleja en /api/visibility y en el catalogo.
    let (status, _) = pedir_json(
        &router, "PATCH", "/api/admin/visibility", Some((&token, &csrf)),
        Some(json!({ "scope": "aside", "key": "tienda", "is_public": false })),
    ).await;
    assert_eq!(status, StatusCode::OK);
    let (_, ocultas) = pedir_json(&router, "GET", "/api/visibility", None, None).await;
    assert!(ocultas["aside"].as_array().is_some_and(|a| a.iter().any(|v| v == "tienda")), "{ocultas}");

    let (status, catalogo) = pedir_json(&router, "GET", "/api/admin/visibility", Some((&token, &csrf)), None).await;
    assert_eq!(status, StatusCode::OK);
    let items = catalogo["items"].as_array().expect("items");
    let aside = items.iter().find(|i| i["kind"] == "aside" && i["key"] == "tienda").expect("aside tienda");
    assert_eq!(aside["estado"], "privado");
    assert_eq!(aside["es_publico"], false);
    let admin_app = items.iter().find(|i| i["kind"] == "app" && i["key"] == "admin").expect("app admin");
    assert_eq!(admin_app["estado"], "solo_admin");
    assert_eq!(admin_app["actions"].as_array().map_or(1, Vec::len), 0);

    // Una app administrativa no se puede publicar.
    let (status, _) = pedir_json(
        &router, "PATCH", "/api/admin/visibility", Some((&token, &csrf)),
        Some(json!({ "scope": "app", "key": "admin", "is_public": true })),
    ).await;
    assert_eq!(status, StatusCode::BAD_REQUEST);

    // Clave desconocida rechazada.
    let (status, _) = pedir_json(
        &router, "PATCH", "/api/admin/visibility", Some((&token, &csrf)),
        Some(json!({ "scope": "aside", "key": "no-existe", "is_public": false })),
    ).await;
    assert_eq!(status, StatusCode::BAD_REQUEST);

    // Pagina privada fuera del sitemap.
    let (status, _) = pedir_json(
        &router, "PATCH", "/api/admin/visibility", Some((&token, &csrf)),
        Some(json!({ "scope": "page", "key": "/about", "is_public": false })),
    ).await;
    assert_eq!(status, StatusCode::OK);
    let response = router.clone().oneshot(public_request("GET", "/sitemap.xml", None)).await.expect("sitemap");
    assert_eq!(response.status(), StatusCode::OK);
    let xml = String::from_utf8_lossy(&body_bytes(response).await).to_string();
    assert!(!xml.contains("<loc>http://localhost:3000/about</loc>"), "{xml}");
    assert!(xml.contains("<loc>http://localhost:3000/gallery</loc>"), "{xml}");

    // Restaurar (siempre, tambien si algo falla arriba).
    for (scope, key) in [("page", "/about"), ("aside", "tienda")] {
        let (status, _) = pedir_json(
            &router, "PATCH", "/api/admin/visibility", Some((&token, &csrf)),
            Some(json!({ "scope": scope, "key": key, "is_public": true })),
        ).await;
        assert_eq!(status, StatusCode::OK);
    }
    let (_, ocultas) = pedir_json(&router, "GET", "/api/visibility", None, None).await;
    assert!(!ocultas["aside"].as_array().is_some_and(|a| a.iter().any(|v| v == "tienda")), "{ocultas}");
}

#[tokio::test]
async fn media_privado_sale_de_lista_y_preview_da_404() {
    let state = estado().await;
    let router = production_router(&state);
    let (token, csrf) = admin(&state).await;
    let id = Uuid::new_v4();
    let media = MediaService::create(
        &state.pool,
        CreateMediaRequest {
            article_id: None,
            file_path: format!("/uploads/vis-{id}.png"),
            file_type: "image/png".to_string(),
            file_size: 10,
            alt_text: "visibilidad prueba".to_string(),
        },
    )
    .await
    .expect("crear media de prueba");
    let url = format!("/api/media/{}/preview", media.id);

    let (_, lista) = pedir_json(&router, "GET", "/api/media", None, None).await;
    assert!(lista.as_array().is_some_and(|a| a.iter().any(|m| m["url"] == url)), "media publico antes");

    let (status, cuerpo) = pedir_json(
        &router, "PATCH", &format!("/api/admin/media/{}/visibility", media.id),
        Some((&token, &csrf)), Some(json!({ "public": false })),
    ).await;
    assert_eq!(status, StatusCode::OK, "{cuerpo}");
    assert_eq!(cuerpo["visibility"], "private");

    let (_, lista) = pedir_json(&router, "GET", "/api/media", None, None).await;
    assert!(!lista.as_array().is_some_and(|a| a.iter().any(|m| m["url"] == url)), "media privado fuera de la lista");
    let response = router.clone().oneshot(public_request("GET", &url, None)).await.expect("preview");
    assert_eq!(response.status(), StatusCode::NOT_FOUND);

    // Limpieza real de la fila de prueba.
    // sentinela-ok(sqlx-query-sin-macro-rs): sqlx 0.8 sin feature macros en tests
    sqlx::query("DELETE FROM media WHERE id = $1").bind(media.id).execute(&state.pool).await.expect("limpiar media");
    // sentinela-ok(sqlx-query-sin-macro-rs): sqlx 0.8 sin feature macros en tests
    sqlx::query("DELETE FROM resources WHERE id = $1").bind(media.id).execute(&state.pool).await.expect("limpiar resource");
}

#[tokio::test]
async fn plugin_hidden_sale_del_catalogo_sin_tocar_updater() {
    let state = estado().await;
    let router = production_router(&state);
    let (token, csrf) = admin(&state).await;

    let (status, catalogo) = pedir_json(&router, "GET", "/api/admin/plugins", Some((&token, &csrf)), None).await;
    assert_eq!(status, StatusCode::OK);
    let plugins = catalogo["plugins"].as_array().expect("plugins");
    let original = plugins
        .iter()
        .find(|p| p["slug"] == "gramo")
        .and_then(|p| p["status"].as_str())
        .unwrap_or("available")
        .to_string();
    assert!(plugins.iter().any(|p| p["slug"] == "gramo"), "catalogo admin incluye gramo");

    let updater_path = "/api/releases/latest?plugin=gramo&os=win-x64";
    let antes = router.clone().oneshot(public_request("GET", updater_path, None)).await.expect("updater").status();

    let (status, _) = pedir_json(
        &router, "PATCH", "/api/admin/plugins/gramo/status", Some((&token, &csrf)),
        Some(json!({ "status": "hidden" })),
    ).await;
    assert_eq!(status, StatusCode::OK);

    let (_, publicos) = pedir_json(&router, "GET", "/api/plugins", None, None).await;
    assert!(!publicos["plugins"].as_array().is_some_and(|a| a.iter().any(|p| p["slug"] == "gramo")), "gramo oculto en catalogo publico");
    let (_, ocultas) = pedir_json(&router, "GET", "/api/visibility", None, None).await;
    assert!(ocultas["plugins"].as_array().is_some_and(|a| a.iter().any(|v| v == "gramo")), "{ocultas}");
    let despues = router.clone().oneshot(public_request("GET", updater_path, None)).await.expect("updater").status();
    assert_eq!(antes, despues, "ocultar no cambia la respuesta del updater");

    // Estado invalido rechazado.
    let (status, _) = pedir_json(
        &router, "PATCH", "/api/admin/plugins/gramo/status", Some((&token, &csrf)),
        Some(json!({ "status": "raro" })),
    ).await;
    assert_eq!(status, StatusCode::BAD_REQUEST);

    // Restaurar estado original.
    let (status, _) = pedir_json(
        &router, "PATCH", "/api/admin/plugins/gramo/status", Some((&token, &csrf)),
        Some(json!({ "status": original })),
    ).await;
    assert_eq!(status, StatusCode::OK);
}
