/* wandori.os — Icono navegador
 * Ventana de navegador Macintosh 1-Bit: marco con barra de titulo y brújula
 * (rombo) en el centro. [por que nodo propio] El registro de apps del OS pinta
 * con crearIcono(IconNode); Navegador es una app del OS sin entrada en Lucide. */
import type { IconNode } from 'lucide';
import type { IconoMac1Bit } from './mac1bit-data';

export const Navegador: IconNode = [
  ['rect', { x: '2', y: '3', width: '20', height: '18', rx: '2' }],
  ['path', { d: 'M2 8h20' }],
  ['path', { d: 'm12 17 4-10-10 4 4 2z' }],
];

export const NavegadorMac1Bit: IconoMac1Bit = {
  v16: {
    fondo: [[2, 3, 12, 2], [2, 6, 12, 6]],
    tinta: [
      [1, 2, 14, 1], [1, 3, 1, 10], [14, 3, 1, 10], [1, 12, 14, 1],
      [1, 5, 14, 1], [4, 3, 2, 1], [8, 3, 2, 1],
      [7, 7, 2, 1], [6, 8, 4, 1], [5, 9, 6, 1], [6, 10, 4, 1], [7, 11, 2, 1],
    ],
  },
  v24: {
    fondo: [[3, 4, 18, 4], [3, 9, 18, 11]],
    tinta: [
      [2, 3, 20, 1], [2, 4, 1, 16], [21, 4, 1, 16], [2, 20, 20, 1],
      [2, 8, 20, 1], [5, 5, 2, 2], [9, 5, 2, 2], [15, 6, 4, 1],
      [11, 10, 2, 1], [10, 11, 4, 1], [9, 12, 6, 1], [8, 13, 8, 1], [7, 14, 10, 1],
      [8, 15, 8, 1], [9, 16, 6, 1], [10, 17, 4, 1], [11, 18, 2, 1],
    ],
  },
};
