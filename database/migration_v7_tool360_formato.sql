-- Aplicar una sola vez en la base activa, después de respaldarla.
-- Conserva el consecutivo si ya hay órdenes TL-* y no modifica códigos antiguos.

ALTER TABLE cotizacion
    ADD COLUMN iva_porcentaje DECIMAL(5,2) NOT NULL DEFAULT 0.00 AFTER iva;

UPDATE ferreteria f
SET f.codigo_prefijo = 'TL-',
    f.siguiente_consecutivo = COALESCE(
        (
            SELECT MAX(CAST(SUBSTRING_INDEX(os.codigo_seguimiento, '-', -1) AS UNSIGNED)) + 1
            FROM orden_servicio os
            WHERE os.ferreteria_id = f.id
              AND os.codigo_seguimiento LIKE 'TL-%'
        ),
        0
    )
WHERE f.slug = 'expertools';
