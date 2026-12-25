/* wandori.os — Icono terminal
 * Monitor con el prompt clasico >_ en el trazo Mac 1-Bit del sistema.
 * [por que nodo propio] El registro de apps del OS pinta con crearIcono(IconNode);
 * terminal es una app del OS sin entrada en el catalogo Lucide. */
import type { IconNode } from 'lucide';

export const Terminal: IconNode = [
  ['rect', { x: '3', y: '3', width: '18', height: '14', rx: '2' }],
  ['path', { d: 'm7 9 3 3-3 3' }],
  ['path', { d: 'M13 15h4' }],
];

// Version Mac 1-Bit (doble maestro): la pinta crear-icono en el conjunto mac1bit.
export const TerminalMac1Bit = {"v16":{"fondo":[],"tinta":[[2,2,12,1],[2,3,1,8],[13,3,1,8],[4,5,2,1],[5,6,2,1],[4,7,2,1],[5,9,5,1],[2,11,12,1],[7,12,2,2],[5,14,6,1]]},"v24":{"fondo":[],"tinta":[[3,2,18,1],[3,3,1,12],[20,3,1,12],[6,6,2,1],[7,7,2,1],[6,8,2,1],[10,10,6,1],[3,15,18,1],[11,16,2,3],[9,19,6,1]]}};
