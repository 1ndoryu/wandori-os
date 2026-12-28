/* wandori.os — Icono Calavera (Réplica)
 * Nodo propio con la misma geometría que `Calavera` en plugin-base/interfaz/src/iconos.tsx.
 * [por que nodo y no el componente React del plugin] La taskbar, el menú Aplicaciones y el
 * escritorio viven fuera del iframe del VST y se pintan con crearIcono(IconNode): el host no
 * puede importar el componente React del producto (en producción llega como artefacto aparte).
 * Misma forma, dos catálogos: la geometría se espeja a mano en ambos repos. */
import type { IconNode } from 'lucide';
import type { IconoMac1Bit } from './mac1bit-data';

export const Calavera: IconNode = [
  ['path', { d: 'M12 3a8 8 0 0 1 8 8c0 2.4-1.1 4-2.4 5.2V19a2 2 0 0 1-2 2H8.4a2 2 0 0 1-2-2v-2.8C5.1 15 4 13.4 4 11a8 8 0 0 1 8-8Z' }],
  ['circle', { cx: '8.6', cy: '12', r: '1.7', fill: 'currentColor', stroke: 'none' }],
  ['circle', { cx: '15.4', cy: '12', r: '1.7', fill: 'currentColor', stroke: 'none' }],
  ['path', { d: 'M12 13.6l1.3 2.6H10.7Z', fill: 'currentColor', stroke: 'none' }],
  ['path', { d: 'M9.4 19v2M12 19v2M14.6 19v2' }],
];

// Version Mac 1-Bit (doble maestro: craneo redondeado, cuencas amplias y mandibula estrecha con dientes).
export const CalaveraMac1Bit: IconoMac1Bit = {"v16":{"fondo":[[4,2,7,1],[2,3,11,2],[2,5,1,3],[6,5,3,3],[12,5,1,3],[2,8,11,1],[4,9,3,1],[8,9,3,1],[4,10,7,1],[4,11,1,2],[6,11,1,2],[8,11,1,2],[10,11,1,2]],"tinta":[[4,1,7,1],[2,2,2,1],[11,2,2,1],[1,3,1,6],[13,3,1,6],[3,5,3,3],[9,5,3,3],[2,9,2,1],[7,9,1,1],[11,9,2,1],[3,10,1,3],[11,10,1,3],[5,11,1,2],[7,11,1,2],[9,11,1,2],[4,13,7,1]]},"v24":{"fondo":[[7,3,10,1],[5,4,14,1],[4,5,16,3],[4,8,2,1],[9,8,6,1],[18,8,2,1],[4,9,1,3],[10,9,4,3],[19,9,1,3],[4,12,2,1],[9,12,6,1],[18,12,2,1],[4,13,7,1],[13,13,7,1],[5,14,5,1],[14,14,5,1],[7,15,10,1],[8,16,8,1],[8,17,2,3],[11,17,2,3],[14,17,2,3]],"tinta":[[7,2,10,1],[5,3,2,1],[17,3,2,1],[4,4,1,1],[19,4,1,1],[3,5,1,9],[20,5,1,9],[6,8,3,1],[15,8,3,1],[5,9,5,3],[14,9,5,3],[6,12,3,1],[15,12,3,1],[11,13,2,1],[4,14,1,1],[10,14,4,1],[19,14,1,1],[5,15,2,1],[17,15,2,1],[7,16,1,4],[16,16,1,4],[10,17,1,3],[13,17,1,3],[8,20,8,1]]}};
