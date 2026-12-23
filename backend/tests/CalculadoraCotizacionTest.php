<?php

use App\CalculadoraCotizacion;
use PHPUnit\Framework\TestCase;

class CalculadoraCotizacionTest extends TestCase
{
    public function testCalculaSubtotalIvaYTotal(): void
    {
        $totales = CalculadoraCotizacion::calcularTotales(100000, 19);

        $this->assertSame([
            'subtotal' => 100000.0,
            'iva' => 19000.0,
            'monto' => 119000.0,
        ], $totales);
    }

    public function testNoAgregaIvaCuandoElPorcentajeEsCero(): void
    {
        $totales = CalculadoraCotizacion::calcularTotales(100000, 0);

        $this->assertSame(0.0, $totales['iva']);
        $this->assertSame(100000.0, $totales['monto']);
    }

    public function testRechazaUnPorcentajeFueraDelRango(): void
    {
        $this->expectException(InvalidArgumentException::class);

        CalculadoraCotizacion::calcularTotales(100000, 101);
    }
}
