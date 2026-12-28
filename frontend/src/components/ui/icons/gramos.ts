/* wandori.os — Icono Granos (Gramo)
 * Nodo espejo de Granos en plugin-base/interfaz/src/iconos.tsx. [por que nodo y no el componente React del plugin] La taskbar, el menú Aplicaciones y el escritorio viven fuera del iframe del VST y se pintan con crearIcono(IconNode): el host no puede importar el componente React del producto (en producción llega como artefacto aparte).
 * Misma forma, dos catálogos: la geometría se espeja a mano en ambos repos. */
import type { IconNode } from 'lucide';
import type { IconoMac1Bit } from './mac1bit-data';

export const Granos: IconNode = [
  ['path', { d: 'M4 10v4M8 6v12M12 3v18M16 7v10M20 10v4' }],
  ['circle', { cx: '12', cy: '12', r: '1.4', fill: 'currentColor', stroke: 'none' }],
];

// Version Mac 1-Bit (doble maestro: nube de granos / puntitos disueltos en particulas 1-bit).
export const GranosMac1Bit: IconoMac1Bit = {"v16":{"fondo":[],"tinta":[[4,2,1,1],[9,2,1,1],[11,3,1,1],[13,3,1,1],[1,4,1,1],[6,4,2,2],[13,5,1,1],[3,6,2,2],[10,6,2,2],[7,8,2,2],[14,8,1,1],[1,9,1,1],[4,10,2,2],[12,10,1,1],[2,12,1,1],[10,12,1,1],[7,13,1,1]]},"v24":{"fondo":[],"tinta":[[9,3,1,1],[15,3,1,1],[5,4,1,1],[12,4,1,1],[19,4,1,1],[14,5,2,2],[3,6,1,1],[7,6,3,3],[19,6,1,1],[2,8,2,2],[12,8,2,2],[20,8,1,1],[17,9,2,2],[6,10,2,2],[21,10,1,1],[11,11,3,3],[3,12,1,1],[16,12,2,2],[21,13,1,1],[2,14,2,2],[6,14,2,2],[12,15,2,2],[19,15,1,1],[4,17,1,1],[8,17,2,2],[16,17,2,2],[20,18,1,1],[5,19,1,1],[13,19,1,1],[10,20,1,1],[18,20,1,1],[14,21,1,1]]}};
