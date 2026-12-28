/* wandori.os — Icono Separador
 * Tres líneas horizontales con una estrella de cuatro puntas en cada una
 * (izquierda, derecha, izquierda), relleno, como la imagen de referencia
 * de la usuaria: las pistas del audio separándose.
 * Nodo espejo de SeparadorIcono en plugin-base/interfaz/src/iconos.tsx. [por que nodo y no el componente React del plugin] La taskbar, el menú Aplicaciones y el escritorio viven fuera del iframe del VST y se pintan con crearIcono(IconNode): el host no puede importar el componente React del producto (en producción llega como artefacto aparte).
 * Misma forma, dos catálogos: la geometría se espeja a mano en ambos repos. */
import type { IconNode } from 'lucide';
import type { IconoMac1Bit } from './mac1bit-data';

export const Separador: IconNode = [
  ['path', { d: 'M2 6.4H6.4Q9.2 6.1 10 4Q10.9 6.1 13.6 6.4H22V7.3H13.6Q10.9 7.5 10 9.6Q9.2 7.5 6.4 7.3H2Z', fill: 'currentColor', stroke: 'none' }],
  ['path', { d: 'M2 11.6H10.6Q13.4 11.3 14.2 9.2Q15.1 11.3 17.8 11.6H22V12.5H17.8Q15.1 12.7 14.2 14.8Q13.4 12.7 10.6 12.5H2Z', fill: 'currentColor', stroke: 'none' }],
  ['path', { d: 'M2 16.8H6.4Q9.2 16.5 10 14.4Q10.9 16.5 13.6 16.8H22V17.7H13.6Q10.9 17.9 10 20Q9.2 17.9 6.4 17.7H2Z', fill: 'currentColor', stroke: 'none' }],
];

// Version Mac 1-Bit (doble maestro: onda de audio dividida limpiamente por la mitad).
export const SeparadorMac1Bit: IconoMac1Bit = {"v16":{"fondo":[],"tinta":[[7,1,2,6],[4,3,2,4],[10,3,2,4],[1,5,2,2],[13,5,2,2],[1,9,2,2],[4,9,2,4],[7,9,2,6],[10,9,2,4],[13,9,2,2]]},"v24":{"fondo":[],"tinta":[[11,2,2,8],[8,4,2,6],[14,4,2,6],[5,6,2,4],[17,6,2,4],[2,8,2,2],[20,8,2,2],[1,11,2,1],[5,11,2,1],[9,11,2,1],[13,11,2,1],[17,11,2,1],[21,11,2,1],[2,13,2,2],[5,13,2,4],[8,13,2,6],[11,13,2,8],[14,13,2,6],[17,13,2,4],[20,13,2,2]]}};
