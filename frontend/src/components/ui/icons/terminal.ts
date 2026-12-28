/* wandori.os — Icono terminal
 * Ventana de terminal Macintosh 1-Bit (sin pie de monitor) con barra de titulo y prompt >_.
 * [por que nodo propio] El registro de apps del OS pinta con crearIcono(IconNode);
 * terminal es una app del OS sin entrada en el catalogo Lucide. */
import type { IconNode } from 'lucide';
import type { IconoMac1Bit } from './mac1bit-data';

export const Terminal: IconNode = [
  ['rect', { x: '3', y: '3', width: '18', height: '14', rx: '2' }],
  ['path', { d: 'm7 9 3 3-3 3' }],
  ['path', { d: 'M13 15h4' }],
];

// Version Mac 1-Bit (doble maestro: ventana clasica con barra de titulo y prompt >_, sin monitor).
export const TerminalMac1Bit: IconoMac1Bit = {"v16":{"fondo":[[2,3,1,1],[4,3,10,1],[2,5,12,1],[2,6,1,1],[5,6,9,1],[2,7,2,1],[6,7,8,1],[2,8,3,1],[7,8,7,1],[2,9,2,1],[6,9,8,1],[2,10,1,1],[5,10,3,1],[12,10,2,1],[2,11,12,1]],"tinta":[[1,2,14,1],[1,3,1,1],[3,3,1,1],[14,3,1,1],[1,4,14,1],[1,5,1,7],[14,5,1,7],[3,6,2,1],[4,7,2,1],[5,8,2,1],[4,9,2,1],[3,10,2,1],[8,10,4,1],[1,12,14,1]]},"v24":{"fondo":[[3,4,1,3],[7,4,1,1],[20,4,1,1],[5,5,1,1],[7,5,14,1],[7,6,1,1],[20,6,1,1],[3,8,18,2],[3,10,2,1],[7,10,14,1],[3,11,3,1],[8,11,13,1],[3,12,4,1],[9,12,12,1],[3,13,5,1],[10,13,11,1],[3,14,4,1],[9,14,12,1],[3,15,3,1],[8,15,3,1],[18,15,3,2],[3,16,2,1],[7,16,4,1],[3,17,18,2]],"tinta":[[2,3,20,1],[2,4,1,3],[4,4,3,1],[8,4,12,1],[21,4,1,3],[4,5,1,1],[6,5,1,1],[4,6,3,1],[8,6,12,1],[2,7,20,1],[2,8,1,11],[21,8,1,11],[5,10,2,1],[6,11,2,1],[7,12,2,1],[8,13,2,1],[7,14,2,1],[6,15,2,1],[11,15,7,2],[5,16,2,1],[2,19,20,1]]}};
