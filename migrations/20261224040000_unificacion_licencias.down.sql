-- UNIF-2026-12-24 (reversa): retira el trasplante de licencias/suscripciones.
DROP TABLE IF EXISTS error_reports;
DROP TABLE IF EXISTS release_artifacts;
DROP TABLE IF EXISTS releases;
DROP TABLE IF EXISTS plugins;
DROP TABLE IF EXISTS devices;
DROP TABLE IF EXISTS subscriptions;
DROP TABLE IF EXISTS trials;
DROP TABLE IF EXISTS plugin_auth_codes;
ALTER TABLE users DROP COLUMN IF EXISTS preferred_locale;