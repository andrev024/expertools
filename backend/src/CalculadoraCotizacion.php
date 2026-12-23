<?php

namespace App;

class CalculadoraCotizacion
{
    /**
     * @return array{subtotal: float, iva: float, monto: float}
     */
    public static function calcularTotales(float $subtotal, float $ivaPorcentaje): array
    {
        if (!is_finite($subtotal) || $subtotal < 0) {
            throw new \InvalidArgumentException('El subtotal debe ser un valor válido');
        }
        if (!is_finite($ivaPorcentaje) || $ivaPorcentaje < 0 || $ivaPorcentaje > 100) {
            throw new \InvalidArgumentException('El IVA debe estar entre 0 y 100 por ciento');
        }

        $iva = round($subtotal * $ivaPorcentaje / 100, 2);

        return [
            'subtotal' => round($subtotal, 2),
            'iva' => $iva,
            'monto' => round($subtotal + $iva, 2),
        ];
    }
}
