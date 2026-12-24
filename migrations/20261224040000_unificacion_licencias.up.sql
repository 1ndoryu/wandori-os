-- UNIF-2026-12-24: trasplante desde WANDORIUS (suscripciones, licencias VST,
-- dispositivos, catalogo de plugins/releases y reportes). Reutiliza la tabla
-- de usuarios y la de eventos Stripe de WANDORI-OS; no recrea cuentas.

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS preferred_locale TEXT NOT NULL DEFAULT 'en'
        CHECK (preferred_locale IN ('en', 'es'));

CREATE TABLE IF NOT EXISTS plugin_auth_codes (
    code_hash      TEXT PRIMARY KEY,
    user_id        UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    machine_hash   TEXT NOT NULL,
    device_name    TEXT NOT NULL,
    os_info        TEXT NOT NULL,
    code_challenge TEXT NOT NULL,
    expires_at     TIMESTAMPTZ NOT NULL,
    used_at        TIMESTAMPTZ,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS trials (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    machine_hash TEXT NOT NULL UNIQUE,
    started_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ends_at      TIMESTAMPTZ NOT NULL,
    revoked_at   TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS subscriptions (
    id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id                UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    stripe_customer_id     TEXT NOT NULL UNIQUE,
    stripe_subscription_id TEXT UNIQUE,
    status                 TEXT NOT NULL CHECK (status IN ('incomplete','active','past_due','canceled','unpaid')),
    current_period_end     TIMESTAMPTZ,
    cancel_at_period_end   BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS devices (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id            UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    machine_hash       TEXT NOT NULL,
    device_name        TEXT NOT NULL,
    os_info            TEXT NOT NULL,
    refresh_token_hash TEXT NOT NULL UNIQUE,
    last_seen_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    revoked_at         TIMESTAMPTZ,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, machine_hash)
);
CREATE INDEX IF NOT EXISTS idx_devices_user_active ON devices (user_id) WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS plugins (
    slug          TEXT PRIMARY KEY,
    name          TEXT NOT NULL,
    tagline_en    TEXT NOT NULL,
    tagline_es    TEXT NOT NULL,
    vst3_class_id TEXT NOT NULL UNIQUE,
    status        TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available','coming_soon','hidden')),
    sort_order    INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS releases (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    plugin_slug   TEXT NOT NULL REFERENCES plugins(slug) ON DELETE CASCADE,
    version       TEXT NOT NULL,
    channel       TEXT NOT NULL DEFAULT 'stable' CHECK (channel IN ('stable','beta')),
    changelog_en  TEXT NOT NULL,
    changelog_es  TEXT NOT NULL,
    min_supported TEXT,
    published_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (plugin_slug, version, channel)
);

CREATE TABLE IF NOT EXISTS release_artifacts (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    release_id   UUID NOT NULL REFERENCES releases(id) ON DELETE CASCADE,
    os_arch      TEXT NOT NULL DEFAULT 'win-x64',
    format       TEXT NOT NULL CHECK (format IN ('installer_exe','suite_exe','vst3_zip')),
    filename     TEXT NOT NULL,
    storage_key  TEXT NOT NULL,
    size_bytes   BIGINT NOT NULL,
    sha256       TEXT NOT NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (release_id, os_arch, format)
);

CREATE TABLE IF NOT EXISTS error_reports (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tipo        TEXT NOT NULL CHECK (tipo IN ('js','promesa','render','panico','error','aviso')),
    mensaje     TEXT NOT NULL CHECK (char_length(mensaje) BETWEEN 1 AND 2000),
    producto    TEXT,
    slug        TEXT,
    version     TEXT,
    so          TEXT,
    recibido_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_error_reports_recibido ON error_reports (recibido_at DESC);

-- Seed idempotente de los 4 VST (class ids congelados). Pulso y Separador
-- quedan 'hidden' como en WANDORIUS 0003: no listan hasta estar listos.
INSERT INTO plugins (slug, name, tagline_en, tagline_es, vst3_class_id, status, sort_order) VALUES
    ('replica', 'Replica', 'Faithful tape-style delay for your DAW', 'Retardo fiel estilo cinta para tu DAW', 'SorfeldReplica01', 'available', 1),
    ('gramo', 'Gramo', 'Granular textures, instantly playable', 'Texturas granulares, listas para tocar', 'SorfeldGramo0001', 'available', 2),
    ('pulso', 'Pulso', 'Rhythmic pulse and groove engine', 'Motor de pulso y groove ritmico', 'SorfeldPulso0001', 'hidden', 3),
    ('separador', 'Separador', 'Stem separation, coming soon', 'Separacion de stems, proximamente', 'SorfeldSeparad01', 'hidden', 4)
ON CONFLICT (slug) DO NOTHING;