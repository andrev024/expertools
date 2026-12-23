import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { apiFetch, apiFetchBlob } from '../api';
import { formatearEstado, formatearTipoOrden } from './textoUI';
import { formatearFechaBogota } from './fecha';

const MARGEN = 10;
const ANCHO_PAGINA = 297;
const ANCHO_CONTENIDO = ANCHO_PAGINA - MARGEN * 2;
const COLOR_TURQUESA = [7, 126, 118];
const COLOR_TEXTO = [31, 65, 63];

function formatearMoneda(valor) {
  return `$${Number(valor || 0).toLocaleString('es-CO')}`;
}

function convertirBlobADataUrl(blob) {
  return new Promise((resolve, reject) => {
    const lector = new FileReader();
    lector.onload = () => {
      if (typeof lector.result !== 'string') {
        reject(new Error('No se pudo leer el logo del comprobante'));
        return;
      }
      resolve(lector.result);
    };
    lector.onerror = () => reject(new Error('No se pudo leer el logo del comprobante'));
    lector.readAsDataURL(blob);
  });
}

async function cargarLogoDataUrl() {
  const blob = await apiFetchBlob('marca_logo.php');
  return convertirBlobADataUrl(blob);
}

async function cargarLogoPredeterminado() {
  const respuesta = await fetch('/logo-expertools.png');
  if (!respuesta.ok) {
    throw new Error('No se pudo cargar el logo de Tool360');
  }
  return convertirBlobADataUrl(await respuesta.blob());
}

function dibujarTituloSeccion(doc, titulo, y) {
  doc.setFillColor(...COLOR_TURQUESA);
  doc.roundedRect(MARGEN, y, ANCHO_CONTENIDO, 6, 1, 1, 'F');
  doc.setFont(undefined, 'bold');
  doc.setFontSize(8);
  doc.setTextColor(255, 255, 255);
  doc.text(titulo.toUpperCase(), MARGEN + 3, y + 4.2);
  doc.setTextColor(...COLOR_TEXTO);
  return y + 7;
}

function valorCelda(valor) {
  return valor == null || valor === '' ? '—' : String(valor);
}

// Trae la cotización más reciente de una orden, o null si aún no tiene.
export async function obtenerCotizacionOrden(ordenId) {
  try {
    return await apiFetch(`cotizacion.php?orden_id=${ordenId}`);
  } catch {
    return null;
  }
}

export async function generarFacturaOrdenPdf({ orden, cotizacion }) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const marca = await apiFetch('marca.php');
  const logo = marca.tiene_logo ? await cargarLogoDataUrl() : await cargarLogoPredeterminado();
  const fechaIngreso = orden.fecha_ingreso
    ? formatearFechaBogota(orden.fecha_ingreso)
    : new Date().toLocaleString('es-CO', { timeZone: 'America/Bogota' });

  doc.setProperties({ title: `Orden de trabajo ${orden.codigo_seguimiento || ''}`, subject: 'Diagnóstico y cotización Tool360' });
  doc.addImage(logo, logo.startsWith('data:image/jpeg') ? 'JPEG' : 'PNG', MARGEN, 7, 40, 26);

  doc.setFont(undefined, 'bold');
  doc.setFontSize(15);
  doc.setTextColor(...COLOR_TEXTO);
  doc.text(marca.nombre_comercial || 'TOOL360', 55, 13);
  doc.setFont(undefined, 'normal');
  if (marca.slug === 'expertools') {
    doc.setFontSize(7);
    doc.text('Juan Felipe Piragauta Caceres', 55, 18);
    doc.text('Fundador | Director Comercial y Técnico', 55, 22);
    doc.text('320 350 0815 · jfelipe.pr@gmail.com', 55, 26);
    doc.text('Servicio técnico a domicilio', 55, 30);
  } else {
    doc.setFontSize(8);
    doc.text([marca.telefono, marca.direccion].filter(Boolean).join(' · '), 55, 19, { maxWidth: 105 });
  }

  doc.setFont(undefined, 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...COLOR_TURQUESA);
  doc.text('ORDEN DE TRABAJO', ANCHO_PAGINA - MARGEN, 12, { align: 'right' });
  doc.setFontSize(9);
  doc.text('DIAGNÓSTICO Y COTIZACIÓN', ANCHO_PAGINA - MARGEN, 18, { align: 'right' });
  doc.setFont(undefined, 'normal');
  doc.setTextColor(...COLOR_TEXTO);
  doc.setFontSize(8);
  doc.text(`OT N°: ${orden.codigo_seguimiento || ''}`, ANCHO_PAGINA - MARGEN, 25, { align: 'right' });
  doc.text(`Fecha / hora: ${fechaIngreso}`, ANCHO_PAGINA - MARGEN, 30, { align: 'right' });

  let y = 35;
  y = dibujarTituloSeccion(doc, 'Datos del cliente', y);
  autoTable(doc, {
    startY: y,
    margin: { left: MARGEN, right: MARGEN },
    theme: 'grid',
    body: [
      ['Nombre', valorCelda(orden.cliente_nombre), 'Empresa', valorCelda(orden.cliente_empresa)],
      ['NIT / CC', valorCelda(orden.cliente_cedula), 'Teléfono', valorCelda(orden.cliente_telefono)],
      ['Correo', valorCelda(orden.cliente_correo), 'Dirección', valorCelda(orden.cliente_direccion)],
    ],
    styles: { fontSize: 7, cellPadding: 1.2, textColor: COLOR_TEXTO, lineColor: [215, 227, 225] },
    columnStyles: {
      0: { cellWidth: 22, fontStyle: 'bold', fillColor: [231, 244, 242] },
      1: { cellWidth: 115 },
      2: { cellWidth: 22, fontStyle: 'bold', fillColor: [231, 244, 242] },
      3: { cellWidth: 118 },
    },
  });
  y = doc.lastAutoTable.finalY + 3;

  y = dibujarTituloSeccion(doc, 'Datos del equipo', y);
  autoTable(doc, {
    startY: y,
    margin: { left: MARGEN, right: MARGEN },
    theme: 'grid',
    body: [
      ['Clase', valorCelda(orden.articulo_tipo), 'Marca', valorCelda(orden.marca), 'Modelo', valorCelda(orden.modelo)],
      ['N° serial', valorCelda(orden.articulo_serial), 'Estado', formatearEstado(orden.estado_actual), 'Servicio', formatearTipoOrden(orden.tipo)],
    ],
    styles: { fontSize: 7, cellPadding: 1.2, textColor: COLOR_TEXTO, lineColor: [215, 227, 225] },
    columnStyles: {
      0: { cellWidth: 19, fontStyle: 'bold', fillColor: [231, 244, 242] },
      1: { cellWidth: 73 },
      2: { cellWidth: 18, fontStyle: 'bold', fillColor: [231, 244, 242] },
      3: { cellWidth: 52 },
      4: { cellWidth: 18, fontStyle: 'bold', fillColor: [231, 244, 242] },
      5: { cellWidth: 97 },
    },
  });
  y = doc.lastAutoTable.finalY + 3;

  y = dibujarTituloSeccion(doc, 'Accesorios recibidos', y);
  const accesorios = Array.isArray(orden.accesorios)
    ? orden.accesorios.map((accesorio) => [accesorio.nombre, accesorio.descripcion].filter(Boolean).join(' — ')).filter(Boolean)
    : [];
  const textoAccesorios = accesorios.length ? accesorios.join(' · ') : '—';
  const lineasAccesorios = doc.splitTextToSize(textoAccesorios, ANCHO_CONTENIDO - 6);
  const altoAccesorios = Math.max(7, lineasAccesorios.length * 3.5 + 2);
  doc.setDrawColor(215, 227, 225);
  doc.roundedRect(MARGEN, y, ANCHO_CONTENIDO, altoAccesorios, 1, 1);
  doc.setFont(undefined, 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...COLOR_TEXTO);
  doc.text(lineasAccesorios, MARGEN + 3, y + 4.5);
  y += altoAccesorios + 3;

  y = dibujarTituloSeccion(doc, 'Dictamen técnico', y);
  const dictamen = cotizacion?.dictamen || '';
  const lineasDictamen = doc.splitTextToSize(dictamen || 'Pendiente de diagnóstico', ANCHO_CONTENIDO - 6);
  const altoDictamen = Math.max(8, lineasDictamen.length * 3.5 + 3);
  if (y + altoDictamen + 34 > doc.internal.pageSize.getHeight() - 8) {
    doc.addPage();
    y = 12;
  }
  doc.setDrawColor(215, 227, 225);
  doc.roundedRect(MARGEN, y, ANCHO_CONTENIDO, altoDictamen, 1, 1);
  doc.setFont(undefined, 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...COLOR_TEXTO);
  doc.text(lineasDictamen, MARGEN + 3, y + 4.5);
  y += altoDictamen + 3;

  y = dibujarTituloSeccion(doc, 'Repuestos y servicios', y);
  const repuestos = Array.isArray(cotizacion?.repuestos) ? cotizacion.repuestos : [];
  const filasRepuestos = repuestos.length
    ? repuestos.map((repuesto, indice) => [
      String(indice + 1),
      repuesto.codigo || repuesto.descripcion || '',
      String(repuesto.cantidad ?? ''),
      repuesto.referencia || '',
      formatearMoneda(repuesto.montoUnitario),
      formatearMoneda(Number(repuesto.cantidad || 0) * Number(repuesto.montoUnitario || 0)),
    ])
    : [['1', '', '', '', '', ''], ['2', '', '', '', '', ''], ['3', '', '', '', '', '']];
  autoTable(doc, {
    startY: y,
    margin: { left: MARGEN, right: MARGEN },
    head: [['Ítem', 'Código', 'Cantidad', 'Descripción', 'Precio unit.', 'Precio total']],
    body: filasRepuestos,
    theme: 'grid',
    styles: { fontSize: 7, cellPadding: 1.2, textColor: COLOR_TEXTO, lineColor: [215, 227, 225] },
    headStyles: { fillColor: COLOR_TURQUESA, textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 13, halign: 'center' },
      1: { cellWidth: 31 },
      2: { cellWidth: 24, halign: 'center' },
      3: { cellWidth: 117 },
      4: { cellWidth: 44, halign: 'right' },
      5: { cellWidth: 48, halign: 'right' },
    },
  });
  y = doc.lastAutoTable.finalY + 2;

  const subtotalCalculado = repuestos.reduce(
    (total, repuesto) => total + Number(repuesto.cantidad || 0) * Number(repuesto.montoUnitario || 0),
    0,
  );
  const subtotal = Number(cotizacion?.subtotal ?? subtotalCalculado);
  const ivaPorcentaje = Number(cotizacion?.iva_porcentaje || 0);
  const iva = Number(cotizacion?.iva ?? Math.round(subtotal * ivaPorcentaje) / 100);
  const total = Number(cotizacion?.monto ?? subtotal + iva);
  const filasTotales = [
    ['Subtotal', formatearMoneda(subtotal)],
    [`IVA (${ivaPorcentaje}%)`, formatearMoneda(iva)],
    ['Total', formatearMoneda(total)],
  ];
  if (Number(cotizacion?.abono || 0) > 0) {
    filasTotales.push(['Abono requerido', formatearMoneda(cotizacion.abono)]);
  }
  if (y + 38 > doc.internal.pageSize.getHeight() - 8) {
    doc.addPage();
    y = 12;
  }
  autoTable(doc, {
    startY: y,
    margin: { left: 165, right: MARGEN },
    body: filasTotales,
    theme: 'grid',
    styles: { fontSize: 7, cellPadding: 1.1, textColor: COLOR_TEXTO, lineColor: [215, 227, 225] },
    columnStyles: {
      0: { cellWidth: 78, fontStyle: 'bold' },
      1: { cellWidth: 44, halign: 'right' },
    },
    didParseCell(data) {
      if (data.row.index === filasTotales.length - 1 && data.row.raw?.[0] === 'Total') {
        data.cell.styles.fillColor = [231, 244, 242];
        data.cell.styles.fontStyle = 'bold';
      }
    },
  });
  y = doc.lastAutoTable.finalY + 9;

  if (y + 22 > doc.internal.pageSize.getHeight() - 8) {
    doc.addPage();
    y = 18;
  }
  doc.setDrawColor(100, 120, 118);
  doc.line(MARGEN, y, 132, y);
  doc.line(165, y, ANCHO_PAGINA - MARGEN, y);
  doc.setFontSize(8);
  doc.setTextColor(...COLOR_TEXTO);
  doc.text('Firma / autorización del cliente', MARGEN, y + 5);
  doc.text('Responsable técnico', 165, y + 5);
  return doc;
}

export async function descargarFacturaOrden({ orden, cotizacion, sufijo }) {
  const doc = await generarFacturaOrdenPdf({ orden, cotizacion });
  const nombre = `Orden-de-trabajo-${orden.codigo_seguimiento || orden.id}${sufijo ? `-${sufijo}` : ''}.pdf`;
  doc.save(nombre);
}
