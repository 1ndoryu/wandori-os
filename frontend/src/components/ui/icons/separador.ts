/* wandori.os — Icono Separador
 * Tres líneas horizontales con una estrella de cuatro puntas en cada una
 * (izquierda, derecha, izquierda), relleno, como la imagen de referencia
 * de la usuaria: las pistas del audio separándose.
 * Nodo espejo de SeparadorIcono en plugin-base/interfaz/src/iconos.tsx. [por que nodo y no el componente React del plugin] La taskbar, el menú Aplicaciones y el escritorio viven fuera del iframe del VST y se pintan con crearIcono(IconNode): el host no puede importar el componente React del producto (en producción llega como artefacto aparte).
 * Misma forma, dos catálogos: la geometría se espeja a mano en ambos repos. */
import type { IconNode } from 'lucide';

export const Separador: IconNode = [
  ['path', { d: 'M2 6.4H6.4Q9.2 6.1 10 4Q10.9 6.1 13.6 6.4H22V7.3H13.6Q10.9 7.5 10 9.6Q9.2 7.5 6.4 7.3H2Z', fill: 'currentColor', stroke: 'none' }],
  ['path', { d: 'M2 11.6H10.6Q13.4 11.3 14.2 9.2Q15.1 11.3 17.8 11.6H22V12.5H17.8Q15.1 12.7 14.2 14.8Q13.4 12.7 10.6 12.5H2Z', fill: 'currentColor', stroke: 'none' }],
  ['path', { d: 'M2 16.8H6.4Q9.2 16.5 10 14.4Q10.9 16.5 13.6 16.8H22V17.7H13.6Q10.9 17.9 10 20Q9.2 17.9 6.4 17.7H2Z', fill: 'currentColor', stroke: 'none' }],
];

// Version Mac 1-Bit (doble maestro, espejo de plugin-base): la pinta crear-icono en el conjunto mac1bit.
export const SeparadorMac1Bit = {"v16":{"fondo":[],"tinta":[[9,3,4,1],[1,4,2,1],[7,4,8,1],[1,5,8,1],[13,5,2,1],[3,6,4,1],[9,7,4,1],[1,8,2,1],[7,8,8,1],[1,9,8,1],[13,9,2,1],[3,10,4,1],[9,11,4,1],[1,12,2,1],[7,12,8,1],[1,13,8,1],[13,13,2,1],[3,14,4,1]]},"v24":{"fondo":[],"tinta":[[15,4,5,1],[13,5,9,1],[1,6,1,1],[11,6,4,1],[20,6,3,1],[1,7,3,1],[9,7,4,1],[22,7,1,1],[2,8,9,1],[4,9,5,1],[15,10,5,1],[13,11,9,1],[1,12,1,1],[11,12,4,1],[20,12,3,1],[1,13,3,1],[9,13,4,1],[22,13,1,1],[2,14,9,1],[4,15,5,1],[15,16,5,1],[13,17,9,1],[1,18,1,1],[11,18,4,1],[20,18,3,1],[1,19,3,1],[9,19,4,1],[22,19,1,1],[2,20,9,1],[4,21,5,1]]}};
