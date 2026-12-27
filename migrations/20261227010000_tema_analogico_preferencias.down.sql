-- Rollback: los usuarios en analogico vuelven a system antes de restaurar
-- la constraint sin analogico.
UPDATE user_preferences SET theme = 'system' WHERE theme = 'analogico';
ALTER TABLE user_preferences DROP CONSTRAINT IF EXISTS user_preferences_theme_check;
ALTER TABLE user_preferences ADD CONSTRAINT user_preferences_theme_check
    CHECK (theme IN ('system', 'claro', 'oscuro'));
