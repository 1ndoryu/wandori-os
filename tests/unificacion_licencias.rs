//! [UNIF-2026-12-24] Tests del trasplante de licencias/suscripciones desde
//! WANDORIUS (licencias.rs/suscripcion.rs/catalogo.rs/reportes.rs), adaptados
//! a la sesion opaca de WANDORI-OS y a su webhook unificado. Necesitan
//! `DATABASE_URL` (BD del taller) y aplican las migraciones al montar el estado.

mod common;
use common::*;

use std::sync::Arc;

use axum::body::Body;
use axum::http::{header, Method, Request, StatusCode};
use base64::Engine;
use ed25519_dalek::SigningKey;
use glory_backend::config::LicensingConfig;
use glory_backend::AppState;
use hmac::{Hmac, Mac};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use tower::util::ServiceExt;
use uuid::Uuid;

const ADMIN_TOKEN: &str = "token-de-admin-de-pruebas-0000000000";
const WEBHOOK_SECRET: &str = "whsec_pruebas";

async fn estado_unificacion() -> AppState {
    let mut state = test_state().await;
    sqlx::migrate!()
        .run(&state.pool)
        .await
        .expect("las migraciones deben aplicar limpias en la BD del taller");
    state.stripe_webhook_secret = Some(WEBHOOK_SECRET.to_string());
    state.licensing = LicensingConfig {
        signing_key: Some(Arc::new(SigningKey::from_bytes(&[7u8; 32]))),
        kid: "k1".to_string(),
        stripe_price_id: Some("price_pruebas".to_string()),
        stripe_mock: false,
        admin_release_token: Some(ADMIN_TOKEN.to_string()),
        storage_dir: std::env::temp_dir()
            .join(format!("wandori-unif-pruebas-{}", Uuid::new_v4()))
            .to_string_lossy()
            .into_owned(),
        s3: None,
    };
    state
}

fn maquina(semilla: &str) -> String {
    hex::encode(Sha256::digest(semilla.as_bytes()))
}

fn token_aleatorio_local() -> String {
    format!("{}-{}", Uuid::new_v4(), Uuid::new_v4())
}

fn challenge_de(verificador: &str) -> String {
    base64::engine::general_purpose::URL_SAFE_NO_PAD
        .encode(Sha256::digest(verificador.as_bytes()))
}

async fn usuario_verificado(state: &AppState, verificado: bool) -> Uuid {
    let (id, _email) = create_user(state, "user", "unif").await;
    if verificado {
        sqlx::query("UPDATE users SET email_verified_at = NOW() WHERE id = $1") // sentinela-ok(sqlx-query-sin-macro): sqlx 0.8 sin macros ni DATABASE_URL de build en este repo
            .bind(id)
            .execute(&state.pool)
            .await
            .expect("verificar usuario de prueba");
    }
    id
}

async fn pedir_json(
    router: &axum::Router,
    method: &str,
    path: &str,
    sesion: Option<(String, String)>,
    cuerpo: Option<Value>,
) -> (StatusCode, Value, axum::http::HeaderMap) {
    let request = match sesion {
        Some((token, csrf)) => admin_request(method, path, &token, &csrf, Some(&csrf), cuerpo),
        None => public_request(method, path, cuerpo),
    };
    let response = router.clone().oneshot(request).await.unwrap();
    let status = response.status();
    let headers = response.headers().clone();
    let value = body_json(response).await;
    (status, value, headers)
}

async fn activar(
    router: &axum::Router,
    sesion: (String, String),
    machine: &str,
) -> Result<Value, (StatusCode, Value)> {
    let verificador = token_aleatorio_local();
    let (estado, cuerpo, _) = pedir_json(
        router,
        "POST",
        "/api/auth/plugin/authorize",
        Some(sesion),
        Some(json!({
            "machine_hash": machine,
            "device_name": "Estudio UNIF",
            "os_info": "Windows 11",
            "code_challenge": challenge_de(&verificador),
        })),
    )
    .await;
    if estado != StatusCode::OK {
        return Err((estado, cuerpo));
    }
    let codigo = cuerpo["code"].as_str().expect("code de autorizacion").to_string();
    let (estado, cuerpo, _) = pedir_json(
        router,
        "POST",
        "/api/auth/plugin/exchange",
        None,
        Some(json!({
            "code": codigo,
            "code_verifier": verificador,
            "machine_hash": machine,
        })),
    )
    .await;
    if estado != StatusCode::OK {
        return Err((estado, cuerpo));
    }
    Ok(cuerpo)
}

fn firma_webhook(t: i64, cuerpo: &[u8]) -> String {
    let mut mac = Hmac::<Sha256>::new_from_slice(WEBHOOK_SECRET.as_bytes()).unwrap();
    mac.update(format!("{t}.").as_bytes());
    mac.update(cuerpo);
    format!("t={t},v1={}", hex::encode(mac.finalize().into_bytes()))
}

async fn webhook_firmado(router: &axum::Router, evento: &Value) -> StatusCode {
    let cuerpo = serde_json::to_vec(evento).unwrap();
    let t = chrono::Utc::now().timestamp();
    let request = Request::builder()
        .method(Method::POST)
        .uri("/api/webhooks/stripe")
        .header(header::CONTENT_TYPE, "application/json")
        .header("stripe-signature", firma_webhook(t, &cuerpo))
        .header("origin", "http://localhost:3000")
        .body(Body::from(cuerpo))
        .expect("request de webhook");
    router.clone().oneshot(request).await.unwrap().status()
}

#[tokio::test]
async fn pkce_emite_lease_firmado_renovable_doble_y_respeta_cupo() {
    let state = estado_unificacion().await;
    let router = production_router(&state);
    let user = usuario_verificado(&state, true).await;
    let sesion = session(&state, user).await;
    let m1 = maquina(&format!("unif-{user}-1"));

    // Claves publicas del contrato.
    let (estado, cuerpo, _) = pedir_json(&router, "GET", "/.well-known/wandorius-keys.json", None, None).await;
    assert_eq!(estado, StatusCode::OK);
    assert_eq!(cuerpo["keys"][0]["alg"], "EdDSA");
    assert_eq!(cuerpo["keys"][0]["kid"], "k1");
    assert_ne!(cuerpo["keys"][0]["public_key_b64url"].as_str().unwrap(), "");

    // Canje completo: lease firmado trial, <= 14 dias.
    let r = activar(&router, sesion.clone(), &m1).await.expect("canje inicial");
    let refresh = r["refresh_token"].as_str().unwrap().to_string();
    let lease = r["lease"].as_str().unwrap().to_string();
    let (payload, firma) = lease.split_once('.').expect("lease firmado payload.firma");
    let json = String::from_utf8(
        base64::engine::general_purpose::URL_SAFE_NO_PAD.decode(payload).unwrap(),
    )
    .unwrap();
    assert!(json.contains("\"status\":\"trial\""), "{json}");
    assert!(json.contains(&m1), "{json}");
    {
        use ed25519_dalek::{Signature, Verifier};
        let sig = Signature::from_slice(
            &base64::engine::general_purpose::URL_SAFE_NO_PAD.decode(firma).unwrap(),
        )
        .unwrap();
        let publica = SigningKey::from_bytes(&[7u8; 32]).verifying_key();
        assert!(publica.verify(json.as_bytes(), &sig).is_ok());
    }
    let lease_v: Value = serde_json::from_str(&json).unwrap();
    let valido: chrono::DateTime<chrono::Utc> =
        lease_v["valid_until"].as_str().unwrap().parse().unwrap();
    let dias = (valido - chrono::Utc::now()).num_days();
    assert!((13..=14).contains(&dias), "tope de 14 dias, no {dias}");

    // Doble renovacion: el refresh token rota y el nuevo vale (12CA-12b).
    let (estado, cuerpo, _) = pedir_json(
        &router,
        "POST",
        "/api/licenses/refresh",
        None,
        Some(json!({ "refresh_token": refresh, "machine_hash": m1 })),
    )
    .await;
    assert_eq!(estado, StatusCode::OK);
    let refresh2 = cuerpo["refresh_token"].as_str().unwrap().to_string();
    let (estado, _, _) = pedir_json(
        &router,
        "POST",
        "/api/licenses/refresh",
        None,
        Some(json!({ "refresh_token": refresh2, "machine_hash": m1 })),
    )
    .await;
    assert_eq!(estado, StatusCode::OK);

    // Con 1 equipo activo caben otros 2; el cuarto choca con el cupo.
    for i in 2..=3 {
        activar(&router, sesion.clone(), &maquina(&format!("unif-{user}-{i}")))
            .await
            .expect("los tres primeros caben");
    }
    let (estado, cuerpo) = activar(&router, sesion.clone(), &maquina(&format!("unif-{user}-4")))
        .await
        .unwrap_err();
    assert_eq!(estado, StatusCode::FORBIDDEN);
    assert_eq!(cuerpo["error"], "DEVICE_LIMIT_REACHED");
    // Reactivar un equipo existente no cuenta como cuarto.
    activar(&router, sesion.clone(), &m1).await.expect("reactivar el mismo equipo pasa");
}

#[tokio::test]
async fn sin_correo_verificado_no_se_autoriza() {
    let state = estado_unificacion().await;
    let router = production_router(&state);
    let user = usuario_verificado(&state, false).await;
    let sesion = session(&state, user).await;
    let (estado, cuerpo, _) = pedir_json(
        &router,
        "POST",
        "/api/auth/plugin/authorize",
        Some(sesion),
        Some(json!({
            "machine_hash": maquina("unif-sin-verificar"),
            "device_name": "Estudio",
            "os_info": "Windows 11",
            "code_challenge": "abc",
        })),
    )
    .await;
    assert_eq!(estado, StatusCode::FORBIDDEN);
    assert_eq!(cuerpo["error"], "EMAIL_NOT_VERIFIED");
}

#[tokio::test]
async fn equipo_revocado_no_renueva() {
    let state = estado_unificacion().await;
    let router = production_router(&state);
    let user = usuario_verificado(&state, true).await;
    let sesion = session(&state, user).await;
    let m = format!("{:064x}", Uuid::new_v4().simple());
    let m = maquina(&m);
    let r = activar(&router, sesion.clone(), &m).await.expect("canje inicial");
    let refresh = r["refresh_token"].as_str().unwrap().to_string();

    let (estado, lista, _) = pedir_json(&router, "GET", "/api/devices", Some(sesion.clone()), None).await;
    assert_eq!(estado, StatusCode::OK);
    let id = lista["devices"][0]["id"].as_str().unwrap().to_string();
    let (estado, _, _) = pedir_json(
        &router,
        "DELETE",
        &format!("/api/devices/{id}"),
        Some(sesion.clone()),
        None,
    )
    .await;
    assert_eq!(estado, StatusCode::NO_CONTENT);

    let (estado, cuerpo, _) = pedir_json(
        &router,
        "POST",
        "/api/licenses/refresh",
        None,
        Some(json!({ "refresh_token": refresh, "machine_hash": m })),
    )
    .await;
    assert_eq!(estado, StatusCode::UNAUTHORIZED);
    assert_eq!(cuerpo["error"], "DEVICE_REVOKED");
}

#[tokio::test]
async fn webhook_unificado_suscripcion_idempotente_y_estados() {
    let state = estado_unificacion().await;
    let router = production_router(&state);
    let user = usuario_verificado(&state, true).await;
    let sesion = session(&state, user).await;
    let cliente = format!("cus_unif_{}", Uuid::new_v4().simple());
    sqlx::query( // sentinela-ok(sqlx-query-sin-macro): sqlx 0.8 sin macros ni DATABASE_URL de build en este repo
        "INSERT INTO subscriptions (user_id, stripe_customer_id, status) VALUES ($1, $2, 'incomplete')",
    )
    .bind(user)
    .bind(&cliente)
    .execute(&state.pool)
    .await
    .expect("suscripcion de prueba");

    let fin = (chrono::Utc::now() + chrono::Duration::days(30)).timestamp();
    let evt_id = format!("evt_unif_{}", Uuid::new_v4().simple());
    let evento = json!({
        "id": evt_id,
        "type": "customer.subscription.updated",
        "data": { "object": {
            "id": format!("sub_unif_{}", Uuid::new_v4().simple()), "customer": cliente, "status": "active",
            "current_period_end": fin, "cancel_at_period_end": false,
        }},
    });
    assert_eq!(webhook_firmado(&router, &evento).await, StatusCode::OK);
    assert_eq!(webhook_firmado(&router, &evento).await, StatusCode::OK);
    let eventos: i64 = sqlx::query_scalar( // sentinela-ok(sqlx-query-as-sin-macro): sqlx 0.8 sin macros ni DATABASE_URL de build en este repo
        "SELECT COUNT(*) FROM stripe_events WHERE provider_event_id = $1",
    )
    .bind(&evt_id)
    .fetch_one(&state.pool)
    .await
    .unwrap();
    assert_eq!(eventos, 1, "el evento duplicado no se aplica dos veces");

    // Firma ajena: rechazada.
    let cuerpo = serde_json::to_vec(&evento).unwrap();
    let t = chrono::Utc::now().timestamp();
    let mut mac = Hmac::<Sha256>::new_from_slice(b"otro-secreto").unwrap();
    mac.update(format!("{t}.").as_bytes());
    mac.update(&cuerpo);
    let cabecera = format!("t={t},v1={}", hex::encode(mac.finalize().into_bytes()));
    let request = Request::builder()
        .method(Method::POST)
        .uri("/api/webhooks/stripe")
        .header(header::CONTENT_TYPE, "application/json")
        .header("stripe-signature", cabecera)
        .header("origin", "http://localhost:3000")
        .body(Body::from(cuerpo))
        .expect("request");
    let respuesta = router.clone().oneshot(request).await.unwrap();
    assert_eq!(respuesta.status(), StatusCode::BAD_REQUEST);

    // Con la suscripcion activa el canje emite lease "active".
    let m = maquina(&format!("unif-webhook-{user}"));
    let r = activar(&router, sesion.clone(), &m).await.expect("canje con suscripcion activa");
    let refresh = r["refresh_token"].as_str().unwrap().to_string();
    let payload = r["lease"].as_str().unwrap().split('.').next().unwrap().to_string();
    let json_lease = String::from_utf8(
        base64::engine::general_purpose::URL_SAFE_NO_PAD.decode(payload).unwrap(),
    )
    .unwrap();
    assert!(json_lease.contains("\"status\":\"active\""), "{json_lease}");

    // Cobro fallido: past_due quita la licencia al renovar.
    let fallido = json!({
        "id": format!("evt_unif_{}", Uuid::new_v4().simple()),
        "type": "invoice.payment_failed",
        "data": { "object": { "customer": cliente } },
    });
    assert_eq!(webhook_firmado(&router, &fallido).await, StatusCode::OK);
    let (estado, cuerpo, _) = pedir_json(
        &router,
        "POST",
        "/api/licenses/refresh",
        None,
        Some(json!({ "refresh_token": refresh, "machine_hash": m })),
    )
    .await;
    assert_eq!(estado, StatusCode::PAYMENT_REQUIRED);
    assert_eq!(cuerpo["error"], "SUBSCRIPTION_REQUIRED");

    // Checkout sin Stripe configurado: 503 en claro (estado aparte).
    let (estado, cuerpo, _) = pedir_json(
        &router,
        "GET",
        "/api/billing/status",
        Some(sesion),
        None,
    )
    .await;
    assert_eq!(estado, StatusCode::OK);
    assert_eq!(cuerpo["status"], "past_due");
}

#[tokio::test]
async fn checkout_sin_stripe_configurado_falla_en_claro() {
    let mut state = estado_unificacion().await;
    state.stripe_secret_key = None;
    state.licensing.stripe_price_id = None;
    let router = production_router(&state);
    let user = usuario_verificado(&state, true).await;
    let sesion = session(&state, user).await;
    let (estado, cuerpo, _) = pedir_json(
        &router,
        "POST",
        "/api/billing/checkout",
        Some(sesion.clone()),
        Some(json!({})),
    )
    .await;
    assert_eq!(estado, StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(cuerpo["error"], "STRIPE_NO_CONFIGURADO");

    let (estado, _, _) = pedir_json(
        &router,
        "POST",
        "/api/billing/portal",
        Some(sesion),
        Some(json!({})),
    )
    .await;
    assert_eq!(estado, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn catalogo_subida_latest_y_descarga_sin_colision() {
    let state = estado_unificacion().await;
    let router = production_router(&state);
    let version = format!("9.{}.0", Uuid::new_v4().as_u128() % 100_000);

    let (estado, cuerpo, _) = pedir_json(&router, "GET", "/api/plugins", None, None).await;
    assert_eq!(estado, StatusCode::OK);
    let slugs: Vec<&str> = cuerpo["plugins"]
        .as_array()
        .unwrap()
        .iter()
        .map(|p| p["slug"].as_str().unwrap())
        .collect();
    assert_eq!(slugs, vec!["replica", "gramo"]);

    let contenido = b"instalador-unif-de-prueba";
    let subir = |token: Option<&str>| {
        let mut req = Request::builder()
            .method(Method::POST)
            .uri("/api/admin/releases")
            .header(header::CONTENT_TYPE, "application/json")
            .header("origin", "http://localhost:3000");
        if let Some(t) = token {
            req = req.header("x-admin-token", t);
        }
        req.body(Body::from(
            serde_json::to_vec(&json!({
                "plugin": "replica",
                "version": version,
                "changelog_en": "Test release",
                "changelog_es": "Release de prueba",
                "format": "installer_exe",
                "filename": format!("Replica-{version}-Setup.exe"),
                "artifact_base64": base64::engine::general_purpose::STANDARD.encode(contenido),
            }))
            .unwrap(),
        ))
        .expect("request de subida")
    };
    let sin_token = router.clone().oneshot(subir(None)).await.unwrap();
    assert_eq!(sin_token.status(), StatusCode::UNAUTHORIZED);
    let subida = router.clone().oneshot(subir(Some(ADMIN_TOKEN))).await.unwrap();
    assert_eq!(subida.status(), StatusCode::CREATED);
    let subida_json = body_json(subida).await;
    assert_eq!(
        subida_json["sha256"],
        hex::encode(Sha256::digest(contenido))
    );

    let (estado, ultima, _) = pedir_json(
        &router,
        "GET",
        "/api/releases/latest?plugin=replica&version=0.0.1",
        None,
        None,
    )
    .await;
    assert_eq!(estado, StatusCode::OK);
    assert_eq!(ultima["latest_version"], version);
    assert_eq!(ultima["update_available"], true);
    let artifact_id = ultima["artifact"]["id"].as_str().unwrap().to_string();
    assert!(
        ultima["download_url"]
            .as_str()
            .unwrap()
            .contains(&format!("/api/plugins/downloads/{artifact_id}")),
        "download_url sin colision: {ultima}"
    );

    // Sin sesion no hay descarga; con sesion verificada, los mismos bytes.
    let (estado, _, _) = pedir_json(
        &router,
        "GET",
        &format!("/api/plugins/downloads/{artifact_id}"),
        None,
        None,
    )
    .await;
    assert_eq!(estado, StatusCode::UNAUTHORIZED);

    let user = usuario_verificado(&state, true).await;
    let sesion = session(&state, user).await;
    let request = admin_request(
        "GET",
        &format!("/api/plugins/downloads/{artifact_id}"),
        &sesion.0,
        &sesion.1,
        Some(&sesion.1),
        None,
    );
    let response = router.clone().oneshot(request).await.unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let bytes = axum::body::to_bytes(response.into_body(), 1024 * 1024)
        .await
        .unwrap();
    assert_eq!(&bytes[..], contenido);

    // Limpieza de la release de prueba.
    sqlx::query("DELETE FROM releases WHERE plugin_slug = 'replica' AND version = $1") // sentinela-ok(sqlx-query-sin-macro): sqlx 0.8 sin macros ni DATABASE_URL de build en este repo
        .bind(&version)
        .execute(&state.pool)
        .await
        .expect("limpiar release de prueba");
}

#[tokio::test]
async fn reportes_validos_e_invalidos() {
    let state = estado_unificacion().await;
    let router = production_router(&state);
    sqlx::query("DELETE FROM error_reports WHERE slug = 'unif-test'") // sentinela-ok(sqlx-query-sin-macro): sqlx 0.8 sin macros ni DATABASE_URL de build en este repo
        .execute(&state.pool)
        .await
        .expect("limpiar reportes previos");

    let mensaje_fallo = format!("fallo en C:\\Users\\{nombre}\\AppData\\x.js:12", nombre = "Ana"); // privacidad:ignorar - ruta ficticia de ejemplo para probar el saneado
    let (estado, cuerpo, _) = pedir_json(
        &router,
        "POST",
        "/api/reports",
        None,
        Some(json!({
            "tipo": "js",
            "mensaje": mensaje_fallo,
            "producto": "Replica",
            "slug": "unif-test",
            "version": "0.1.0",
            "so": "windows",
        })),
    )
    .await;
    assert_eq!(estado, StatusCode::CREATED);
    assert!(cuerpo["id"].is_string());

    let mensaje: String =
        sqlx::query_scalar("SELECT mensaje FROM error_reports WHERE slug = 'unif-test'") // sentinela-ok(sqlx-query-as-sin-macro): sqlx 0.8 sin macros ni DATABASE_URL de build en este repo
            .fetch_one(&state.pool)
            .await
            .unwrap();
    assert!(!mensaje.contains("Ana"), "sin nombre de usuario: {mensaje}");
    assert!(mensaje.contains("<usuario>"), "{mensaje}");

    let (estado, cuerpo, _) = pedir_json(
        &router,
        "POST",
        "/api/reports",
        None,
        Some(json!({ "tipo": "otro", "mensaje": "x" })),
    )
    .await;
    assert_eq!(estado, StatusCode::BAD_REQUEST);
    assert_eq!(cuerpo["error"], "BAD_REQUEST");

    sqlx::query("DELETE FROM error_reports WHERE slug = 'unif-test'") // sentinela-ok(sqlx-query-sin-macro): sqlx 0.8 sin macros ni DATABASE_URL de build en este repo
        .execute(&state.pool)
        .await
        .expect("limpiar reportes");
}