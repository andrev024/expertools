<?php

require_once __DIR__ . '/../src/bootstrap.php';

use App\Database;
use App\Middleware;
use App\GeneradorCodigo;

header('Content-Type: application/json; charset=utf-8');

$usuarioAuth = Middleware::requireAuth(['recepcion', 'tecnico', 'admin']);
$ferreteriaId = (int) $usuarioAuth->ferreteria_id;

$pdo = Database::getConnection();
$metodo = $_SERVER['REQUEST_METHOD'];

if ($metodo === 'POST') {
    if (!in_array($usuarioAuth->rol, ['recepcion', 'admin'])) {
        http_response_code(403);
        echo json_encode(['error' => 'Solo recepción puede crear órdenes']);
        exit;
    }
    crearOrden($pdo, $usuarioAuth);
} elseif ($metodo === 'PATCH') {
    actualizarUbicacion($pdo, $usuarioAuth);
} elseif ($metodo === 'GET') {
    listarOrdenes($pdo, $ferreteriaId);
} else {
    http_response_code(405);
    echo json_encode(['error' => 'Método no permitido']);
}

function crearOrden(\PDO $pdo, object $usuarioAuth): void
{
    $datos = json_decode(file_get_contents('php://input'), true);

    $articuloId = $datos['articulo_id'] ?? null;
    $tipo = $datos['tipo'] ?? 'reparacion';
    $ordenOriginalId = $datos['orden_original_id'] ?? null;
    $ubicacion = trim((string) ($datos['ubicacion'] ?? ''));
    $cliente = is_array($datos['cliente'] ?? null) ? $datos['cliente'] : null;
    $articulo = is_array($datos['articulo'] ?? null) ? $datos['articulo'] : null;

    if (!$articuloId) {
        http_response_code(400);
        echo json_encode(['error' => 'articulo_id es requerido']);
        return;
    }

    $stmtPropiedad = $pdo->prepare(
        'SELECT c.id AS cliente_id
         FROM articulo a
         JOIN cliente c ON c.id = a.cliente_id
         WHERE a.id = ? AND c.ferreteria_id = ?'
    );
    $stmtPropiedad->execute([$articuloId, (int) $usuarioAuth->ferreteria_id]);
    $propiedadArticulo = $stmtPropiedad->fetch();
    if (!$propiedadArticulo) {
        http_response_code(404);
        echo json_encode(['error' => 'Artículo no encontrado']);
        return;
    }

    if ($cliente && !empty($cliente['id']) && (int) $cliente['id'] !== (int) $propiedadArticulo['cliente_id']) {
        http_response_code(400);
        echo json_encode(['error' => 'El cliente no corresponde al artículo']);
        return;
    }

    if ($articulo && !empty($articulo['id']) && (int) $articulo['id'] !== (int) $articuloId) {
        http_response_code(400);
        echo json_encode(['error' => 'El artículo no corresponde a la orden']);
        return;
    }

    if ($ordenOriginalId) {
        $stmtOrdenOriginal = $pdo->prepare(
            'SELECT os.id
             FROM orden_servicio os
             JOIN articulo a ON a.id = os.articulo_id
             JOIN cliente c ON c.id = a.cliente_id
             WHERE os.id = ? AND c.ferreteria_id = ?'
        );
        $stmtOrdenOriginal->execute([$ordenOriginalId, (int) $usuarioAuth->ferreteria_id]);
        if (!$stmtOrdenOriginal->fetchColumn()) {
            http_response_code(404);
            echo json_encode(['error' => 'Orden original no encontrada']);
            return;
        }
    }

    $pdo->beginTransaction();

    try {
        $ferreteriaId = (int) $usuarioAuth->ferreteria_id;
        $codigoSeguimiento = GeneradorCodigo::generarCodigoSeguimiento($pdo, $ferreteriaId);

        if ($cliente && !empty($cliente['id'])) {
            $stmtCliente = $pdo->prepare(
                'UPDATE cliente SET nombre = ?, empresa = ?, correo = ?, telefono = ?, telefono_2 = ?, direccion = ?, cedula = ? WHERE id = ? AND ferreteria_id = ?'
            );
            $stmtCliente->execute([
                trim((string) ($cliente['nombre'] ?? '')) ?: null,
                trim((string) ($cliente['empresa'] ?? '')) ?: null,
                trim((string) ($cliente['correo'] ?? '')) ?: null,
                trim((string) ($cliente['telefono'] ?? '')) ?: null,
                trim((string) ($cliente['telefono_2'] ?? '')) ?: null,
                trim((string) ($cliente['direccion'] ?? '')) ?: null,
                trim((string) ($cliente['cedula'] ?? '')) ?: null,
                $cliente['id'],
                (int) $usuarioAuth->ferreteria_id,
            ]);
        }

        if ($articulo && !empty($articulo['id'])) {
            $stmtArticulo = $pdo->prepare(
                'UPDATE articulo
                 SET tipo = ?, marca = ?, modelo = ?, serial = ?
                 WHERE id = ?
                   AND cliente_id IN (
                       SELECT id FROM cliente WHERE ferreteria_id = ?
                   )'
            );
            $stmtArticulo->execute([
                trim((string) ($articulo['tipo'] ?? '')),
                trim((string) ($articulo['marca'] ?? '')) ?: null,
                trim((string) ($articulo['modelo'] ?? '')) ?: null,
                trim((string) ($articulo['serial'] ?? '')) ?: null,
                $articulo['id'],
                (int) $usuarioAuth->ferreteria_id,
            ]);
            $pdo->prepare('DELETE FROM accesorio WHERE articulo_id = ?')->execute([$articulo['id']]);
            $stmtAccesorio = $pdo->prepare('INSERT INTO accesorio (articulo_id, nombre, descripcion) VALUES (?, ?, ?)');
            foreach (($articulo['accesorios'] ?? []) as $accesorio) {
                $nombre = trim((string) ($accesorio['nombre'] ?? ''));
                if ($nombre !== '') {
                    $stmtAccesorio->execute([$articulo['id'], $nombre, trim((string) ($accesorio['descripcion'] ?? '')) ?: null]);
                }
            }
        }

        // NOTA: se usan comillas simples para el texto 'recibido', no dobles.
        // Con comillas dobles, algunos proveedores (como Aiven, que activa
        // ANSI_QUOTES) las interpretan como nombre de columna en vez de texto.
        $stmt = $pdo->prepare(
            "INSERT INTO orden_servicio
                     (ferreteria_id, codigo_seguimiento, articulo_id, tipo, orden_original_id, estado_actual, ubicacion_actual, fecha_ingreso)
                 VALUES (?, ?, ?, ?, ?, 'recibido', ?, NOW())"
        );
        $stmt->execute([$ferreteriaId, $codigoSeguimiento, $articuloId, $tipo, $ordenOriginalId, $ubicacion ?: null]);
        $ordenId = Database::getLastInsertId($pdo, 'orden_servicio');

        $stmtHistorial = $pdo->prepare(
            "INSERT INTO historial_estado (orden_id, estado, comentario, usuario_id)
             VALUES (?, 'recibido', ?, ?)"
        );
        $agregadorNombres = $pdo->getAttribute(\PDO::ATTR_DRIVER_NAME) === 'pgsql'
            ? "STRING_AGG(nombre, ', ')"
            : "GROUP_CONCAT(nombre SEPARATOR ', ')";
        $stmtAccesorios = $pdo->prepare(
            "SELECT {$agregadorNombres}
             FROM accesorio
             WHERE articulo_id = ?"
        );
        $stmtAccesorios->execute([$articuloId]);
        $accesorios = trim((string) ($stmtAccesorios->fetchColumn() ?: ''));
        $comentarioRecepcion = 'Articulo recibido en recepcion';
        if ($accesorios !== '') {
            $comentarioRecepcion .= ". Accesorios: {$accesorios}";
        }
        $stmtHistorial->execute([$ordenId, $comentarioRecepcion, $usuarioAuth->sub]);

        $pdo->commit();

        http_response_code(201);
        echo json_encode([
            'id' => $ordenId,
            'codigo_seguimiento' => $codigoSeguimiento,
            'estado_actual' => 'recibido',
            'fecha_ingreso' => date('Y-m-d H:i:s'),
        ]);
    } catch (\Exception $e) {
        $pdo->rollBack();
        http_response_code(500);
        echo json_encode(['error' => 'No se pudo crear la orden']);
    }
}

function listarOrdenes(\PDO $pdo, int $ferreteriaId): void
{
    try {
        $agregadorJson = $pdo->getAttribute(\PDO::ATTR_DRIVER_NAME) === 'pgsql'
            ? "COALESCE((SELECT JSON_AGG(JSON_BUILD_OBJECT('nombre', ac.nombre, 'descripcion', ac.descripcion)) FROM accesorio ac WHERE ac.articulo_id = a.id), '[]'::json)"
            : "COALESCE((SELECT JSON_ARRAYAGG(JSON_OBJECT('nombre', ac.nombre, 'descripcion', ac.descripcion)) FROM accesorio ac WHERE ac.articulo_id = a.id), JSON_ARRAY())";
        $extraerUbicacion = $pdo->getAttribute(\PDO::ATTR_DRIVER_NAME) === 'pgsql'
            ? "REGEXP_REPLACE(h.comentario, '(?s)^.*Ubicacion: ', '')"
            : "SUBSTRING_INDEX(h.comentario, 'Ubicacion: ', -1)";

        $stmt = $pdo->prepare(
                "SELECT os.id, os.codigo_seguimiento, os.tipo, os.estado_actual, os.fecha_ingreso,
                    COALESCE((SELECT MAX(h.fecha) FROM historial_estado h WHERE h.orden_id = os.id), os.fecha_ingreso) AS estado_desde,
                    a.tipo AS articulo_tipo, a.marca, a.modelo, a.serial AS articulo_serial,
                    {$agregadorJson} AS accesorios,
                    COALESCE(os.ubicacion_actual, (SELECT {$extraerUbicacion}
                              FROM historial_estado h
                              WHERE h.orden_id = os.id AND h.comentario LIKE '%Ubicacion:%'
                              ORDER BY h.fecha DESC LIMIT 1), '') AS ubicacion,
                    c.nombre AS cliente_nombre, c.empresa AS cliente_empresa, c.telefono AS cliente_telefono, c.telefono_2 AS cliente_telefono_2,
                    c.correo AS cliente_correo, c.cedula AS cliente_cedula,
                    c.direccion AS cliente_direccion
             FROM orden_servicio os
             JOIN articulo a ON a.id = os.articulo_id
             JOIN cliente c ON c.id = a.cliente_id
             WHERE c.ferreteria_id = ?
             ORDER BY os.fecha_ingreso ASC"
        );
        $stmt->execute([$ferreteriaId]);

        $ordenes = $stmt->fetchAll();
        foreach ($ordenes as &$orden) {
            $orden['accesorios'] = json_decode($orden['accesorios'] ?: '[]', true) ?: [];
        }
        unset($orden);
        echo json_encode($ordenes);
    } catch (\Exception $e) {
        error_log('Error al listar ordenes: ' . $e->getMessage());
        http_response_code(500);
        $mensaje = str_contains($e->getMessage(), "Unknown column 'os.ubicacion_actual'")
            ? 'Falta ejecutar migration_v4.sql en la base de datos'
            : (str_contains($e->getMessage(), "Table") && str_contains($e->getMessage(), 'accesorio')
                ? 'Falta ejecutar migration_v3.sql en la base de datos'
                : 'No se pudo obtener la lista de ordenes');
        echo json_encode(['error' => $mensaje]);
    }
}

function actualizarUbicacion(\PDO $pdo, object $usuarioAuth): void
{
    $datos = json_decode(file_get_contents('php://input'), true) ?: [];
    $ordenId = $datos['orden_id'] ?? null;
    $ubicacion = trim((string) ($datos['ubicacion'] ?? ''));

    if (!$ordenId || $ubicacion === '') {
        http_response_code(400);
        echo json_encode(['error' => 'orden_id y ubicación son requeridos']);
        return;
    }

    $stmt = $pdo->prepare(
        'SELECT os.estado_actual
         FROM orden_servicio os
         JOIN articulo a ON a.id = os.articulo_id
         JOIN cliente c ON c.id = a.cliente_id
         WHERE os.id = ? AND c.ferreteria_id = ?'
    );
    $stmt->execute([$ordenId, (int) $usuarioAuth->ferreteria_id]);
    $orden = $stmt->fetch();
    if (!$orden) {
        http_response_code(404);
        echo json_encode(['error' => 'Orden no encontrada']);
        return;
    }

    $stmt = $pdo->prepare(
        'UPDATE orden_servicio SET ubicacion_actual = ? WHERE id = ?'
    );
    $stmt->execute([$ubicacion, $ordenId]);

    $stmt = $pdo->prepare(
        'INSERT INTO historial_estado (orden_id, estado, comentario, usuario_id)
         VALUES (?, ?, ?, ?)'
    );
    $stmt->execute([$ordenId, $orden['estado_actual'], "Ubicacion: {$ubicacion}", $usuarioAuth->sub]);
    echo json_encode(['orden_id' => $ordenId, 'ubicacion' => $ubicacion]);
}