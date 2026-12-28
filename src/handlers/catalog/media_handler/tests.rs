    use std::collections::HashMap;
    use std::sync::{Arc, Mutex};

    use axum::body::Body;
    use axum::http::{Request, StatusCode};
    use sqlx::postgres::PgPoolOptions;
    use tower::util::ServiceExt;
    use uuid::Uuid;

    use crate::config::AppConfig;
    use crate::handlers::create_router;
    use crate::AppState;

    async fn test_state() -> Option<AppState> {
        // Sin DATABASE_URL en el entorno (suite del taller), la prueba se omite;
        // la cobertura real con BD corre por `sentinela cargo test` con-BD.
                let Ok(database_url) = std::env::var("DATABASE_URL") else {
            eprintln!("sin DATABASE_URL en el entorno: prueba HTTP omitida (corre con-BD)");
            return None;
        };
        let pool = PgPoolOptions::new()
            .max_connections(2)
            .connect(&database_url)
            .await
            .expect("la base de datos de pruebas debe estar disponible");

        Some(AppState {
            pool,
            upload_dir: format!(
                "{}/media-http-test-uploads",
                std::env::var("CARGO_TARGET_DIR").unwrap_or_else(|_| "target".to_string())
            ),
            resend_api_key: None,
            email_from: "test@example.invalid".to_string(),
            stripe_secret_key: None,
        stripe_publishable_key: None,
            stripe_webhook_secret: None,
            site_url: "http://localhost:3000".to_string(),
            site_name: "Wandori.OS".to_string(),
            app_env: "production".to_string(),
            http_client: reqwest::Client::new(),
            release_cache: Arc::new(Mutex::new(None)),
            login_rate_limit: Arc::new(Mutex::new(
                HashMap::<String, (u8, std::time::Instant)>::new(),
            )),
            auth_action_rate_limit: Arc::new(Mutex::new(
                HashMap::<String, (u8, std::time::Instant)>::new(),
            )),
            api_rate_limit: Arc::new(Mutex::new(
                HashMap::<String, (u32, std::time::Instant)>::new(),
            )),
            dev_mailbox: Arc::new(Mutex::new(Vec::new())),
            licensing: crate::config::LicensingConfig::default(),
        })
    }

    fn test_config(database_url: String) -> AppConfig {
        AppConfig {
            database_url,
            host: "127.0.0.1".to_string(),
            port: 3000,
            app_env: "production".to_string(),
            site_url: "http://localhost:3000".to_string(),
            site_name: "Wandori.OS".to_string(),
            stripe_secret_key: None,
        stripe_publishable_key: None,
            stripe_webhook_secret: None,
            upload_dir: format!(
                "{}/media-http-test-uploads",
                std::env::var("CARGO_TARGET_DIR").unwrap_or_else(|_| "target".to_string())
            ),
            resend_api_key: None,
            email_from: "test@example.invalid".to_string(),
            frontend_dist: "frontend/dist".to_string(),
            vst_dir: String::new(),
            licensing: crate::config::LicensingConfig::default(),
        }
    }

    fn production_router(state: &AppState) -> axum::Router {
        create_router(
            state.pool.clone(),
            test_config(std::env::var("DATABASE_URL").expect("DATABASE_URL debe existir")),
        )
    }

    /// Crear un fixture de media + envelope con estado explícito.
    async fn insert_media_fixture(
        pool: &sqlx::PgPool,
        visibility: &str,
        lifecycle: &str,
        asset_state: &str,
    ) -> Uuid {
        let id = Uuid::new_v4();
        sqlx::query(
            "INSERT INTO resources (id, kind, title, editorial, visibility, lifecycle) \
             VALUES ($1, 'media', 'fixture', 'ready', $2::visibility_state, $3::lifecycle_state)",
        )
        .bind(id)
        .bind(visibility)
        .bind(lifecycle)
        .execute(pool)
        .await
        .expect("envelope de media de prueba debe insertarse");

        sqlx::query(
            "INSERT INTO media (id, file_path, file_type, file_size, alt_text, asset_state) \
             VALUES ($1, '/uploads/fixture.png', 'image', 100, 'fixture', $2::asset_processing_state)",
        )
        .bind(id)
        .bind(asset_state)
        .execute(pool)
        .await
        .expect("fila de media de prueba debe insertarse");

        id
    }

    async fn cleanup_media_fixture(pool: &sqlx::PgPool, id: Uuid) {
        let _ = sqlx::query("DELETE FROM media WHERE id = $1")
            .bind(id)
            .execute(pool)
            .await;
        let _ = sqlx::query("DELETE FROM resources WHERE id = $1")
            .bind(id)
            .execute(pool)
            .await;
    }

    #[tokio::test]
    async fn admin_media_routes_require_session_through_production_router() {
        let Some(state) = test_state().await else { return; };
        let router = production_router(&state);

        let delete_uri = format!("/api/admin/media/{}", Uuid::new_v4());
        let restore_uri = format!("/api/admin/media/{}/restore", Uuid::new_v4());
        let preview_uri = format!("/api/admin/media/{}/preview", Uuid::new_v4());
        let cases = [
            ("GET", "/api/admin/media"),
            ("GET", "/api/admin/media/trashed"),
            ("DELETE", delete_uri.as_str()),
            ("POST", restore_uri.as_str()),
            ("GET", preview_uri.as_str()),
        ];

        for (method, uri) in cases {
            let response = router
                .clone()
                .oneshot(
                    Request::builder()
                        .method(method)
                        .uri(uri)
                        .body(Body::empty())
                        .expect("request de admin media válida"),
                )
                .await
                .expect("router debe responder");

            assert_eq!(
                response.status(),
                StatusCode::UNAUTHORIZED,
                "{method} {uri} debe exigir sesión"
            );
        }
    }

    #[tokio::test]
    async fn public_media_list_only_exposes_clean_public_active() {
        let Some(state) = test_state().await else { return; };
        let router = production_router(&state);

        let clean_public = insert_media_fixture(&state.pool, "public", "active", "clean").await;
        let rejected = insert_media_fixture(&state.pool, "public", "active", "rejected").await;
        let private_asset = insert_media_fixture(&state.pool, "private", "active", "clean").await;
        let trashed = insert_media_fixture(&state.pool, "public", "trashed", "clean").await;

        let response = router
            .oneshot(
                Request::builder()
                    .method("GET")
                    .uri("/api/media")
                    .body(Body::empty())
                    .expect("request pública válida"),
            )
            .await
            .expect("router debe responder");

        let status = response.status();
        let body_bytes = axum::body::to_bytes(response.into_body(), usize::MAX)
            .await
            .expect("cuerpo legible");
        let public_items = serde_json::from_slice::<Vec<serde_json::Value>>(&body_bytes)
            .expect("listado público debe ser JSON");
        cleanup_media_fixture(&state.pool, clean_public).await;
        cleanup_media_fixture(&state.pool, rejected).await;
        cleanup_media_fixture(&state.pool, private_asset).await;
        cleanup_media_fixture(&state.pool, trashed).await;

        assert_eq!(status, StatusCode::OK);
        assert!(
            public_items
                .iter()
                .any(|item| item["url"] == format!("/api/media/{clean_public}/preview")),
            "clean+public+active visible"
        );
        assert!(
            !public_items
                .iter()
                .any(|item| item["url"] == format!("/api/media/{rejected}/preview")),
            "rejected oculto"
        );
        assert!(
            !public_items
                .iter()
                .any(|item| item["url"] == format!("/api/media/{private_asset}/preview")),
            "private oculto"
        );
        assert!(
            !public_items
                .iter()
                .any(|item| item["url"] == format!("/api/media/{trashed}/preview")),
            "trashed oculto"
        );
        let public_item = public_items
            .iter()
            .find(|item| item["url"] == format!("/api/media/{clean_public}/preview"))
            .expect("media pública debe conservar su preview");
        assert_eq!(
            public_item["url"],
            format!("/api/media/{clean_public}/preview"),
            "el listado debe exponer la URL autorizada, no la storage key"
        );
    }

    #[tokio::test]
    async fn public_preview_authorizes_asset_and_static_upload_route_is_gone() {
        let Some(state) = test_state().await else { return; };
        let router = production_router(&state);
        std::fs::create_dir_all(&state.upload_dir).expect("storage de prueba debe existir");
        std::fs::write(format!("{}/fixture.png", state.upload_dir), b"png-fixture")
            .expect("fixture binario debe escribirse");

        let public_id = insert_media_fixture(&state.pool, "public", "active", "clean").await;
        let private_id = insert_media_fixture(&state.pool, "private", "active", "clean").await;

        let public_response = router
            .clone()
            .oneshot(
                Request::builder()
                    .method("GET")
                    .uri(format!("/api/media/{public_id}/preview"))
                    .body(Body::empty())
                    .expect("preview pública válida"),
            )
            .await
            .expect("router debe responder preview público");
        assert_eq!(public_response.status(), StatusCode::OK);
        assert_eq!(
            public_response
                .headers()
                .get("content-type")
                .and_then(|v| v.to_str().ok()),
            Some("image/png")
        );

        let private_response = router
            .clone()
            .oneshot(
                Request::builder()
                    .method("GET")
                    .uri(format!("/api/media/{private_id}/preview"))
                    .body(Body::empty())
                    .expect("preview privada válida"),
            )
            .await
            .expect("router debe responder preview privado");
        assert_eq!(private_response.status(), StatusCode::NOT_FOUND);

        let static_response = router
            .oneshot(
                Request::builder()
                    .method("GET")
                    .uri("/uploads/fixture.png")
                    .body(Body::empty())
                    .expect("ruta legacy válida"),
            )
            .await
            .expect("router debe responder ruta legacy");
        assert_eq!(static_response.status(), StatusCode::NOT_FOUND);

        cleanup_media_fixture(&state.pool, public_id).await;
        cleanup_media_fixture(&state.pool, private_id).await;
        let _ = std::fs::remove_file(format!("{}/fixture.png", state.upload_dir));
    }
