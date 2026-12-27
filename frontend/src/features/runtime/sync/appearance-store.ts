/* wandori.os — Appearance Store (panel de control 297A-29)
 * Apariencia del OS por usuario: fondo de pantalla, fuente y escala.
 * Los valores efectivos (user ?? default del admin) llegan ya resueltos del
 * backend; este store solo los aplica a los tokens CSS del shell y persiste
 * la copia local para invitados/offline. Restaurar = volver a los defaults
 * del admin (los tokens por defecto del CSS). */

import { createStore, type StoreSource } from '../../../store';

export type OsFont = 'system' | 'mono' | 'sans';

export interface AppearanceState {
  /** URL/imagen del fondo; '' hereda el fondo por defecto del OS. */
  readonly wallpaper: string;
  /** Familia del OS: system (Dosage Grotesk, la pila por defecto del CSS), mono o sans. */
  readonly font: OsFont;
  /** Factor de escala de texto del shell (1 = default). */
  readonly scale: number;
}

/** Fondo por defecto para todos (incluidos invitados y cuentas nuevas). */
export const DEFAULT_WALLPAPER = '/imagenes/fondo-default.webp';

export const DEFAULT_APPEARANCE: AppearanceState = {
  wallpaper: DEFAULT_WALLPAPER,
  font: 'system',
  scale: 1,
};

const STORAGE_KEY = 'wandorius:apariencia';
const SCALE_MIN = 0.85;
const SCALE_MAX = 1.3;
/* Rango amplio de valores válidos: fuera de él el dato está corrupto. */
const SCALE_ABS_MIN = 0.5;
const SCALE_ABS_MAX = 2.0;

export function isOsFont(value: unknown): value is OsFont {
  return value === 'system' || value === 'mono' || value === 'sans';
}

export function normalizeScale(value: number): number {
  if (!Number.isFinite(value) || value < SCALE_ABS_MIN || value > SCALE_ABS_MAX) {
    return DEFAULT_APPEARANCE.scale;
  }
  return Math.min(SCALE_MAX, Math.max(SCALE_MIN, value));
}

/** Leer la copia local (invitado/offline) con fallback a los defaults. */
function readStoredAppearance(): AppearanceState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_APPEARANCE;
    const parsed = JSON.parse(raw) as Partial<AppearanceState>;
    return {
      wallpaper: typeof parsed.wallpaper === 'string' && parsed.wallpaper
        ? parsed.wallpaper
        : DEFAULT_WALLPAPER,
      font: isOsFont(parsed.font) ? parsed.font : 'system',
      scale: normalizeScale(typeof parsed.scale === 'number' ? parsed.scale : 1),
    };
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

export const appearanceStore = createStore<AppearanceState>(readStoredAppearance());

/* Aplicar apariencia a los tokens CSS del shell (y persistir copia local). */
export function applyAppearance(appearance: AppearanceState): void {
  const root = document.documentElement;

  const fondo = appearance.wallpaper || DEFAULT_WALLPAPER;
  if (fondo) {
    root.style.setProperty('--sistema-trama-escritorio', `url("${fondo}")`);
    root.style.setProperty('--sistema-trama-tamano', 'cover');
    root.style.setProperty('--sistema-trama-repeticion', 'no-repeat');
    root.style.setProperty('--sistema-trama-posicion', 'center');
  } else {
    /* Quitar el inline para que el CSS (que adapta la trama al tema claro
     * u oscuro) vuelva a ser la fuente. */
    root.style.removeProperty('--sistema-trama-escritorio');
    root.style.removeProperty('--sistema-trama-tamano');
    root.style.removeProperty('--sistema-trama-repeticion');
    root.style.removeProperty('--sistema-trama-posicion');
  }

  /* La opción system es el default del OS y debe coincidir con el token
   * --fuente-sistema de variables.css (Dosage Grotesk primero, MEK Sans de
   * respaldo): este inline pisa siempre la hoja. mono/sans son elecciones
   * explícitas guardadas y no cambian. */
  const fontStack =
    appearance.font === 'sans'
      ? 'system-ui, -apple-system, "Segoe UI", sans-serif'
      : appearance.font === 'mono'
        ? 'ui-monospace, "Cascadia Code", "Consolas", monospace'
        : '\'Dosage Grotesk\', \'MEK Sans\', \'JetBrains Mono\', ui-monospace, sans-serif';
  root.style.setProperty('--fuente-sistema', fontStack);

  /* Escala de texto del shell: literales para que cada token resuelva su
   * var(--*) en el CSS (patrón exento de cssInlineScript). */
  root.style.setProperty('--sistema-texto-tamano', `${Math.round(13 * appearance.scale)}px`);
  root.style.setProperty('--menu-size', `${Math.round(13 * appearance.scale)}px`);
  root.style.setProperty('--tamano-texto', `${Math.round(13 * appearance.scale)}px`);
  root.style.setProperty('--tamano-pequeno', `${Math.round(11 * appearance.scale)}px`);
  root.style.setProperty('--tamano-grande', `${Math.round(15 * appearance.scale)}px`);
  root.style.setProperty('--tamano-titulo', `${Math.round(16 * appearance.scale)}px`);
  root.style.setProperty('--tamano-titulo-grande', `${Math.round(20 * appearance.scale)}px`);

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(appearance));
  } catch {
    /* Almacenamiento no disponible: solo sesión. */
  }
}

appearanceStore.subscribe((appearance, source) => {
  applyAppearance(appearance);
  void source;
});

/** Aplicar apariencia y persistir sin notificar (init del shell). */
export function initAppearance(appearance: AppearanceState): void {
  applyAppearance(appearance);
  appearanceStore.set(appearance, 'init');
}

/** Actualizar un campo; `''` en wallpaper restaura el default del OS. */
export function setAppearanceField(
  field: keyof AppearanceState,
  value: string | number,
  source: StoreSource = 'user',
): void {
  const current = appearanceStore.get();
  if (field === 'font' && isOsFont(value)) {
    appearanceStore.set({ ...current, font: value }, source);
  } else if (field === 'wallpaper' && typeof value === 'string') {
    appearanceStore.set({ ...current, wallpaper: value }, source);
  } else if (field === 'scale' && typeof value === 'number') {
    appearanceStore.set({ ...current, scale: normalizeScale(value) }, source);
  }
}
