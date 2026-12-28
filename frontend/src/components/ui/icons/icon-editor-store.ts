/* wandori.os — Ediciones de iconos Mac 1-Bit y snapshot de defaults
 * Capa de persistencia del editor de iconos (plan ICONEDIT-2026-12-25):
 * - Defaults: la primera vez que se abre el editor se guarda una foto del
 *   catálogo integrado en `wandorius:iconos:defaults` (matrices por
 *   variante); si ya existe no se pisa nunca.
 * - Ediciones: overrides por icono y variante en localStorage por dueño
 *   (cuenta o anónimo); con cuenta se sincronizan a /api/me/icon-edits.
 *   `crearIcono` pinta el override primero (solo en mac1bit).
 * - Restaurar un icono copia su matriz desde el snapshot de defaults;
 *   restaurar todo borra los overrides y vuelve el catálogo integrado.
 * Formato matriz: filas de caracteres `.` (vacío), `#` (tinta), `W` (fondo). */

import { iconosMac1Bit, type IconoMac1Bit, type VarianteMac1Bit } from './mac1bit-data';
import { CalaveraMac1Bit } from './calavera';
import { GranosMac1Bit } from './gramos';
import { SeparadorMac1Bit } from './separador';
import { TaskMac1Bit } from './task';
import { TerminalMac1Bit } from './terminal';
import { NavegadorMac1Bit } from './navegador';
import { authStore } from '../../../store';
import type { GeneratedResponse } from '../../../api/client';

export type VarianteIcono = 'v16' | 'v24';

export interface EdicionIcono {
  v16?: string[];
  v24?: string[];
}

type Ediciones = Record<string, EdicionIcono>;
type Snapshot = Record<string, { v16: string[]; v24: string[] }>;

/* v5: rehacer Navegador como Planeta Tierra + los 6 iconos previos (Calavera,
 * Granos, Separador, Task/gato, Terminal ventana >_ y Pencil); los snapshots
 * anteriores no deben pisar el catalogo integrado al restaurar. */
const CLAVE_DEFAULTS = 'wandorius:iconos:defaults:v5';
const CLAVE_EDITADOS = 'wandorius:iconos:editados';

/** Catálogo integrado completo (Lucide traducidos + propios de app). */
export const CATALOGO_BASE: Readonly<Record<string, IconoMac1Bit>> = {
  ...iconosMac1Bit,
  Calavera: CalaveraMac1Bit,
  Granos: GranosMac1Bit,
  Separador: SeparadorMac1Bit,
  Task: TaskMac1Bit,
  Terminal: TerminalMac1Bit,
  Navegador: NavegadorMac1Bit,
};

let almacenCache: Storage | null | undefined;
function almacenamiento(): Storage | null {
  if (almacenCache !== undefined) return almacenCache;
  try {
    almacenCache = typeof localStorage !== 'undefined' ? localStorage : null;
  } catch (error) {
    /* localStorage bloqueado (iframe sandbox o modo privado): sin persistencia, la app sigue. */
    console.warn('[iconos] localStorage bloqueado; sin persistencia', error);
    almacenCache = null;
  }
  return almacenCache;
}

function leerJson<T>(clave: string): T | null {
  const storage = almacenamiento();
  if (!storage) return null;
  try {
    const crudo = storage.getItem(clave);
    return crudo ? (JSON.parse(crudo) as T) : null;
  } catch (error) {
    console.warn('[iconos] JSON guardado ilegible; se ignora', clave, error);
    return null;
  }
}

function escribirJson(clave: string, valor: unknown): void {
  const storage = almacenamiento();
  if (!storage) return;
  try {
    storage.setItem(clave, JSON.stringify(valor));
  } catch {
    /* localStorage lleno o bloqueado: la edición dura solo la sesión. */
  }
}

/** Dueño de las ediciones locales: la cuenta si hay sesión; anónimo si no. */
function duenoEdiciones(): string {
  return authStore.get().userId ?? 'anon';
}

function claveEdiciones(): string {
  return `${CLAVE_EDITADOS}:${duenoEdiciones()}`;
}

/** Ediciones del dueño actual; la clave legacy sin dueño solo vale en anónimo. */
function leerEdiciones(): Ediciones {
  const actuales = leerJson<Ediciones>(claveEdiciones());
  if (actuales) return actuales;
  if (duenoEdiciones() === 'anon') return leerJson<Ediciones>(CLAVE_EDITADOS) ?? {};
  return {};
}

function escribirEdiciones(ediciones: Ediciones): void {
  escribirJson(claveEdiciones(), ediciones);
  if (duenoEdiciones() === 'anon') almacenamiento()?.removeItem(CLAVE_EDITADOS);
  programarSincronizacion();
}

/** Pinta una capa de rectángulos sobre la matriz, recortando al lado. */
function pintarRectangulos(rejilla: string[][], rects: VarianteMac1Bit['fondo'], caracter: string, lado: number): void {
  for (const [x, y, ancho, alto] of rects) {
    for (let fila = y; fila < y + alto && fila < lado; fila++) {
      for (let columna = x; columna < x + ancho && columna < lado; columna++) {
        if (fila >= 0 && columna >= 0) rejilla[fila][columna] = caracter;
      }
    }
  }
}

/** Rectángulos de una variante a matriz de caracteres (lado×lado). */
export function varianteAMatriz(variante: VarianteMac1Bit, lado: number): string[] {
  const rejilla: string[][] = Array.from({ length: lado }, () => Array<string>(lado).fill('.'));
  pintarRectangulos(rejilla, variante.fondo, 'W', lado);
  pintarRectangulos(rejilla, variante.tinta, '#', lado);
  return rejilla.map((fila) => fila.join(''));
}

/** Matriz de caracteres a rectángulos, fusionando tramas por fila y capa. */
export function matrizAVariante(matriz: readonly string[]): VarianteMac1Bit {
  const fondo: Array<[number, number, number, number]> = [];
  const tinta: Array<[number, number, number, number]> = [];
  matriz.forEach((fila, y) => {
    let inicio = 0;
    for (let x = 1; x <= fila.length; x++) {
      if (x === fila.length || fila[x] !== fila[inicio]) {
        if (fila[inicio] === '#') tinta.push([inicio, y, x - inicio, 1]);
        else if (fila[inicio] === 'W') fondo.push([inicio, y, x - inicio, 1]);
        inicio = x;
      }
    }
  });
  return { fondo, tinta };
}

function matrizValida(matriz: readonly string[], variante: VarianteIcono): boolean {
  const lado = variante === 'v16' ? 16 : 24;
  return matriz.length === lado && matriz.every((fila) => fila.length === lado && /^[.#W]+$/.test(fila));
}

function matricesIguales(a: readonly string[] | undefined, b: readonly string[]): boolean {
  return !!a && a.length === b.length && a.every((fila, i) => fila === b[i]);
}

/** Foto de defaults guardada (null si aún no se ha abierto el editor). */
export function defaultsGuardados(): Snapshot | null {
  return leerJson<Snapshot>(CLAVE_DEFAULTS);
}

/** Guarda el snapshot de defaults si no existe; nunca lo pisa. */
export function asegurarDefaultsGuardados(): Snapshot {
  const existentes = defaultsGuardados();
  if (existentes) return existentes;
  const snapshot: Snapshot = {};
  for (const [id, icono] of Object.entries(CATALOGO_BASE)) {
    snapshot[id] = {
      v16: varianteAMatriz(icono.v16, 16),
      v24: varianteAMatriz(icono.v24, 24),
    };
  }
  escribirJson(CLAVE_DEFAULTS, snapshot);
  return snapshot;
}

export function obtenerEdiciones(): Ediciones {
  return leerEdiciones();
}

/** Override guardado para un icono/variante (undefined si no hay edición). */
export function obtenerOverride(id: string, variante: VarianteIcono): string[] | undefined {
  const edicion = obtenerEdiciones()[id];
  const matriz = edicion?.[variante];
  return matriz && matrizValida(matriz, variante) ? matriz : undefined;
}

/** Matriz a mostrar al abrir el editor: override o, si no hay, la integrada. */
export function matrizEfectiva(id: string, variante: VarianteIcono): string[] {
  const override = obtenerOverride(id, variante);
  if (override) return [...override];
  const base = CATALOGO_BASE[id];
  if (!base) return [];
  return varianteAMatriz(base[variante], variante === 'v16' ? 16 : 24);
}

/** ¿Difiere el icono de su default (snapshot si existe, integrado si no)? */
export function estaEditado(id: string): boolean {
  const ediciones = obtenerEdiciones();
  const edicion = ediciones[id];
  if (!edicion) return false;
  const snapshot = defaultsGuardados()?.[id];
  return (Object.keys(edicion) as VarianteIcono[]).some((variante) => {
    const defecto = snapshot?.[variante] ?? matrizEfectiva(id, variante);
    return !matricesIguales(edicion[variante], defecto);
  });
}

export function guardarEdicion(id: string, variante: VarianteIcono, matriz: readonly string[]): void {
  if (!matrizValida(matriz, variante)) return;
  const ediciones = obtenerEdiciones();
  ediciones[id] = { ...ediciones[id], [variante]: [...matriz] };
  escribirEdiciones(ediciones);
}

/** Restaura un icono copiando sus matrices desde el snapshot de defaults. */
export function restablecerIcono(id: string): void {
  const snapshot = asegurarDefaultsGuardados();
  const ediciones = obtenerEdiciones();
  const defecto = snapshot[id];
  if (defecto) ediciones[id] = { v16: [...defecto.v16], v24: [...defecto.v24] };
  else delete ediciones[id];
  escribirEdiciones(ediciones);
}

/** Borra todas las ediciones: vuelve el catálogo integrado tal cual. */
export function restablecerTodos(): void {
  const storage = almacenamiento();
  try {
    storage?.removeItem(claveEdiciones());
    if (duenoEdiciones() === 'anon') storage?.removeItem(CLAVE_EDITADOS);
  } catch {
    /* sin almacenamiento no hay ediciones que borrar */
  }
  programarSincronizacion();
}

export function idsDelCatalogo(): string[] {
  return Object.keys(CATALOGO_BASE);
}

/* Sincronización por cuenta (TERM-ICON-2026-12-28): con sesión, las ediciones
 * viven en la cuenta (/api/me/icon-edits) y la copia local por dueño es solo
 * caché; sin sesión quedan en localStorage. Al entrar, el servidor manda si
 * tiene ediciones; si está vacío y hay locales de esta cuenta, suben. */
let temporizadorSync: ReturnType<typeof setTimeout> | undefined;
let ultimoDuenoRemoto: string | null = null;

async function pedirEdicionesRemotas(): Promise<unknown> {
  const { generatedFetcher, unwrapGeneratedResponse } = await import('../../../api/client');
  const respuesta = await generatedFetcher<GeneratedResponse<{ edits?: unknown }>>('/api/me/icon-edits');
  return unwrapGeneratedResponse<{ edits?: unknown }>(respuesta, [200]).edits;
}

async function sincronizarEdiciones(dueno: string): Promise<void> {
  if (authStore.get().userId !== dueno) return;
  try {
    const { generatedFetcher, unwrapGeneratedResponse } = await import('../../../api/client');
    const respuesta = await generatedFetcher<GeneratedResponse<unknown>>('/api/me/icon-edits', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ edits: leerEdiciones() }),
    });
    unwrapGeneratedResponse(respuesta, [200]);
  } catch (error) {
    console.warn('[iconos] no se pudieron guardar las ediciones en la cuenta', error);
  }
}

function programarSincronizacion(): void {
  const dueno = authStore.get().userId;
  if (!dueno) return;
  if (temporizadorSync) clearTimeout(temporizadorSync);
  temporizadorSync = setTimeout(() => { void sincronizarEdiciones(dueno); }, 300);
}

function esObjetoVacio(valor: unknown): boolean {
  return !valor || typeof valor !== 'object' || Object.keys(valor).length === 0;
}

async function pullEdiciones(dueno: string): Promise<void> {
  try {
    const remotas = await pedirEdicionesRemotas();
    if (authStore.get().userId !== dueno) return;
    if (!esObjetoVacio(remotas)) {
      escribirJson(claveEdiciones(), remotas);
    } else if (!esObjetoVacio(leerEdiciones())) {
      void sincronizarEdiciones(dueno);
    }
  } catch (error) {
    console.warn('[iconos] no se pudieron leer las ediciones de la cuenta', error);
  }
}

authStore.subscribeSimple((estado) => {
  const dueno = estado.userId;
  if (!dueno || dueno === ultimoDuenoRemoto) return;
  ultimoDuenoRemoto = dueno;
  void pullEdiciones(dueno);
});
