/* Paletas de la terminal: un fondo y un texto por tema del OS, con el fondo
 * igual al token --sistema-superficie de variables.css en cada tema. */
import { describe, expect, it } from 'vitest';
import { PALETAS_TERMINAL, paletaTerminal } from './terminal-tema';

describe('paletaTerminal', () => {
  it('cada tema tiene fondo propio igual a su token de superficie', () => {
    expect(paletaTerminal('claro').background).toBe('#ffffff');
    expect(paletaTerminal('oscuro').background).toBe('#070707');
    expect(paletaTerminal('analogico').background).toBe('#f3f1ec');
    expect(PALETAS_TERMINAL.oscuro.foreground).toBe('#f5f5f5');
    expect(PALETAS_TERMINAL.claro.foreground).not.toBe(PALETAS_TERMINAL.oscuro.foreground);
    expect(PALETAS_TERMINAL.analogico.cursor).toBe(PALETAS_TERMINAL.analogico.foreground);
  });
});