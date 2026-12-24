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
