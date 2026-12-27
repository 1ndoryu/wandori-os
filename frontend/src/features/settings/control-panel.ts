/* wandori.os — Control Panel (Configuración, 297A-29)
 * Panel de control del OS: apariencia (fondo de pantalla, fuente, escala con
 * restauración), ajustes de cuenta (nombre de sesión + foto de perfil) y, para
 * el admin, fijar los valores como default global del sistema.
 * No conoce HTTP: la apariencia cambia vía appearanceStore (source 'user' →
 * appearance-sync lo sincroniza por campo con la cuenta).
 * Render no destructivo: la estructura se construye una vez y cada cambio de
 * store actualiza valores/estado de los controles sin reemplazar su nodo
 * (conserva foco, teclado y arrastre del slider). */

import { createEl } from '../../utils/dom';
import { safeRun, safeClick } from '../../utils/safe-async';
import { authStore, authAccountName } from '../../store';
import { MediaService, SettingsService } from '../../services';
import { showToast } from '../../components/ui/toast';
import { createSizeSlider, setSizeSliderValue } from '../../components/ui/slider';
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
import { crearPanelVst } from '../../components/ui/panel-vst';

const FONT_OPTIONS: ReadonlyArray<{ value: OsFont; label: string }> = [
  { value: 'system', label: 'sistema (Dosage Grotesk)' },
  { value: 'mono', label: 'mono' },
  { value: 'sans', label: 'sans' },
];

function seccionControl(title: string, ...children: HTMLElement[]): HTMLElement {
  const heading = createEl('h2', {
    className: 'vst-titulo preferences-conflict__title',
    textContent: title,
  });
  return createEl('section', { className: 'control-panel__seccion vst-seccion' }, heading, ...children);
}

function hint(text: string): HTMLElement {
  return createEl('p', { className: 'vst-ayuda account-app__message', textContent: text });
}

/** Campo del estilo VST: cabecera con etiqueta y valor actual (como el modal
 * del Separador) sobre el control correspondiente. */
function campo(etiqueta: string, valorInicial: string, ...children: HTMLElement[]): { element: HTMLElement; setValor: (valor: string) => void } {
  const label = createEl('span', { className: 'vst-campo__etiqueta preferences-panel__etiqueta', textContent: etiqueta });
  const actual = createEl('span', { className: 'vst-campo__valor preferences-panel__valor', textContent: valorInicial });
  const cabeza = createEl('div', { className: 'vst-campo__cabecera preferences-panel__cabeza' }, label, actual);
  return {
    element: createEl('div', { className: 'vst-campo preferences-panel__selector' }, cabeza, ...children),
    setValor: (valor) => { actual.textContent = valor; },
  };
}

/** Selector de fuente del OS (system/mono/sans). */
function buildFontSelector(current: OsFont): { element: HTMLElement; update: (value: OsFont) => void } {
  const options = createEl('div', {
    className: 'vst-segmentado preferences-panel__temas',
    role: 'group',
    'aria-label': 'Seleccionar fuente',
  });
  const buttons = new Map<OsFont, HTMLButtonElement>();
  for (const option of FONT_OPTIONS) {
    const button = createEl('button', {
      className: 'boton vst-segmentado__opcion preferences-panel__tema',
      type: 'button',
      textContent: option.label,
      'aria-pressed': String(option.value === current),
      'aria-label': `fuente ${option.label}`,
    });
    button.addEventListener('click', () => setAppearanceField('font', option.value));
    buttons.set(option.value, button);
    options.append(button);
  }
  const valorInicial = FONT_OPTIONS.find((o) => o.value === current) ?? FONT_OPTIONS[0];
  const field = campo('fuente', `apariencia · ${valorInicial.label}`, options);
  return {
    element: field.element,
    update: (value) => {
      for (const option of FONT_OPTIONS) {
        buttons.get(option.value)?.setAttribute('aria-pressed', String(option.value === value));
      }
      const activa = FONT_OPTIONS.find((option) => option.value === value) ?? FONT_OPTIONS[0];
      field.setValor(`apariencia · ${activa.label}`);
    },
  };
}

/** Selector de conjunto de iconos (Lucide / Mac 1-Bit; futuros conjuntos entran en el registro). */
function buildIconSetSelector(current: ConjuntoIconosId): { element: HTMLElement; update: (value: ConjuntoIconosId) => void } {
  const options = createEl('div', {
    className: 'vst-segmentado preferences-panel__temas',
    role: 'group',
    'aria-label': 'Seleccionar conjunto de iconos',
  });
  const buttons = new Map<ConjuntoIconosId, HTMLButtonElement>();
  for (const option of conjuntosIconos) {
    const button = createEl('button', {
      className: 'boton vst-segmentado__opcion preferences-panel__tema',
      type: 'button',
      textContent: option.etiqueta,
      'aria-pressed': String(option.id === current),
      'aria-label': 'iconos ' + option.etiqueta,
    });
    button.addEventListener('click', () => setConjuntoIconos(option.id));
    buttons.set(option.id, button);
    options.append(button);
  }
  const activoInicial = conjuntosIconos.find((option) => option.id === current);
  const field = campo('iconos', `apariencia · ${activoInicial?.etiqueta ?? current}`, options);
  return {
    element: field.element,
    update: (value) => {
      for (const option of conjuntosIconos) {
        buttons.get(option.id)?.setAttribute('aria-pressed', String(option.id === value));
      }
      const activo = conjuntosIconos.find((option) => option.id === value);
      field.setValor(`apariencia · ${activo?.etiqueta ?? value}`);
    },
  };
}

/** Fondo de pantalla: subir imagen (MediaService) o restaurar la trama. */
function buildWallpaperControl(current: string): { element: HTMLElement; update: (value: string) => void } {
  const preview = createEl('div', { className: 'control-panel__wallpaper-vista' });
  const fileInput = createEl('input', { type: 'file', accept: 'image/*', 'aria-label': 'elegir imagen de fondo' });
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
  const etiquetaFondo = (value: string): string => (!value || value === DEFAULT_WALLPAPER ? 'fondo por defecto' : 'imagen personalizada');
  const field = campo('fondo', `apariencia · ${etiquetaFondo(current)}`, preview, actions);
  return {
    element: field.element,
    update: (value) => {
      uploadButton.textContent = value ? 'cambiar imagen' : 'elegir imagen';
      field.setValor(`apariencia · ${etiquetaFondo(value)}`);
    },
  };
}

/** Escala del shell (0.85–1.3) con restauración. */
function buildScaleControl(current: number): { element: HTMLElement; update: (value: number) => void } {
  const slider = createSizeSlider('escala', 85, 130, Math.round(current * 100), (value) => {
    setAppearanceField('scale', value / 100);
  }, '%', 5);
  const restore = createEl('button', {
    className: 'boton',
    textContent: 'restaurar escala',
  });
  restore.addEventListener('click', () => setAppearanceField('scale', DEFAULT_APPEARANCE.scale));
  return {
    element: createEl('div', { className: 'control-panel__escala' }, slider, restore),
    update: (value) => { setSizeSliderValue(slider, Math.round(value * 100), '%'); },
  };
}

/** Nombre de la sesión + foto de perfil (reutiliza profile-settings). */
function buildAccountSection(): { element: HTMLElement; update: () => void } {
  const name = createEl('p', {
    className: 'vst-ayuda account-app__message',
    textContent: `sesión: ${authAccountName(authStore.get())}`,
  });
  const profilePanel = createProfileSettingsPanel();
  return {
    element: seccionControl('cuenta', name, profilePanel),
    update: () => { name.textContent = `sesión: ${authAccountName(authStore.get())}`; },
  };
}

/** Admin: fijar la apariencia actual como default global del sistema. */
function buildAdminDefaults(): HTMLElement {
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
  return seccionControl('default del sistema', hint('los invitados y las cuentas nuevas heredan estos valores.'), button);
}

/** Panel de control reactivo. */
export function createControlPanel(): { element: HTMLElement; destroy: () => void } {
  const panel = crearPanelVst({ ancho: 'medio', className: 'control-panel' });
  let stopped = false;

  const estadoApariencia = appearanceStore.get();
  const fuente = buildFontSelector(estadoApariencia.font);
  const iconos = buildIconSetSelector(getConjuntoIconos());
  const fondo = buildWallpaperControl(estadoApariencia.wallpaper);
  const escala = buildScaleControl(estadoApariencia.scale);
  const apariencia = seccionControl(
    'apariencia',
    hint('fondo de pantalla, fuente, iconos y escala se aplican al instante; cada campo tiene restauración.'),
    fuente.element,
    iconos.element,
    fondo.element,
    escala.element,
  );
  const cuenta = buildAccountSection();
  let adminDefaults: HTMLElement | null = null;

  const syncAdmin = (): void => {
    const esAdmin = authStore.get().capability === 'admin';
    if (esAdmin && !adminDefaults) {
      adminDefaults = buildAdminDefaults();
      panel.contenido.insertBefore(adminDefaults, cuenta.element);
    } else if (!esAdmin && adminDefaults) {
      adminDefaults.remove();
      adminDefaults = null;
    }
  };

  const updateApariencia = (): void => {
    const a = appearanceStore.get();
    fuente.update(a.font);
    fondo.update(a.wallpaper);
    escala.update(a.scale);
  };
  const updateIconos = (): void => {
    iconos.update(getConjuntoIconos());
  };

  panel.contenido.append(apariencia, cuenta.element);
  syncAdmin();

  const stopAppearance = appearanceStore.subscribeSimple(() => {
    if (!stopped) updateApariencia();
  });
  const stopAuth = authStore.subscribeSimple(() => {
    if (stopped) return;
    cuenta.update();
    syncAdmin();
  });
  const stopIconos = conjuntoIconosStore.subscribeSimple(() => {
    if (!stopped) updateIconos();
  });
  const destroy = (): void => {
    if (stopped) return;
    stopped = true;
    stopAppearance();
    stopAuth();
    stopIconos();
  };
  return { element: panel.root, destroy };
}
