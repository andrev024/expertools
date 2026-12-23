-- Actualiza el nombre comercial visible sin cambiar el slug tecnico de la cuenta.
BEGIN;

UPDATE ferreteria
SET nombre_comercial = 'TOOL360'
WHERE slug = 'expertools';

COMMIT;
