/* wandori.os — Icono Granos (Gramo)
 * Nodo espejo de Granos en plugin-base/interfaz/src/iconos.tsx. [por que nodo y no el componente React del plugin] La taskbar, el menú Aplicaciones y el escritorio viven fuera del iframe del VST y se pintan con crearIcono(IconNode): el host no puede importar el componente React del producto (en producción llega como artefacto aparte).
 * Misma forma, dos catálogos: la geometría se espeja a mano en ambos repos. */
import type { IconNode } from 'lucide';

export const Granos: IconNode = [
  ['path', { d: 'M4 10v4M8 6v12M12 3v18M16 7v10M20 10v4' }],
  ['circle', { cx: '12', cy: '12', r: '1.4', fill: 'currentColor', stroke: 'none' }],
];

// Version Mac 1-Bit (doble maestro, espejo de plugin-base): la pinta crear-icono en el conjunto mac1bit.
export const GranosMac1Bit = {"v16":{"fondo":[],"tinta":[[7,2,2,12],[4,4,2,8],[10,4,2,8],[1,6,2,4],[13,6,2,4]]},"v24":{"fondo":[],"tinta":[[10,3,3,18],[6,5,3,14],[14,6,3,12],[2,8,3,8],[18,9,3,6]]}};
