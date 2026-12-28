-- TERM-ICON-2026-12-28: ediciones privadas del editor de iconos por cuenta.
-- Sin fila en user_preferences o JSON vacío = el usuario no ha editado nada.
ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS icon_edits JSONB NOT NULL DEFAULT '{}'::jsonb;
