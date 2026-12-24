/* wandori.os — Icono Granos (Gramo)
 * Nodo espejo de Granos en plugin-base/interfaz/src/iconos.tsx. [por que nodo y no el componente React del plugin] La taskbar, el menú Aplicaciones y el escritorio viven fuera del iframe del VST y se pintan con crearIcono(IconNode): el host no puede importar el componente React del producto (en producción llega como artefacto aparte).
 * Misma forma, dos catálogos: la geometría se espeja a mano en ambos repos. */
import type { IconNode } from 'lucide';

export const Granos: IconNode = [
  ['path', { d: 'M4 10v4M8 6v12M12 3v18M16 7v10M20 10v4' }],
  ['circle', { cx: '12', cy: '12', r: '1.4', fill: 'currentColor', stroke: 'none' }],
];
