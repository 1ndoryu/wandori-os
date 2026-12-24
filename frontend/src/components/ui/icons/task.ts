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
