/* wandori.os — Icono Pulso (latido)
 * Nodo espejo de Pulso en plugin-base/interfaz/src/iconos.tsx. [por que nodo y no el componente React del plugin] El registro de apps del OS pinta con crearIcono(IconNode): el host no puede importar el componente React del producto (en produccion llega como artefacto aparte).
 * Misma forma, dos catalogos: la geometria se espeja a mano en ambos repos. */
import type { IconNode } from 'lucide';

export const Pulso: IconNode = [
  ['path', { d: 'M2 12h5l2-5 4 10 2-5h7' }],
];
