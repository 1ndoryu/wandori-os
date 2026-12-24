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
