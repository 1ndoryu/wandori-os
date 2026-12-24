/* wandori.os — Icono Calavera (Réplica)
 * Nodo propio con la misma geometría que `Calavera` en plugin-base/interfaz/src/iconos.tsx.
 * [por que nodo y no el componente React del plugin] La taskbar, el menú Aplicaciones y el
 * escritorio viven fuera del iframe del VST y se pintan con crearIcono(IconNode): el host no
 * puede importar el componente React del producto (en producción llega como artefacto aparte).
 * Misma forma, dos catálogos: la geometría se espeja a mano en ambos repos. */
import type { IconNode } from 'lucide';

export const Calavera: IconNode = [
  ['path', { d: 'M12 3a8 8 0 0 1 8 8c0 2.4-1.1 4-2.4 5.2V19a2 2 0 0 1-2 2H8.4a2 2 0 0 1-2-2v-2.8C5.1 15 4 13.4 4 11a8 8 0 0 1 8-8Z' }],
  ['circle', { cx: '8.6', cy: '12', r: '1.7', fill: 'currentColor', stroke: 'none' }],
  ['circle', { cx: '15.4', cy: '12', r: '1.7', fill: 'currentColor', stroke: 'none' }],
  ['path', { d: 'M12 13.6l1.3 2.6H10.7Z', fill: 'currentColor', stroke: 'none' }],
  ['path', { d: 'M9.4 19v2M12 19v2M14.6 19v2' }],
];

// Version Mac 1-Bit (doble maestro, espejo de plugin-base): la pinta crear-icono en el conjunto mac1bit.
export const CalaveraMac1Bit = {"v16":{"fondo":[[6,3,4,1],[5,4,6,1],[4,5,8,2],[4,7,1,2],[7,7,2,2],[11,7,1,2],[4,9,8,1],[4,10,3,1],[8,10,4,1],[5,12,1,1],[7,12,1,1],[9,12,1,1]],"tinta":[[6,2,4,1],[5,3,1,1],[10,3,1,1],[4,4,1,1],[11,4,1,1],[3,5,1,6],[12,5,1,6],[5,7,2,2],[9,7,2,2],[7,10,1,1],[4,11,8,1],[4,12,1,1],[6,12,1,1],[8,12,1,1],[10,12,2,1],[4,13,8,1]]},"v24":{"fondo":[[7,4,10,1],[6,5,12,1],[5,6,14,5],[5,11,3,4],[11,11,2,4],[16,11,3,4],[5,15,6,1],[13,15,6,1],[6,16,5,1],[13,16,5,1],[7,17,3,1],[14,17,3,1],[7,19,1,1],[9,19,2,1],[12,19,2,1],[15,19,2,1]],"tinta":[[7,3,10,1],[6,4,1,1],[17,4,1,1],[5,5,1,1],[18,5,1,1],[4,6,1,10],[19,6,1,10],[8,11,3,4],[13,11,3,4],[11,15,2,2],[4,16,2,1],[18,16,2,1],[6,17,1,1],[10,17,4,1],[17,17,1,1],[6,18,12,1],[6,19,1,1],[8,19,1,1],[11,19,1,1],[14,19,1,1],[17,19,1,1],[6,20,12,1]]}};
