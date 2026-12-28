// Capa de datos del trasplante de licencias (UNIF-2026-12-24, desde
// WANDORIUS/src/repo.rs). Consultas en runtime con bind explicito, como el
// resto de WANDORI-OS (sin macros de compilacion ni .sqlx de build).

use crate::services::licensing::Resultado;
use chrono::{DateTime, Utc};
use sqlx::{PgPool, Postgres, Transaction};
use uuid::Uuid;

// Suscripcion (Stripe)

pub async fn crear_suscripcion_incompleta(
    bd: &PgPool,
    usuario: Uuid,
    cliente: &str,
) -> Resultado<()> {
    // sentinela-ok(sqlx-query-sin-macro-rs): sqlx 0.8 sin feature macros ni BD en compile-time
    sqlx::query(
        "INSERT INTO subscriptions (user_id, stripe_customer_id, status)
         VALUES ($1, $2, 'incomplete')
         ON CONFLICT (user_id) DO UPDATE SET stripe_customer_id = EXCLUDED.stripe_customer_id",
    )
    .bind(usuario)
    .bind(cliente)
    .execute(bd)
    .await?;
    Ok(())
}

pub async fn vincular_suscripcion(
    tx: &mut Transaction<'_, Postgres>,
    cliente: &str,
    suscripcion: Option<&str>,
) -> Resultado<()> {
    // sentinela-ok(sqlx-query-sin-macro-rs): sqlx 0.8 sin feature macros ni BD en compile-time
    sqlx::query(
        "UPDATE subscriptions SET stripe_subscription_id = $2, updated_at = NOW()
         WHERE stripe_customer_id = $1",
    )
    .bind(cliente)
    .bind(suscripcion)
    .execute(&mut **tx)
    .await?;
    Ok(())
}

pub async fn actualizar_suscripcion_stripe(
    tx: &mut Transaction<'_, Postgres>,
    cliente: &str,
    estado: &str,
    fin: Option<DateTime<Utc>>,
    cancela: bool,
    suscripcion: Option<&str>,
) -> Resultado<()> {
    // sentinela-ok(sqlx-query-sin-macro-rs): sqlx 0.8 sin feature macros ni BD en compile-time
    sqlx::query(
        "UPDATE subscriptions
            SET status = $2, current_period_end = $3, cancel_at_period_end = $4,
                stripe_subscription_id = COALESCE($5, stripe_subscription_id),
                updated_at = NOW()
          WHERE stripe_customer_id = $1",
    )
    .bind(cliente)
    .bind(estado)
    .bind(fin)
    .bind(cancela)
    .bind(suscripcion)
    .execute(&mut **tx)
    .await?;
    Ok(())
}

pub async fn cambiar_estado_suscripcion(
    tx: &mut Transaction<'_, Postgres>,
    cliente: &str,
    estado: &str,
) -> Resultado<()> {
    // sentinela-ok(sqlx-query-sin-macro-rs): sqlx 0.8 sin feature macros ni BD en compile-time
    sqlx::query("UPDATE subscriptions SET status = $2, updated_at = NOW() WHERE stripe_customer_id = $1")
        .bind(cliente)
        .bind(estado)
        .execute(&mut **tx)
        .await?;
    Ok(())
}

/// Estado de la suscripción de la cuenta (para `GET /api/billing/status`).
pub async fn estado_suscripcion(
    bd: &PgPool,
    usuario: Uuid,
) -> Resultado<(String, Option<DateTime<Utc>>, bool)> {
    let fila = sqlx::query_as::<_, (String, Option<DateTime<Utc>>, bool)>(
        "SELECT status, current_period_end, cancel_at_period_end FROM subscriptions WHERE user_id = $1",
    )
    .bind(usuario)
    .fetch_optional(bd)
    .await?;
    Ok(fila.unwrap_or_else(|| ("none".to_string(), None, false)))
}

/// Fin del trial vigente de la cuenta, si lo hay.
pub async fn trial_vigente(bd: &PgPool, usuario: Uuid) -> Resultado<Option<DateTime<Utc>>> {
    // sentinela-ok(sqlx-query-sin-macro-rs): sqlx 0.8 sin feature macros ni BD en compile-time
    let fin = sqlx::query_scalar(
        "SELECT ends_at FROM trials WHERE user_id = $1 AND revoked_at IS NULL",
    )
    .bind(usuario)
    .fetch_optional(bd)
    .await?;
    Ok(fin)
}

// Licencias y dispositivos

#[allow(clippy::too_many_arguments)] // columnas del codigo PKCE, sin struct envolvente
pub async fn crear_codigo_autorizacion(
    bd: &PgPool,
    hash: &str,
    usuario: Uuid,
    maquina: &str,
    nombre: &str,
    os: &str,
    desafio: &str,
    expira: DateTime<Utc>,
) -> Resultado<()> {
    // sentinela-ok(sqlx-query-sin-macro-rs): sqlx 0.8 sin feature macros ni BD en compile-time
    sqlx::query(
        "INSERT INTO plugin_auth_codes
           (code_hash, user_id, machine_hash, device_name, os_info, code_challenge, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)",
    )
    .bind(hash)
    .bind(usuario)
    .bind(maquina)
    .bind(nombre)
    .bind(os)
    .bind(desafio)
    .bind(expira)
    .execute(bd)
    .await?;
    Ok(())
}

pub async fn crear_trial(bd: &PgPool, usuario: Uuid, maquina: &str, dias: i32) -> Resultado<u64> {
    // sentinela-ok(sqlx-query-sin-macro-rs): sqlx 0.8 sin feature macros ni BD en compile-time
    let resultado = sqlx::query(
        "INSERT INTO trials (user_id, machine_hash, ends_at)
         VALUES ($1, $2, NOW() + make_interval(days => $3))
         ON CONFLICT DO NOTHING",
    )
    .bind(usuario)
    .bind(maquina)
    .bind(dias)
    .execute(bd)
    .await?;
    Ok(resultado.rows_affected())
}

pub async fn guardar_dispositivo(
    bd: &PgPool,
    usuario: Uuid,
    machine: &str,
    nombre: &str,
    os: &str,
    hash_refresh: &str,
) -> Resultado<()> {
    // sentinela-ok(sqlx-query-sin-macro-rs): sqlx 0.8 sin feature macros ni BD en compile-time
    sqlx::query(
        "INSERT INTO devices (user_id, machine_hash, device_name, os_info, refresh_token_hash)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (user_id, machine_hash) DO UPDATE
           SET refresh_token_hash = EXCLUDED.refresh_token_hash,
               device_name = EXCLUDED.device_name,
               os_info = EXCLUDED.os_info,
               last_seen_at = NOW(),
               revoked_at = NULL",
    )
    .bind(usuario)
    .bind(machine)
    .bind(nombre)
    .bind(os)
    .bind(hash_refresh)
    .execute(bd)
    .await?;
    Ok(())
}

pub async fn revocar_dispositivo(bd: &PgPool, id: Uuid, usuario: Uuid) -> Resultado<()> {
    // sentinela-ok(sqlx-query-sin-macro-rs): sqlx 0.8 sin feature macros ni BD en compile-time
    sqlx::query("UPDATE devices SET revoked_at = NOW() WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL")
        .bind(id)
        .bind(usuario)
        .execute(bd)
        .await?;
    Ok(())
}

// Catalogo y descargas

#[derive(serde::Serialize, sqlx::FromRow)]
pub struct Plugin {
    pub slug: String,
    pub name: String,
    pub tagline_en: String,
    pub tagline_es: String,
    pub vst3_class_id: String,
    pub status: String,
    pub latest_version: Option<String>,
    pub published_at: Option<DateTime<Utc>>,
}

pub async fn listar_plugins(bd: &PgPool) -> Resultado<Vec<Plugin>> {
    let lista = sqlx::query_as::<_, Plugin>(
        "SELECT p.slug, p.name, p.tagline_en, p.tagline_es, p.vst3_class_id, p.status,
                  r.version AS latest_version, r.published_at AS published_at
             FROM plugins p
             LEFT JOIN LATERAL (
                  SELECT version, published_at FROM releases
                   WHERE plugin_slug = p.slug AND channel = 'stable'
                   ORDER BY published_at DESC LIMIT 1
             ) r ON TRUE
            WHERE p.status <> 'hidden'
            ORDER BY p.sort_order, p.slug",
    )
    .fetch_all(bd)
    .await?;
    Ok(lista)
}

/// VIS-2026-12-28: catalogo completo para administracion (incluye hidden).
pub async fn listar_plugins_admin(bd: &PgPool) -> Resultado<Vec<Plugin>> {
    let lista = sqlx::query_as::<_, Plugin>(
        "SELECT p.slug, p.name, p.tagline_en, p.tagline_es, p.vst3_class_id, p.status,
                  r.version AS latest_version, r.published_at AS published_at
             FROM plugins p
             LEFT JOIN LATERAL (
                  SELECT version, published_at FROM releases
                   WHERE plugin_slug = p.slug AND channel = 'stable'
                   ORDER BY published_at DESC LIMIT 1
             ) r ON TRUE
            ORDER BY p.sort_order, p.slug",
    )
    .fetch_all(bd)
    .await?;
    Ok(lista)
}

/// VIS-2026-12-28: cambia el estado de un plugin (available/coming_soon/hidden).
pub async fn actualizar_estado_plugin(bd: &PgPool, slug: &str, estado: &str) -> Resultado<bool> {
    // sentinela-ok(sqlx-query-sin-macro-rs): sqlx 0.8 sin feature macros ni BD en compile-time
    let resultado = sqlx::query("UPDATE plugins SET status = $2 WHERE slug = $1")
        .bind(slug)
        .bind(estado)
        .execute(bd)
        .await?;
    Ok(resultado.rows_affected() > 0)
}

/// Fila de `GET /api/releases/latest`.
#[derive(sqlx::FromRow)]
pub struct FilaUltima {
    pub version: String,
    pub changelog_en: String,
    pub changelog_es: String,
    pub channel: String,
    pub min_supported: Option<String>,
    pub id: Uuid,
    pub filename: String,
    pub size_bytes: i64,
    pub sha256: String,
}

pub async fn ultima_version(
    bd: &PgPool,
    plugin: &str,
    os_arch: &str,
) -> Resultado<Option<FilaUltima>> {
    let fila = sqlx::query_as::<_, FilaUltima>(
        "SELECT r.version, r.changelog_en, r.changelog_es, r.channel, r.min_supported,
                  a.id, a.filename, a.size_bytes, a.sha256
             FROM releases r
             JOIN release_artifacts a ON a.release_id = r.id
            WHERE r.plugin_slug = $1 AND r.channel = 'stable' AND a.os_arch = $2
            ORDER BY r.published_at DESC LIMIT 1",
    )
    .bind(plugin)
    .bind(os_arch)
    .fetch_optional(bd)
    .await?;
    Ok(fila)
}

#[derive(sqlx::FromRow)]
pub struct Versiones {
    pub version: String,
    pub channel: String,
    pub changelog_en: String,
    pub changelog_es: String,
    pub published_at: DateTime<Utc>,
}

pub async fn versiones_plugin(bd: &PgPool, slug: &str) -> Resultado<Vec<Versiones>> {
    let versiones = sqlx::query_as::<_, Versiones>(
        "SELECT version, channel, changelog_en, changelog_es, published_at FROM releases
          WHERE plugin_slug = $1 ORDER BY published_at DESC",
    )
    .bind(slug)
    .fetch_all(bd)
    .await?;
    Ok(versiones)
}

#[derive(sqlx::FromRow)]
pub struct Fichero {
    pub storage_key: String,
    pub filename: String,
}

pub async fn fichero_artefacto(bd: &PgPool, id: Uuid) -> Resultado<Option<Fichero>> {
    let fichero = sqlx::query_as::<_, Fichero>(
        "SELECT storage_key, filename FROM release_artifacts WHERE id = $1",
    )
    .bind(id)
    .fetch_optional(bd)
    .await?;
    Ok(fichero)
}