/* Conversión rectángulos↔matriz y defaults del editor de iconos:
 * la ida y vuelta no debe cambiar ni un píxel del catálogo integrado. */
import { describe, expect, it } from 'vitest';
import { authStore } from '../../../../store';
import {
  CATALOGO_BASE,
  guardarEdicion,
  obtenerOverride,
  matrizAVariante,
  matrizEfectiva,
  varianteAMatriz,
} from '../icon-editor-store';

describe('icon-editor-store', () => {
  it('varianteAMatriz + matrizAVariante conservan la matriz de cada variante', () => {
    for (const icono of Object.values(CATALOGO_BASE)) {
      for (const clave of ['v16', 'v24'] as const) {
        const lado = clave === 'v16' ? 16 : 24;
        const matriz = varianteAMatriz(icono[clave], lado);
        expect(matriz).toHaveLength(lado);
        expect(matriz.every((fila) => fila.length === lado)).toBe(true);
        expect(varianteAMatriz(matrizAVariante(matriz), lado)).toEqual(matriz);
      }
    }
  });

  it('matrizEfectiva sin ediciones devuelve la integrada', () => {
    const carpeta = CATALOGO_BASE.Folder;
    expect(matrizEfectiva('Folder', 'v16')).toEqual(varianteAMatriz(carpeta.v16, 16));
    expect(matrizEfectiva('Inexistente', 'v16')).toEqual([]);
  });
});

describe('icon-editor-store por dueño', () => {
  it('las ediciones de una cuenta no se ven en anónimo ni al revés', () => {
    localStorage.clear();
    expect(obtenerOverride('Folder', 'v16')).toBeUndefined();
    const base = matrizEfectiva('Folder', 'v16');
    const modificada = base.map((fila, i) => (i === 0 ? (fila[0] === '#' ? '.' : '#') + fila.slice(1) : fila));

    authStore.set({ isAuthenticated: true, userId: 'u-test', userEmail: null, capability: 'authenticated' });
    guardarEdicion('Folder', 'v16', modificada);
    expect(obtenerOverride('Folder', 'v16')).toEqual(modificada);

    authStore.set({ isAuthenticated: false, userId: null, userEmail: null, capability: 'public' });
    expect(obtenerOverride('Folder', 'v16')).toBeUndefined();

    authStore.set({ isAuthenticated: true, userId: 'u-test', userEmail: null, capability: 'authenticated' });
    expect(obtenerOverride('Folder', 'v16')).toEqual(modificada);
    authStore.set({ isAuthenticated: false, userId: null, userEmail: null, capability: 'public' });
  });
});