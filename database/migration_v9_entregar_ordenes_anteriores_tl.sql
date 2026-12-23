-- Aplicar después de respaldar la base y pausar temporalmente las escrituras.
-- Marca como entregadas las órdenes anteriores al prefijo TL de la cuenta expertools.
-- No modifica órdenes con código TL-* ni vuelve a registrar órdenes ya entregadas.

BEGIN;

INSERT INTO historial_estado (orden_id, estado, comentario, usuario_id)
SELECT
    os.id,
    'entregado',
    'Marcada como entregada al cerrar las órdenes anteriores a la numeración TL.',
    NULL
FROM orden_servicio AS os
JOIN ferreteria AS f ON f.id = os.ferreteria_id
WHERE f.slug = 'expertools'
  AND UPPER(os.codigo_seguimiento) NOT LIKE 'TL-%'
  AND LOWER(os.estado_actual) <> 'entregado';

UPDATE orden_servicio
SET estado_actual = 'entregado',
    fecha_entrega = COALESCE(fecha_entrega, CURRENT_TIMESTAMP)
WHERE ferreteria_id = (SELECT id FROM ferreteria WHERE slug = 'expertools')
  AND UPPER(codigo_seguimiento) NOT LIKE 'TL-%'
  AND LOWER(estado_actual) <> 'entregado';

COMMIT;
