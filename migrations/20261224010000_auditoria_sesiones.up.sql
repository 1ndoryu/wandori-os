-- AUD F4: separar token_hash y csrf_hash en columnas (match exacto, sin LIKE).
-- El codigo cae al formato legado si esta migracion no se ha aplicado.
ALTER TABLE auth_sessions ADD COLUMN IF NOT EXISTS csrf_hash TEXT;

UPDATE auth_sessions
SET csrf_hash = split_part(token_hash, ':', 2)
WHERE token_hash LIKE '%:%' AND (csrf_hash IS NULL OR csrf_hash = '');

UPDATE auth_sessions
SET token_hash = split_part(token_hash, ':', 1)
WHERE token_hash LIKE '%:%';

-- El indice no unico anterior queda sustituido por el unico (mismo proposito).
DROP INDEX IF EXISTS idx_auth_sessions_token_hash;
CREATE UNIQUE INDEX IF NOT EXISTS idx_auth_sessions_token_hash_unique ON auth_sessions(token_hash);
