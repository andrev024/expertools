-- Aplicar una sola vez en la base PostgreSQL activa, después de respaldarla.
-- Conserva el consecutivo si ya hay órdenes TL-* y no modifica códigos antiguos.

BEGIN;

ALTER TABLE cotizacion
    ADD COLUMN IF NOT EXISTS iva_porcentaje NUMERIC(5,2) NOT NULL DEFAULT 0.00;

UPDATE ferreteria AS f
SET codigo_prefijo = 'TL-',
    siguiente_consecutivo = COALESCE(
        (
            SELECT MAX(SUBSTRING(os.codigo_seguimiento FROM '^TL-([0-9]+)$')::INTEGER) + 1
            FROM orden_servicio AS os
            WHERE os.ferreteria_id = f.id
              AND os.codigo_seguimiento ~ '^TL-[0-9]+$'
        ),
        0
    )
WHERE f.slug = 'expertools';

COMMIT;
