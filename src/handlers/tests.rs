use super::*;
use crate::config::AppConfig;
use axum::http::StatusCode;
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
    assert_eq!(r.headers().get("cross-origin-opener-policy").and_then(|v| v.to_str().ok()), Some("same-origin"));
    assert_eq!(r.headers().get("cross-origin-resource-policy").and_then(|v| v.to_str().ok()), Some("same-origin"));
    let cuerpo = axum::body::to_bytes(r.into_body(), 64 * 1024).await.expect("cuerpo");
    let texto = String::from_utf8_lossy(&cuerpo);
    assert!(texto.contains("MarcaTest"), "{texto}");
    assert!(texto.contains("https://ejemplo.test/"), "{texto}");
    assert!(!texto.contains("__SITE_URL__"), "{texto}");
    assert!(!texto.contains("__CSP_NONCE__"), "{texto}");

    assert_eq!(get(&router, "/no-existe-xyz").await.status(), StatusCode::NOT_FOUND);

    let r = get(&router, "/api/site").await;
    assert_eq!(r.status(), StatusCode::OK);
    assert_eq!(r.headers().get("cross-origin-opener-policy").and_then(|v| v.to_str().ok()), Some("same-origin"));
    assert_eq!(r.headers().get("cross-origin-resource-policy").and_then(|v| v.to_str().ok()), Some("same-origin"));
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
