-- Rollback: Pulso y Separador vuelven a 'hidden' como en el seed.
UPDATE plugins SET status = 'hidden'
WHERE slug IN ('pulso', 'separador') AND status = 'available';
