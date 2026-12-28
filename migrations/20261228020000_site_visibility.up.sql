-- VIS-2026-12-28: visibilidad administrable de apps, enlaces fijos del aside y paginas.
-- Solo guarda desviaciones (sin fila = publico por defecto).
CREATE TABLE IF NOT EXISTS site_visibility (
    scope      TEXT NOT NULL CHECK (scope IN ('app', 'aside', 'page')),
    key        TEXT NOT NULL,
    is_public  BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (scope, key)
);
