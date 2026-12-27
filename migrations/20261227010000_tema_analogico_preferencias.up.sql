-- El tema analogico llego al cliente y a la validacion del request, pero la
-- constraint de user_preferences seguia sin aceptarlo: todo PUT con
-- theme='analogico' reventaba con 500 y el tema no persistia en servidor.
ALTER TABLE user_preferences DROP CONSTRAINT IF EXISTS user_preferences_theme_check;
ALTER TABLE user_preferences ADD CONSTRAINT user_preferences_theme_check
    CHECK (theme IN ('system', 'claro', 'oscuro', 'analogico'));
