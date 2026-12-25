/* Conversión rectángulos↔matriz y defaults del editor de iconos:
 * la ida y vuelta no debe cambiar ni un píxel del catálogo integrado. */
import { describe, expect, it } from 'vitest';
import {
  CATALOGO_BASE,
  matrizAVariante,
  matrizEfectiva,
  varianteAMatriz,
} from './icon-editor-store';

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
