/* wandori.os — Creador único de iconos SVG (conjunto conmutable)
 * Toda la app crea iconos con crearIcono(nodoLucide[, tamano]); el conjunto
 * activo decide el dibujo: 'lucide' lo renderiza tal cual y 'mac1bit'
 * traduce el nodo a su equivalente del catálogo propio (rectángulos 1-bit,
 * v16 para <=24px y v24 para >24px, currentColor + fondo de superficie).
 * Si un icono no existe en Mac 1-Bit, cae a Lucide. Para un conjunto
 * futuro: añade su rama aquí, su id/etiqueta en icon-set-store y sus datos. */

import { createElement, icons, type IconNode } from 'lucide';
import { getConjuntoIconos } from './icon-set-store';
import { iconosMac1Bit, type IconoMac1Bit, type VarianteMac1Bit } from './mac1bit-data';
import { matrizAVariante, obtenerOverride } from './icon-editor-store';
import { Calavera, CalaveraMac1Bit } from './calavera';
import { Granos, GranosMac1Bit } from './gramos';
import { Separador, SeparadorMac1Bit } from './separador';
import { Task, TaskMac1Bit } from './task';
import { Terminal, TerminalMac1Bit } from './terminal';
import { Navegador, NavegadorMac1Bit } from './navegador';

const SVG_NS = 'http://www.w3.org/2000/svg';

/* Los conjuntos (registros) guardan IconNode de Lucide; el nombre Lucide se
 * recupera por identidad de referencia desde el registro oficial. Respaldo
 * por contenido (firma JSON): la identidad falla si el nodo llega de otra
 * instancia del módulo (p. ej. PanelLeft se renderizaba como Lucide). */
/* Alias de Lucide: el export obsoleto PanelLeft resuelve en el registro como
 * LayoutPanelLeft, pero los datos Mac 1-Bit lo guardan como PanelLeft. */
const aliasDeDatos: Readonly<Record<string, string>> = {
  LayoutPanelLeft: 'PanelLeft',
  /* lowAn usa Box; el catalogo Mac 1-Bit guarda el mismo cubo como Package. */
  Box: 'Package',
};

/* Iconos propios de app (sin entrada en el catalogo Lucide): su version Mac 1-Bit vive junto a
 * su nodo en calavera.ts, gramos.ts, separador.ts y task.ts (espejo de plugin-base). */
const PROPIOS = new Map<IconNode, IconoMac1Bit & { id: string }>([
  [Calavera, { id: 'Calavera', ...CalaveraMac1Bit }],
  [Granos, { id: 'Granos', ...GranosMac1Bit }],
  [Separador, { id: 'Separador', ...SeparadorMac1Bit }],
  [Task, { id: 'Task', ...TaskMac1Bit }],
  [Terminal, { id: 'Terminal', ...TerminalMac1Bit }],
  [Navegador, { id: 'Navegador', ...NavegadorMac1Bit }],
]);

const nombrePorNodo = new Map<IconNode, string>();
const nombrePorFirma = new Map<string, string>();
/* Lucide v1 repite el mismo IconNode bajo alias antiguos y nombres canonicos
 * nuevos (BarChart3/ChartColumn); si el ultimo no tiene datos Mac 1-Bit el
 * icono caia a Lucide. Preferimos siempre el nombre que si tiene datos. */
const tieneDatosMac1Bit = (nombre: string): boolean => {
  const clave = aliasDeDatos[nombre] ?? nombre;
  return iconosMac1Bit[clave] !== undefined;
};
for (const [nombre, nodo] of Object.entries(icons)) {
  const previo = nombrePorNodo.get(nodo as IconNode);
  if (previo === undefined || (!tieneDatosMac1Bit(previo) && tieneDatosMac1Bit(nombre))) {
    nombrePorNodo.set(nodo as IconNode, nombre);
  }
  const firma = JSON.stringify(nodo);
  const previoFirma = nombrePorFirma.get(firma);
  if (previoFirma === undefined || (!tieneDatosMac1Bit(previoFirma) && tieneDatosMac1Bit(nombre))) {
    nombrePorFirma.set(firma, nombre);
  }
}

function rect(x: number, y: number, ancho: number, alto: number, fill: string): SVGRectElement {
  const el = document.createElementNS(SVG_NS, 'rect');
  el.setAttribute('x', String(x));
  el.setAttribute('y', String(y));
  el.setAttribute('width', String(ancho));
  el.setAttribute('height', String(alto));
  el.setAttribute('fill', fill);
  return el;
}

export function svgMac1Bit(variante: VarianteMac1Bit, tamano: number): SVGElement {
  const lado = tamano > 24 ? 24 : 16;
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 ' + lado + ' ' + lado);
  svg.setAttribute('width', String(tamano));
  svg.setAttribute('height', String(tamano));
  svg.setAttribute('shape-rendering', 'geometricPrecision');
  svg.setAttribute('aria-hidden', 'true');
  for (const [x, y, ancho, alto] of variante.fondo) {
    svg.appendChild(rect(x, y, ancho, alto, 'var(--sistema-superficie, #ffffff)'));
  }
  for (const [x, y, ancho, alto] of variante.tinta) {
    svg.appendChild(rect(x, y, ancho, alto, 'currentColor'));
  }
  return svg;
}

export function crearIcono(icono: IconNode, tamano = 24): SVGElement {
  if (getConjuntoIconos() === 'mac1bit') {
    const clave = tamano > 24 ? 'v24' : 'v16';
    const propio = PROPIOS.get(icono);
    if (propio) {
      const overridePropio = obtenerOverride(propio.id, clave);
      if (overridePropio) return svgMac1Bit(matrizAVariante(overridePropio), tamano);
      return svgMac1Bit(propio[clave], tamano);
    }
    const nombre = nombrePorNodo.get(icono) ?? nombrePorFirma.get(JSON.stringify(icono));
    const alias = nombre ? aliasDeDatos[nombre] : undefined;
    const datos = (nombre ? iconosMac1Bit[nombre] : undefined) ?? (alias ? iconosMac1Bit[alias] : undefined);
    if (datos) {
      const idDatos = nombre && iconosMac1Bit[nombre] ? nombre : alias;
      const override = idDatos ? obtenerOverride(idDatos, clave) : undefined;
      if (override) return svgMac1Bit(matrizAVariante(override), tamano);
      return svgMac1Bit(datos[clave], tamano);
    }
    /* Sin datos Mac 1-Bit (los iconos propios de app): cae a Lucide, pero el
     * trazo del sistema (1 unidad sobre 24) se ve fino junto al píxel del
     * conjunto (1 unidad sobre 16); en los tamaños v16 se iguala el peso a
     * 1.5 para que carpeta e iconos de app pesen igual en pantalla. */
    const respaldo = createElement(icono, tamano === 24 ? undefined : { width: tamano, height: tamano });
    if (tamano <= 24) respaldo.classList.add('icono-respaldo');
    return respaldo;
  }
  return createElement(icono, tamano === 24 ? undefined : { width: tamano, height: tamano });
}
