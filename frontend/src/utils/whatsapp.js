// Normaliza un teléfono colombiano de 10 dígitos (celular) al formato
// internacional que espera wa.me (57XXXXXXXXXX). Si no aplica, lo deja igual.
export function telefonoWhatsapp(telefono) {
  const soloDigitos = String(telefono || '').replace(/\D/g, '');
  return soloDigitos.length === 10 && soloDigitos.startsWith('3') ? `57${soloDigitos}` : soloDigitos;
}


// Formatea la lista de accesorios de un artículo para incluirla en un mensaje de WhatsApp.
export function formatearAccesorios(accesorios) {
  if (Array.isArray(accesorios)) {
    return accesorios
      .map((accesorio) => `- ${accesorio.nombre}${accesorio.descripcion ? `: ${accesorio.descripcion}` : ''}`)
      .join('\n');
  }
  return accesorios || '';
}

// Abre (o navega) una ventana ya creada hacia WhatsApp con el mensaje dado.
export function abrirWhatsapp(ventana, telefono, mensaje) {
  const numero = telefonoWhatsapp(telefono);
  const texto = encodeURIComponent(mensaje);
  // wa.me intenta abrir primero la app instalada (celular o escritorio) y si no
  // detecta ninguna, cae a web.whatsapp.com — esto da la mejor experiencia (abre la
  // app de escritorio directo), pero si el PC tiene instalado el WhatsApp Desktop
  // "clasico" (instalador .exe viejo de whatsapp.com, no el de Microsoft Store), ese
  // ejecutable tiene un bug conocido: decodifica el texto recibido por el protocolo
  // whatsapp:// con el codepage local de Windows en vez de UTF-8, y corrompe TODOS
  // los emojis del mensaje ya enviado. La solucion real es actualizar/reinstalar
  // WhatsApp Desktop desde Microsoft Store (ese si soporta Unicode correctamente en
  // la activacion por protocolo); no hay forma de arreglarlo desde este codigo porque
  // el navegador no controla como el ejecutable externo interpreta el texto recibido.
  const url = `https://wa.me/${numero}?text=${texto}`;
  if (ventana) {
    ventana.location.href = url;
  } else {
    window.location.assign(url);
  }
}
