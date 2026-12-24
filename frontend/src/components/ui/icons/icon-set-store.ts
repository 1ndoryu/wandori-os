/* wandori.os — Conjunto de iconos activo (conmutable)
 * Store mínimo con persistencia en localStorage, patrón de locale-store.
 * Para añadir un conjunto futuro: nueva entrada en `conjuntosIconos`, su
 * rama en crear-icono.ts y, si aplica, sus datos; ningún consumidor cambia. */

import { createStore } from '../../../store';

export type ConjuntoIconosId = 'lucide' | 'mac1bit';

export interface ConjuntoIconos {
  readonly id: ConjuntoIconosId;
  readonly etiqueta: string;
}

/** Conjuntos disponibles: lucide se conserva siempre como alternativa. */
export const conjuntosIconos: readonly ConjuntoIconos[] = [
  { id: 'lucide', etiqueta: 'Lucide' },
  { id: 'mac1bit', etiqueta: 'Mac 1-Bit' },
];

const CLAVE = 'wandorius:iconos';

/** Conjunto inicial: el guardado; sin nada guardado, el propio Mac 1-Bit. */
function conjuntoInicial(): ConjuntoIconosId {
  const guardado = typeof localStorage !== 'undefined' ? localStorage.getItem(CLAVE) : null;
  return guardado === 'lucide' || guardado === 'mac1bit' ? guardado : 'mac1bit';
}

export const conjuntoIconosStore = createStore<ConjuntoIconosId>(conjuntoInicial());

export function getConjuntoIconos(): ConjuntoIconosId {
  return conjuntoIconosStore.get();
}

export function setConjuntoIconos(id: ConjuntoIconosId): void {
  localStorage.setItem(CLAVE, id);
  conjuntoIconosStore.set(id, 'user');
}
