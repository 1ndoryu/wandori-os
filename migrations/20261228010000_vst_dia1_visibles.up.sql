-- Decision de alcance 2026-12-27 (usuaria): los cuatro VST figuran
-- visibles desde el dia 1. El seed dejo a Pulso y Separador en 'hidden';
-- esta migracion los pasa a 'available' al desplegar en el corte F4.
UPDATE plugins SET status = 'available'
WHERE slug IN ('pulso', 'separador') AND status = 'hidden';
