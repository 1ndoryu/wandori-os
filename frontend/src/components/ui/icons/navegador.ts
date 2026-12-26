/* wandori.os — Icono navegador
 * Planeta con anillo (Saturno): circulo central, arco trasero en los lados y
 * arco delantero cruzando la parte baja. [por que nodo propio] El registro de
 * apps del OS pinta con crearIcono(IconNode); el planeta no tiene entrada propia. */
import type { IconNode } from 'lucide';
import type { IconoMac1Bit } from './mac1bit-data';

export const Navegador: IconNode = [
  ['circle', { cx: '12', cy: '12', r: '5' }],
  ['path', { d: 'M4.8 9.2c-1 .9-1.3 1.8-1 2.7' }],
  ['path', { d: 'M19.2 9.2c1 .9 1.3 1.8 1 2.7' }],
  ['path', { d: 'M4 14.6c2.3 2.1 13.7 2.1 16 0' }],
];

export const NavegadorMac1Bit: IconoMac1Bit = {
  v16: {
    fondo: [[7, 5, 2, 1], [5, 6, 6, 1], [4, 7, 8, 4], [5, 11, 6, 1], [7, 12, 2, 1]],
    tinta: [
      [7, 4, 2, 1], [5, 5, 1, 1], [10, 5, 1, 1], [4, 6, 1, 2], [11, 6, 1, 2],
      [4, 9, 1, 2], [11, 9, 1, 2], [5, 11, 1, 1], [10, 11, 1, 1], [7, 12, 2, 1],
      [1, 7, 3, 1], [12, 7, 3, 1],
      [1, 9, 1, 1], [14, 9, 1, 1], [2, 10, 12, 1],
    ],
  },
  v24: {
    fondo: [[10, 6, 4, 1], [8, 7, 8, 1], [7, 8, 10, 1], [6, 9, 12, 7], [7, 16, 10, 1], [10, 17, 4, 1]],
    tinta: [
      [10, 5, 4, 1], [8, 6, 2, 1], [14, 6, 2, 1], [6, 7, 1, 2], [17, 7, 1, 2],
      [5, 9, 1, 6], [18, 9, 1, 6], [6, 15, 1, 2], [17, 15, 1, 2], [8, 17, 2, 1],
      [14, 17, 2, 1], [10, 18, 4, 1],
      [2, 10, 3, 1], [19, 10, 3, 1],
      [3, 14, 1, 1], [20, 14, 1, 1], [4, 15, 16, 1],
    ],
  },
};
