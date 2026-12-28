// Suscripcion con Stripe (trasplantado de WANDORIUS/src/rutas/billing.rs y
// src/stripe.rs, UNIF-2026-12-24): Checkout, Billing Portal y la aplicacion
// de eventos de suscripcion al webhook UNIFICADO de WANDORI-OS
// (src/handlers/stripe_webhook.rs sobre la tabla stripe_events existente).
// El webhook es la unica fuente de verdad de `subscriptions`.

use crate::middleware::AuthUser;
use crate::rate_limit::{check_api_rate_limit_licencia, CUOTA_CHECKOUT};
use crate::repositories::licensing_repo as repo;
use crate::repositories::UserRepository;
use crate::services::licensing::{cod, ErrorLicencia as Api, Resultado};
use crate::AppState;
use axum::extract::State;
use axum::http::StatusCode;
use axum::routing::{get, post};
use axum::{Json, Router};
use chrono::{DateTime, Utc};
use serde::Deserialize;
use serde_json::{json, Value};

#[derive(Deserialize, Default)]
pub struct Checkout {
    locale: Option<String>,
}

fn clave_stripe(state: &AppState) -> Resultado<&str> {
    if state.licensing.stripe_mock {
        // Solo pruebas: nunca se intentan sesiones reales.
        return Err(Api::interno("Stripe en modo mock: no se llaman sesiones reales"));
    }
    match state.stripe_secret_key.as_deref() {
        Some(clave) if !clave.is_empty() => Ok(clave),
        _ => Err(Api::nueva(
            StatusCode::SERVICE_UNAVAILABLE,
            cod::STRIPE_NO_CONFIGURADO,
            "falta STRIPE_SECRET_KEY",
        )),
    }
}

fn precio_stripe(state: &AppState) -> Resultado<&str> {
    match state.licensing.stripe_price_id.as_deref() {
        Some(precio) if !precio.is_empty() => Ok(precio),
        _ => Err(Api::nueva(
            StatusCode::SERVICE_UNAVAILABLE,
            cod::STRIPE_NO_CONFIGURADO,
            "falta STRIPE_PRICE_ID",
        )),
    }
}

async fn post_stripe(
    state: &AppState,
    ruta: &str,
    cuerpo: &[(&str, String)],
) -> Resultado<Value> {
    // Stripe exige application/x-www-form-urlencoded; se codifica aqui para
    // no depender de features extra de reqwest.
    let formulario = urlencode(cuerpo);
    let res = state
        .http_client
        .post(format!("https://api.stripe.com/v1/{ruta}"))
        .bearer_auth(clave_stripe(state)?)
        .header("content-type", "application/x-www-form-urlencoded")
        .body(formulario)
        .send()
        .await?;
    let estado = res.status();
    let texto = res.text().await?;
    if !estado.is_success() {
        // El mensaje de Stripe puede nombrar la clave o el cliente: solo el estado.
        tracing::error!("Stripe {ruta} devolvió {estado}: {texto}");
        return Err(Api::interno(format!("Stripe devolvió {estado}")));
    }
    serde_json::from_str(&texto).map_err(Api::interno)
}

pub async fn checkout(
    State(state): State<AppState>,
    usuario: AuthUser,
    Json(cuerpo): Json<Checkout>,
) -> Resultado<Json<Value>> {
    /* [V49] Rate limit de checkout por usuario (crea sesiones de pago). */
    check_api_rate_limit_licencia(
        &state.api_rate_limit,
        "billing-checkout",
        &usuario.user_id.to_string(),
        &CUOTA_CHECKOUT,
    )?;
    if !UserRepository::is_email_verified(&state.pool, usuario.user_id).await? {
        return Err(Api::prohibido(
            cod::EMAIL_NOT_VERIFIED,
            "confirma tu correo antes de suscribirte",
        ));
    }
    let cliente = cliente_de(&state, &usuario).await?;

    let locale_guardada: Option<String> = sqlx::query_scalar(
        "SELECT preferred_locale FROM users WHERE id = $1",
    )
    .bind(usuario.user_id)
    .fetch_optional(&state.pool)
    .await
    .ok()
    .flatten();
    let locale = cuerpo
        .locale
        .as_deref()
        .or(locale_guardada.as_deref())
        .unwrap_or("en");
    let base = state.site_url.trim_end_matches('/');
    let cuerpo_checkout = [
        ("mode", "subscription".to_string()),
        ("customer", cliente),
        ("customer_update[address]", "auto".to_string()),
        ("client_reference_id", usuario.user_id.to_string()),
        ("line_items[0][price]", precio_stripe(&state)?.to_string()),
        ("line_items[0][quantity]", "1".to_string()),
        ("success_url", format!("{base}/login?checkout=ok")),
        ("cancel_url", format!("{base}/login?checkout=cancel")),
        ("locale", if locale == "es" { "es" } else { "en" }.to_string()),
        ("allow_promotion_codes", "true".to_string()),
    ];
    let valor = post_stripe(&state, "checkout/sessions", &cuerpo_checkout).await?;
    let url = valor["url"]
        .as_str()
        .map(str::to_string)
        .ok_or_else(|| Api::interno("Stripe no devolvió url"))?;
    Ok(Json(json!({ "url": url })))
}

/** Pago en modal propio tipo Nakomi: se crea la suscripción en Stripe con el primer pago incompleto y se devuelve el client_secret de su PaymentIntent para montar el Payment Element en un modal corto centrado; el webhook sigue siendo la única fuente de verdad. */
pub async fn checkout_embebido(
    State(state): State<AppState>,
    usuario: AuthUser,
    Json(_cuerpo): Json<Checkout>,
) -> Resultado<Json<Value>> {
    /* [V49] Rate limit del checkout embebido por usuario. */
    check_api_rate_limit_licencia(
        &state.api_rate_limit,
        "billing-checkout-embedded",
        &usuario.user_id.to_string(),
        &CUOTA_CHECKOUT,
    )?;
    if !UserRepository::is_email_verified(&state.pool, usuario.user_id).await? {
        return Err(Api::prohibido(
            cod::EMAIL_NOT_VERIFIED,
            "confirma tu correo antes de suscribirte",
        ));
    }
    let publicable = state
        .stripe_publishable_key
        .as_deref()
        .map(str::trim)
        .filter(|v| !v.is_empty())
        .ok_or_else(|| {
            Api::nueva(
                StatusCode::SERVICE_UNAVAILABLE,
                cod::STRIPE_NO_CONFIGURADO,
                "falta STRIPE_PUBLISHABLE_KEY",
            )
        })?
        .to_string();
    let cliente = cliente_de(&state, &usuario).await?;
    let cuerpo_suscripcion = [
        ("customer", cliente.clone()),
        ("items[0][price]", precio_stripe(&state)?.to_string()),
        ("items[0][quantity]", "1".to_string()),
        ("payment_behavior", "default_incomplete".to_string()),
        (
            "payment_settings[save_default_payment_method]",
            "on_subscription".to_string(),
        ),
        ("expand[]", "latest_invoice.payment_intent".to_string()),
        ("metadata[user_id]", usuario.user_id.to_string()),
    ];
    let valor = post_stripe(&state, "subscriptions", &cuerpo_suscripcion).await?;
    let secreto = valor["latest_invoice"]["payment_intent"]["client_secret"]
        .as_str()
        .map(str::to_string)
        .ok_or_else(|| Api::interno("Stripe no devolvió client_secret"))?;
    if let Some(suscripcion) = valor["id"].as_str() {
        let mut tx = state.pool.begin().await?;
        repo::vincular_suscripcion(&mut tx, &cliente, Some(suscripcion)).await?;
        tx.commit().await?;
    }
    Ok(Json(json!({ "client_secret": secreto, "publishable_key": publicable })))
}

/// El cliente de Stripe se crea una vez y se reutiliza: si se creara por
/// sesion, el portal mostraria varias suscripciones del mismo correo.
async fn cliente_de(state: &AppState, usuario: &AuthUser) -> Resultado<String> {
    let existente = sqlx::query_scalar::<_, String>(
        "SELECT stripe_customer_id FROM subscriptions WHERE user_id = $1",
    )
    .bind(usuario.user_id)
    .fetch_optional(&state.pool)
    .await?;
    if let Some(id) = existente {
        return Ok(id);
    }
    let cuerpo_cliente = [("email", usuario.email.clone())];
    let valor = post_stripe(state, "customers", &cuerpo_cliente).await?;
    let nuevo = valor["id"]
        .as_str()
        .map(str::to_string)
        .ok_or_else(|| Api::interno("Stripe no devolvió id"))?;
    // `incomplete` hasta que el webhook confirme el pago: no da licencia.
    repo::crear_suscripcion_incompleta(&state.pool, usuario.user_id, &nuevo).await?;
    Ok(nuevo)
}

pub async fn portal(
    State(state): State<AppState>,
    usuario: AuthUser,
    Json(_cuerpo): Json<Checkout>,
) -> Resultado<Json<Value>> {
    /* [V49] Rate limit del portal de facturacion por usuario. */
    check_api_rate_limit_licencia(
        &state.api_rate_limit,
        "billing-portal",
        &usuario.user_id.to_string(),
        &CUOTA_CHECKOUT,
    )?;
    let cliente = sqlx::query_scalar::<_, String>(
        "SELECT stripe_customer_id FROM subscriptions WHERE user_id = $1",
    )
    .bind(usuario.user_id)
    .fetch_optional(&state.pool)
    .await?
    .ok_or_else(|| Api::mala_peticion("esta cuenta todavía no tiene suscripción"))?;

    let base = state.site_url.trim_end_matches('/');
    let cuerpo_portal = [("customer", cliente), ("return_url", format!("{base}/login"))];
    let valor = post_stripe(&state, "billing_portal/sessions", &cuerpo_portal).await?;
    let url = valor["url"]
        .as_str()
        .map(str::to_string)
        .ok_or_else(|| Api::interno("Stripe no devolvió url"))?;
    Ok(Json(json!({ "url": url })))
}

/// `GET /api/billing/status` — estado para la app Cuenta (UNIF F3).
pub async fn estado(
    State(state): State<AppState>,
    usuario: AuthUser,
) -> Resultado<Json<Value>> {
    let fila = sqlx::query_as::<_, (String, Option<DateTime<Utc>>, bool)>(
        "SELECT status, current_period_end, cancel_at_period_end FROM subscriptions WHERE user_id = $1",
    )
    .bind(usuario.user_id)
    .fetch_optional(&state.pool)
    .await?;
    let fin_trial: Option<DateTime<Utc>> = sqlx::query_scalar(
        "SELECT ends_at FROM trials WHERE user_id = $1 AND revoked_at IS NULL",
    )
    .bind(usuario.user_id)
    .fetch_optional(&state.pool)
    .await?;
    let (status, fin, cancela) = fila.unwrap_or_else(|| ("none".to_string(), None, false));
    Ok(Json(json!({
        "status": status,
        "current_period_end": fin,
        "cancel_at_period_end": cancela,
        "trial_until": fin_trial,
        "trial_activa": state.licensing.trial_activa,
    })))
}

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/billing/checkout", post(checkout))
        .route("/billing/checkout-embedded", post(checkout_embebido))
        .route("/billing/portal", post(portal))
        .route("/billing/status", get(estado))
}

/// Aplica un evento de suscripcion al estado compartido. Lo llama el webhook
/// unificado tras verificar la firma y reclamar el evento en `stripe_events`.
pub async fn aplicar_evento_suscripcion(
    state: &AppState,
    tipo: &str,
    objeto: &Value,
) -> Resultado<()> {
    let mut tx = state.pool.begin().await?;
    match tipo {
        // La Checkout completa garantiza que hay suscripcion; el detalle llega
        // por `customer.subscription.*`, que es donde se guarda el estado real.
        "checkout.session.completed" => {
            if let Some(cliente) = objeto["customer"].as_str() {
                let suscripcion = objeto["subscription"].as_str();
                repo::vincular_suscripcion(&mut tx, cliente, suscripcion).await?;
            }
        }
        "customer.subscription.created" | "customer.subscription.updated" | "customer.subscription.deleted" => {
            let cliente = objeto["customer"].as_str().unwrap_or_default();
            if cliente.is_empty() {
                return Ok(());
            }
            let estado = estado_suscripcion(tipo, objeto);
            // Respaldo 12CA-14: algunos payloads traen el fin solo dentro de items.
            let fin: Option<DateTime<Utc>> = objeto["current_period_end"]
                .as_i64()
                .or_else(|| objeto["items"]["data"][0]["current_period_end"].as_i64())
                .and_then(|s| DateTime::from_timestamp(s, 0));
            let cancela = objeto["cancel_at_period_end"].as_bool().unwrap_or(false);
            repo::actualizar_suscripcion_stripe(
                &mut tx,
                cliente,
                estado,
                fin,
                cancela,
                objeto["id"].as_str(),
            )
            .await?;
        }
        "invoice.payment_failed" => cambiar_estado(&mut tx, objeto, "past_due").await?,
        // Un cobro correcto reactiva la cuenta aunque el `subscription.updated`
        // llegue antes o despues.
        "invoice.paid" => cambiar_estado(&mut tx, objeto, "active").await?,
        _ => tracing::debug!("webhook {tipo}: sin acción de suscripcion"),
    }
    tx.commit().await?;
    Ok(())
}

/// Cualquier estado desconocido se trata como `past_due`, que no concede
/// licencia: fallar hacia "sin acceso", nunca al reves.
fn estado_suscripcion(tipo: &str, objeto: &Value) -> &'static str {
    if tipo.ends_with("deleted") {
        return "canceled";
    }
    match objeto["status"].as_str() {
        Some("incomplete") => "incomplete",
        Some("active") => "active",
        Some("canceled") => "canceled",
        Some("unpaid") => "unpaid",
        _ => "past_due",
    }
}

async fn cambiar_estado(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    objeto: &Value,
    estado: &str,
) -> Resultado<()> {
    let cliente = objeto["customer"].as_str().unwrap_or_default();
    if cliente.is_empty() {
        return Ok(());
    }
    repo::cambiar_estado_suscripcion(tx, cliente, estado).await?;
    Ok(())
}

/// Codificacion application/x-www-form-urlencoded minima (las claves de
/// Stripe llevan corchetes y los valores pueden traer & o ?).
fn urlencode(campos: &[(&str, String)]) -> String {
    fn escapar(texto: &str) -> String {
        let mut salida = String::with_capacity(texto.len());
        for byte in texto.bytes() {
            match byte {
                b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'.' | b'_' | b'~' => {
                    salida.push(byte as char);
                }
                b' ' => salida.push('+'),
                otro => {
                    use std::fmt::Write as _;
                    let _ = write!(salida, "%{otro:02X}");
                },
            }
        }
        salida
    }
    campos
        .iter()
        .map(|(clave, valor)| format!("{}={}", escapar(clave), escapar(valor)))
        .collect::<Vec<_>>()
        .join("&")
}