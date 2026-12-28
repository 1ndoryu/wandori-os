/* wandori.os — Paletas de la terminal por tema del OS
 * Fondo y texto siguen a los tokens --sistema-superficie/--sistema-texto de
 * cada tema (variables.css): claro blanco, oscuro casi negro y analógico
 * crema. Los colores ANSI por tema mantienen contraste sobre su fondo. */

import type { ResolvedTheme } from '../runtime/sync/theme-store';

export interface PaletaTerminal {
  readonly background: string;
  readonly foreground: string;
  readonly cursor: string;
  readonly cursorAccent: string;
  readonly selectionBackground: string;
  readonly black: string;
  readonly red: string;
  readonly green: string;
  readonly yellow: string;
  readonly blue: string;
  readonly magenta: string;
  readonly cyan: string;
  readonly white: string;
  readonly brightBlack: string;
  readonly brightRed: string;
  readonly brightGreen: string;
  readonly brightYellow: string;
  readonly brightBlue: string;
  readonly brightMagenta: string;
  readonly brightCyan: string;
  readonly brightWhite: string;
}

const PALETA_CLARO: PaletaTerminal = {
  background: '#ffffff',
  foreground: '#000000',
  cursor: '#000000',
  cursorAccent: '#ffffff',
  selectionBackground: 'rgba(0, 0, 0, 0.18)',
  black: '#000000',
  red: '#b00020',
  green: '#006600',
  yellow: '#8a5a00',
  blue: '#0000b0',
  magenta: '#900090',
  cyan: '#006b6b',
  white: '#707070',
  brightBlack: '#505050',
  brightRed: '#d00000',
  brightGreen: '#008000',
  brightYellow: '#a86e00',
  brightBlue: '#0000e0',
  brightMagenta: '#b000b0',
  brightCyan: '#008b8b',
  brightWhite: '#303030',
};

const PALETA_OSCURO: PaletaTerminal = {
  background: '#070707',
  foreground: '#f5f5f5',
  cursor: '#ffffff',
  cursorAccent: '#070707',
  selectionBackground: 'rgba(255, 255, 255, 0.28)',
  black: '#1e1e1e',
  red: '#d4695b',
  green: '#6fae6f',
  yellow: '#c9a44c',
  blue: '#6f8fd4',
  magenta: '#b07fc9',
  cyan: '#5fa8a0',
  white: '#e8e8e8',
  brightBlack: '#5c5c5c',
  brightRed: '#e07a6b',
  brightGreen: '#84c184',
  brightYellow: '#d9b45f',
  brightBlue: '#84a5dd',
  brightMagenta: '#c093d9',
  brightCyan: '#74bdb2',
  brightWhite: '#ffffff',
};

const PALETA_ANALOGICO: PaletaTerminal = {
  background: '#f3f1ec',
  foreground: '#1c1b18',
  cursor: '#1c1b18',
  cursorAccent: '#f3f1ec',
  selectionBackground: 'rgba(28, 27, 24, 0.18)',
  black: '#1c1b18',
  red: '#9c3428',
  green: '#4d6428',
  yellow: '#8a5f14',
  blue: '#2f4d8a',
  magenta: '#7d3d68',
  cyan: '#2f6660',
  white: '#6b675e',
  brightBlack: '#57534a',
  brightRed: '#bc4636',
  brightGreen: '#617d35',
  brightYellow: '#a97820',
  brightBlue: '#3d63a8',
  brightMagenta: '#9a4f82',
  brightCyan: '#3d8279',
  brightWhite: '#2a2822',
};

export const PALETAS_TERMINAL: Readonly<Record<ResolvedTheme, PaletaTerminal>> = {
  claro: PALETA_CLARO,
  oscuro: PALETA_OSCURO,
  analogico: PALETA_ANALOGICO,
};

export function paletaTerminal(tema: ResolvedTheme): PaletaTerminal {
  return PALETAS_TERMINAL[tema];
}