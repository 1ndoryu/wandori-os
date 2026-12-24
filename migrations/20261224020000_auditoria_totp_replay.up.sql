-- AUD F1/F4: paso TOTP ya aceptado (anti-replay de codigos de un solo uso).
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_last_used_step BIGINT;
