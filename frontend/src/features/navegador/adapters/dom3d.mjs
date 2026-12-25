/**
 * Adapter DOM/Window para la escena WebGL 3D del Navegador.
 * La escena vive dentro de una ventana del OS: las medidas salen del lienzo
 * (no de la ventana del navegador) para que enmarque y gire bien al
 * redimensionar la ventana del escritorio.
 */

export function crearCanvas2d(ancho, alto) {
  const cv = document.createElement('canvas');
  cv.width = ancho;
  cv.height = alto;
  return cv;
}

export function dprSeguro(max = 1.25) {
  return Math.min(window.devicePixelRatio || 1, max);
}

/** Medidas de la escena: manda el elemento (lienzo o su padre), no window. */
export function medidasVentana(el) {
  const ancho = Math.max(1, Math.round(el?.clientWidth || el?.width || window.innerWidth));
  const alto = Math.max(1, Math.round(el?.clientHeight || el?.height || window.innerHeight));
  return { ancho, alto, aspecto: ancho / alto };
}

export function pestanaOculta() {
  return document.hidden;
}

export function fijarFondoDocumento(color) {
  // El color entra como token CSS; la hoja de estilos decide donde se aplica.
  if (document.body) document.body.style.setProperty('--fondo-escena', color);
}

export function suscribirVentana(tipo, fn, opciones) {
  window.addEventListener(tipo, fn, opciones);
  return () => window.removeEventListener(tipo, fn, opciones);
}

/** Avisa cuando cambia el tamano del elemento (ventana del OS redimensionada). */
export function observarTamano(el, fn) {
  if (typeof ResizeObserver === 'undefined') {
    return suscribirVentana('resize', fn);
  }
  const ro = new ResizeObserver(() => fn());
  ro.observe(el);
  return () => ro.disconnect();
}
