/* [028A-14] El diff persistido por el backend (summary/diff_from) se resume
 * en el panel Admin: conteos por categoría y caso de release inicial. */

import { describe, expect, it } from 'vitest';
import { resumenDiffRelease } from './admin-workspace';

describe('resumenDiffRelease', () => {
  it('resume añadidos/quitados/modificados contra la release anterior', () => {
    const texto = resumenDiffRelease({
      diff_from: 2,
      summary: { added: ['store', 'orders'], removed: ['snake'], modified: ['trash'], nodeCount: 14 },
    });
    expect(texto).toBe('diff desde v2: +2 añadidos · −1 quitados · 1 modificados');
  });

  it('la primera release se presenta como inicial', () => {
    expect(resumenDiffRelease({ diff_from: null, summary: { added: ['a', 'b'] } }))
      .toBe('release inicial: 2 nodos añadidos');
  });

  it('sin summary no inventa diff', () => {
    expect(resumenDiffRelease({ diff_from: null, summary: null })).toBe('');
    expect(resumenDiffRelease({ diff_from: 3, summary: {} }))
      .toBe('diff desde v3: +0 añadidos · −0 quitados · 0 modificados');
  });

  it('ignora valores no-string en las listas del summary', () => {
    const texto = resumenDiffRelease({
      diff_from: 1,
      summary: { added: ['ok', 42, null], removed: 'no-es-lista' },
    });
    expect(texto).toContain('+1 añadidos');
    expect(texto).toContain('−0 quitados');
  });
});