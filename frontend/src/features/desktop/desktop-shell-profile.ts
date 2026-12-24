import { FileUser } from 'lucide';
import { createEl } from '../../utils/dom';
import { createProfileSettingsPanel } from '../settings/profile-settings';
import { setProfileSettingsToggle } from '../runtime/commands/profile-commands';
import type { AppToolbarGroup } from '../runtime/apps/app-registry';
import {
  windowStore, focusWindow, restoreWindow, registerShellWindow, minimizeWindow,
} from '../runtime/session/window-manager';
import { authStore } from '../../store';

export interface ShellProfile {
  openOrFocus(): void;
  setVisible(visible: boolean): void;
  destroy(): void;
}

function registerProfileWindow(
  instanceId: string,
  content: HTMLElement,
  toolbar: AppToolbarGroup[],
  height: number,
): void {
  registerShellWindow({
    instanceId,
    title: 'Perfil',
    icon: FileUser,
    content,
    initialBounds: { x: 44, y: 42, w: 470, h: height },
    focused: true,
    cssClass: 'desktop-profile-window',
    layout: 'full-bleed',
    toolbar,
  });
}

/* Profile como shell window.
 * [297A-29 F3] El contenido es un wrapper: header del perfil + panel de
 * configuración SOLO para admins. Un invitado no debe tener el panel en el
 * DOM ni handler registrado: el panel se monta/desmonta reactivamente según
 * authStore (login/logout en vivo), igual que el toolbar. El toggle lo
 * registra el shell y se limpia al destruir. */
export function createShellProfile(profile: HTMLElement): ShellProfile {
  const instanceId = 'shell-profile';
  const windowContent = createEl('div', { className: 'desktop-profile-window__content' });
  windowContent.append(profile);
  let settingsPanel: HTMLElement | null = null;
  function syncProfileSettingsPanel(): void {
    const isAdmin = authStore.get().capability === 'admin';
    if (isAdmin && !settingsPanel) {
      settingsPanel = createProfileSettingsPanel();
      /* Oculto por defecto; se abre con el comando 'profile:settings'.
       * Clase canónica .oculto (display:none !important): el atributo HTML
       * hidden NO funciona porque config-tab-content define display:flex y
       * anula el [hidden] del browser. */
      settingsPanel.classList.add('oculto');
      windowContent.append(settingsPanel);
    } else if (!isAdmin && settingsPanel) {
      settingsPanel.remove();
      settingsPanel = null;
    }
  }
  /* subscribe llama al listener inmediatamente (estado inicial) */
  const stopAuthSync = authStore.subscribe(syncProfileSettingsPanel);
  /* Toolbar de la ventana Perfil: solo admins ven el botón (adminOnly). */
  const profileToolbar: AppToolbarGroup[] = [
    { label: 'Perfil', items: ['profile:settings'] },
  ];
  setProfileSettingsToggle(() => {
    if (!settingsPanel) return; /* fail-closed: no hay panel montado */
    settingsPanel.classList.toggle('oculto');
  });
  /* No se registra al crear el shell: Perfil solo se abre a demanda
   * (openOrFocus). Antes se registraba aquí y se abría siempre al cargar. */

  function openOrFocus(): void {
    const existing = windowStore.get().find(w => w.instanceId === instanceId);
    if (existing) {
      if (existing.state === 'minimized') restoreWindow(instanceId);
      focusWindow(instanceId);
      return;
    }
    registerProfileWindow(instanceId, windowContent, profileToolbar, 224);
  }

  function setVisible(visible: boolean): void {
    const win = windowStore.get().find(w => w.instanceId === instanceId);
    if (!win) return; /* Sin ventana abierta no se crea: visibilidad ≠ apertura. */
    if (!visible) {
      minimizeWindow(instanceId);
      return;
    }
    if (win.state === 'minimized') restoreWindow(instanceId);
    focusWindow(instanceId);
  }

  return {
    openOrFocus,
    setVisible,
    destroy: () => {
      setProfileSettingsToggle(null);
      stopAuthSync();
    },
  };
}
