-- Revierte la separacion recombinando los hashes legado.
DROP INDEX IF EXISTS idx_auth_sessions_token_hash_unique;

UPDATE auth_sessions
SET token_hash = token_hash || ':' || csrf_hash
WHERE csrf_hash IS NOT NULL;

ALTER TABLE auth_sessions DROP COLUMN IF EXISTS csrf_hash;
CREATE INDEX IF NOT EXISTS idx_auth_sessions_token_hash ON auth_sessions(token_hash);
