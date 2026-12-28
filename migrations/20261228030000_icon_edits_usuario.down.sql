-- TERM-ICON-2026-12-28: retirar las ediciones de iconos por cuenta.
ALTER TABLE user_preferences DROP COLUMN IF EXISTS icon_edits;
