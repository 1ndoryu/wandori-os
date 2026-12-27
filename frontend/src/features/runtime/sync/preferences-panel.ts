/* wandori.os — Preferences Panel
 * Panel de preferencias embebido en la ventana Cuenta [297A-26].
 * Muestra el selector de tema (sistema/claro/oscuro/analógico) siempre.
 * [297A-13] El conflicto se resuelve automáticamente por LWW con aviso no
 * bloqueante (preferences-sync); ya no hay bloque de resolución aquí.
 * No conoce HTTP: cambia el tema vía themeStore (source 'user' → sync remoto). */

import { createEl } from '../../../utils/dom';
import { themeStore, type ThemeMode } from './theme-store';

const THEME_MODES: readonly ThemeMode[] = ['system', 'claro', 'oscuro', 'analogico'];

function themeLabel(theme: ThemeMode): string {
  if (theme === 'claro') return 'claro';
  if (theme === 'oscuro') return 'oscuro';
  if (theme === 'analogico') return 'analógico';
  return 'sistema';
}

/** Panel reactivo: preferencias siempre visibles. Actualiza el estado de los
 * botones sin reemplazar su nodo (conserva el foco al cambiar con teclado). */
export function createPreferencesPanel(): { element: HTMLElement; destroy: () => void } {
  const element = createEl('div', { className: 'preferences-panel' });
  const title = createEl('h2', {
    className: 'vst-titulo preferences-conflict__title',
    textContent: 'preferencias',
  });
  const label = createEl('span', {
    className: 'vst-campo__etiqueta preferences-panel__etiqueta',
    textContent: 'tema',
  });
  const valor = createEl('span', {
    className: 'vst-campo__valor preferences-panel__valor',
    textContent: `apariencia · ${themeLabel(themeStore.get())}`,
  });
  /* Como la cabecera del campo en el modal del Separador: etiqueta a la
   * izquierda y valor actual a la derecha. */
  const cabeza = createEl('div', { className: 'vst-campo__cabecera preferences-panel__cabeza' }, label, valor);
  const options = createEl('div', {
    className: 'vst-segmentado preferences-panel__temas',
    role: 'group',
    'aria-label': 'Seleccionar tema',
  });
  const buttons = new Map<ThemeMode, HTMLButtonElement>();

  for (const mode of THEME_MODES) {
    const button = createEl('button', {
      className: 'boton vst-segmentado__opcion preferences-panel__tema',
      type: 'button',
      textContent: themeLabel(mode),
      'aria-pressed': String(mode === themeStore.get()),
      'aria-label': `tema ${mode}`,
    });
    button.addEventListener('click', () => {
      /* Source por defecto 'user': preferences-sync lo escucha y encola la
       * actualización remota de la preferencia de la cuenta. */
      themeStore.set(mode);
    });
    buttons.set(mode, button);
    options.append(button);
  }
  const selector = createEl('div', { className: 'vst-campo preferences-panel__selector' }, cabeza, options);
  element.append(title, selector);

  let stopped = false;
  const update = (): void => {
    if (stopped) return;
    const current = themeStore.get();
    for (const mode of THEME_MODES) {
      buttons.get(mode)?.setAttribute('aria-pressed', String(mode === current));
    }
    valor.textContent = `apariencia · ${themeLabel(current)}`;
  };
  /* El selector debe reflejar también cambios externos de tema (barra
   * superior, atajo, launcher móvil), no solo el estado del sync. */
  const stopTheme = themeStore.subscribeSimple(update);
  const destroy = (): void => {
    if (stopped) return;
    stopped = true;
    stopTheme();
  };
  return { element, destroy };
}
