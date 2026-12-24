/* wandori.os — Icono task
 * Cara de gato en el trazo del sistema de iconos del OS (contorno con las
 * orejas, ojos y nariz rellenos, como la calavera de Réplica).
 * [por que nodo propio] El registro de apps del OS pinta con crearIcono(IconNode);
 * task es un programa externo (iframe) y no trae componente React al catálogo. */
import type { IconNode } from 'lucide';

export const Task: IconNode = [
  ['path', { d: 'M12 20.8a8.3 8.3 0 0 0 8.3-8.3c0-1-.2-2-.5-2.9L17 4.6l-3.2 3.6a8.7 8.7 0 0 0-3.6 0L7 4.6l-2.8 5c-.3.9-.5 1.9-.5 2.9A8.3 8.3 0 0 0 12 20.8Z' }],
  ['circle', { cx: '8.8', cy: '12.8', r: '1.3', fill: 'currentColor', stroke: 'none' }],
  ['circle', { cx: '15.2', cy: '12.8', r: '1.3', fill: 'currentColor', stroke: 'none' }],
  ['path', { d: 'M11.1 15.6h1.8l-.9 1.5Z', fill: 'currentColor', stroke: 'none' }],
];

// Version Mac 1-Bit (doble maestro, espejo de plugin-base): la pinta crear-icono en el conjunto mac1bit.
export const TaskMac1Bit = {"v16":{"fondo":[[5,4,6,1],[4,5,8,2],[4,7,1,2],[7,7,2,2],[11,7,1,2],[4,9,8,1],[4,10,3,1],[9,10,3,1],[5,11,6,1]],"tinta":[[4,2,1,1],[11,2,1,1],[4,3,7,1],[4,4,1,1],[11,4,1,1],[3,5,1,6],[12,5,1,6],[5,7,2,2],[9,7,2,2],[7,10,2,1],[4,11,1,1],[11,11,1,1],[5,12,6,1]]},"v24":{"fondo":[[8,6,8,1],[7,7,10,1],[6,8,12,3],[6,11,2,2],[10,11,4,2],[16,11,2,2],[6,13,12,1],[6,14,5,1],[13,14,5,1],[6,15,12,1],[7,16,10,1],[8,17,8,1]],"tinta":[[6,4,1,1],[17,4,1,1],[6,5,2,1],[9,5,6,1],[16,5,2,1],[7,6,1,1],[16,6,1,1],[6,7,1,1],[17,7,1,1],[5,8,1,8],[18,8,1,8],[8,11,2,2],[14,11,2,2],[11,14,2,1],[6,16,1,1],[17,16,1,1],[7,17,1,1],[16,17,1,1],[8,18,8,1],[9,19,6,1]]}};
