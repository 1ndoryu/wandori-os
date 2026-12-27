/* wandori.os — Control Panel (Configuración, 297A-29)
 * Panel de control del OS: apariencia (fondo de pantalla, fuente, escala con
 * restauración), ajustes de cuenta (nombre de sesión + foto de perfil) y, para
 * el admin, fijar los valores como default global del sistema.
 * No conoce HTTP: la apariencia cambia vía appearanceStore (source 'user' →
 * appearance-sync lo sincroniza por campo con la cuenta). */

import { createEl } from '../../utils/dom';
import { safeRun, safeClick } from '../../utils/safe-async';
import { authStore, authAccountName } from '../../store';
import { MediaService, SettingsService } from '../../services';
import { showToast } from '../../components/ui/toast';
import { createSizeSlider } from '../../components/ui/slider';
import { appearanceStore, setAppearanceField, DEFAULT_APPEARANCE, DEFAULT_WALLPAPER, type OsFont } from '../runtime/sync/appearance-store';
import { optimizeImageFile } from '../../utils/image-optimize';
import {
  conjuntosIconos,
  conjuntoIconosStore,
  getConjuntoIconos,
  setConjuntoIconos,
  type ConjuntoIconosId,
} from '../../components/ui/icons/icon-set-store';
import { createProfileSettingsPanel } from './profile-settings';

const FONT_OPTIONS: ReadonlyArray<{ value: OsFont; label: string }> = [
  { value: 'system', label: 'sistema (Dosage Grotesk)' },
  { value: 'mono', label: 'mono' },
  { value: 'sans', label: 'sans' },
];

function section(title: string, ...children: HTMLElement[]): HTMLElement {
  const heading = createEl('h2', { className: 'preferences-conflict__title', textContent: title });
  return createEl('section', { className: 'control-panel__seccion' }, heading, ...children);
}

function hint(text: string): HTMLElement {
  return createEl('p', { className: 'account-app__message', textContent: text });
}

/** Campo del estilo VST: cabecera con etiqueta y valor actual (como el modal
 * del Separador) sobre el control correspondiente. */
function campo(etiqueta: string, valor: string, ...children: HTMLElement[]): HTMLElement {
  const label = createEl('span', { className: 'preferences-panel__etiqueta', textContent: etiqueta });
  const actual = createEl('span', { className: 'preferences-panel__valor', textContent: valor });
  const cabeza = createEl('div', { className: 'preferences-panel__cabeza' }, label, actual);
  return createEl('div', { className: 'preferences-panel__selector' }, cabeza, ...children);
}

/** Selector de fuente del OS (system/mono/sans). */
function buildFontSelector(current: OsFont, disabled: boolean): HTMLElement {
  const options = createEl('div', { className: 'preferences-panel__temas', role: 'group', 'aria-label': 'Seleccionar fuente' });
  for (const option of FONT_OPTIONS) {
    const button = createEl('button', {
      className: 'boton preferences-panel__tema',
      type: 'button',
      textContent: option.label,
      'aria-pressed': String(option.value === current),
      'aria-label': `fuente ${option.label}`,
    });
    if (disabled) button.disabled = true;
    button.addEventListener('click', () => setAppearanceField('font', option.value));
    options.append(button);
  }
  const activa = FONT_OPTIONS.find((option) => option.value === current) ?? FONT_OPTIONS[0];
  return campo('fuente', `apariencia · ${activa.label}`, options);
}

/** Selector de conjunto de iconos (Lucide / Mac 1-Bit; futuros conjuntos entran en el registro). */
function buildIconSetSelector(current: ConjuntoIconosId, disabled: boolean): HTMLElement {
  const options = createEl('div', { className: 'preferences-panel__temas', role: 'group', 'aria-label': 'Seleccionar conjunto de iconos' });
  for (const option of conjuntosIconos) {
    const button = createEl('button', {
      className: 'boton preferences-panel__tema',
      type: 'button',
      textContent: option.etiqueta,
      'aria-pressed': String(option.id === current),
      'aria-label': 'iconos ' + option.etiqueta,
    });
    if (disabled) button.disabled = true;
    button.addEventListener('click', () => setConjuntoIconos(option.id));
    options.append(button);
  }
  const activo = conjuntosIconos.find((option) => option.id === current);
  return campo('iconos', `apariencia · ${activo?.etiqueta ?? current}`, options);
}

/** Fondo de pantalla: subir imagen (MediaService) o restaurar la trama. */
function buildWallpaperControl(current: string): HTMLElement {
  const preview = createEl('div', { className: 'control-panel__wallpaper-vista' });
  const fileInput = createEl('input', { type: 'file', accept: 'image/*' });
  fileInput.classList.add('oculto');

  const uploadButton = createEl('button', {
    className: 'boton',
    textContent: current ? 'cambiar imagen' : 'elegir imagen',
  });
  uploadButton.addEventListener('click', () => fileInput.click());

  fileInput.addEventListener('change', safeClick(async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    /* [297A-29] Optimizar antes de subir: reescala y WebP sin pérdida visible. */
    const optimizada = await optimizeImageFile(file);
    const result = await safeRun(MediaService.upload(optimizada), 'no se pudo subir la imagen');
    if (!result.ok) return;
    setAppearanceField('wallpaper', result.value.url);
    showToast('fondo de pantalla actualizado');
  }));

  const restoreButton = createEl('button', {
    className: 'boton',
    textContent: 'restaurar fondo',
  });
  restoreButton.addEventListener('click', () => setAppearanceField('wallpaper', ''));

  const actions = createEl('div', { className: 'control-panel__wallpaper' }, uploadButton, fileInput, restoreButton);
  const etiquetaFondo = !current || current === DEFAULT_WALLPAPER ? 'fondo por defecto' : 'imagen personalizada';
  return campo('fondo', `apariencia · ${etiquetaFondo}`, preview, actions);
}

/** Escala del shell (0.85–1.3) con restauración. */
function buildScaleControl(current: number): HTMLElement {
  const slider = createSizeSlider('escala', 85, 130, Math.round(current * 100), (value) => {
    setAppearanceField('scale', value / 100);
  }, '%', 5);
  const restore = createEl('button', {
    className: 'boton',
    textContent: 'restaurar escala',
  });
  restore.addEventListener('click', () => setAppearanceField('scale', DEFAULT_APPEARANCE.scale));
  return createEl('div', { className: 'control-panel__escala' }, slider, restore);
}

/** Nombre de la sesión + foto de perfil (reutiliza profile-settings). */
function buildAccountSection(): HTMLElement {
  const name = createEl('p', {
    className: 'account-app__message',
    textContent: `sesión: ${authAccountName(authStore.get())}`,
  });
  const profilePanel = createProfileSettingsPanel();
  return section('cuenta', name, profilePanel);
}

/** Admin: fijar la apariencia actual como default global del sistema. */
function buildAdminDefaults(): HTMLElement | null {
  if (authStore.get().capability !== 'admin') return null;
  const button = createEl('button', {
    className: 'boton',
    textContent: 'guardar como default del sistema',
    'aria-label': 'Fijar la apariencia actual como configuración por defecto del sistema',
  });
  button.addEventListener('click', () => {
    const a = appearanceStore.get();
    void SettingsService.save({
      appearance_wallpaper: a.wallpaper,
      appearance_font: a.font,
      appearance_scale: String(a.scale),
    }).then(() => showToast('default del sistema actualizado')).catch(() => showToast('no se pudo guardar el default'));
  });
  return section('default del sistema', hint('los invitados y las cuentas nuevas heredan estos valores.'), button);
}

/** Panel de control reactivo. */
export function createControlPanel(): { element: HTMLElement; destroy: () => void } {
  const element = createEl('div', { className: 'control-panel', 'data-estilo': 'vst' });
  let stopped = false;

  const render = (): void => {
    if (stopped) return;
    element.replaceChildren();
    const a = appearanceStore.get();
    const apariencia = section(
      'apariencia',
      hint('fondo de pantalla, fuente, iconos y escala se aplican al instante; cada campo tiene restauración.'),
      buildFontSelector(a.font, false),
      buildIconSetSelector(getConjuntoIconos(), false),
      buildWallpaperControl(a.wallpaper),
      buildScaleControl(a.scale),
    );
    const adminDefaults = buildAdminDefaults();
    const account = buildAccountSection();
    element.append(apariencia);
    if (adminDefaults) element.append(adminDefaults);
    element.append(account);
  };

  const stopAppearance = appearanceStore.subscribeSimple(render);
  const stopAuth = authStore.subscribeSimple(() => render());
  const stopIconos = conjuntoIconosStore.subscribeSimple(render);
  const destroy = (): void => {
    if (stopped) return;
    stopped = true;
    stopAppearance();
    stopAuth();
    stopIconos();
  };
  render();
  return { element, destroy };
}
