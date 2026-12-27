import { createDesktopWindow } from './components/desktop-window';
import { windowStore, focusWindow, closeWindow, minimizeWindow } from '../runtime/session/window-manager';
import { CommandRegistry } from '../runtime/command-registry';
import { enableDragResize } from './utils/drag-resize';

type ShellWindow = ReturnType<typeof windowStore.get>[number];

interface RenderedWindow {
  el: HTMLElement;
  cleanup: () => void;
  destroy: () => void;
}

function maximizeWindowCommand(instanceId: string): void {
  void CommandRegistry.execute('window:maximize', {
    targets: [{ id: instanceId, kind: 'window' }],
  });
}

function mountWindow(
  win: ShellWindow,
  container: HTMLElement,
  rendered: Map<string, RenderedWindow>,
): void {
  const windowHandle = createDesktopWindow({
    title: win.title,
    content: win.content,
    /* [018A-1] Franja inferior opcional de la ventana. */
    actions: win.actions,
    className: win.cssClass ?? `desktop-window--${win.appId}`,
    layout: win.layout,
    estilo: win.app?.estilo,
    sinMarco: win.sinMarco,
    sinToolbar: win.sinToolbar,
    toolbar: win.toolbar,
    active: win.focused,
    resizable: true,
    onClose: () => {
      /* closeWindow es el único dueño del teardown y MountedView.destroy.
       * Así app_closed no se emite dos veces desde shell y app. */
      closeWindow(win.instanceId);
    },
    onMinimize: () => { minimizeWindow(win.instanceId); },
    onMaximize: () => maximizeWindowCommand(win.instanceId),
  });
  const el = windowHandle.element;
  el.style.setProperty('--win-x', `${win.bounds.x}px`);
  el.style.setProperty('--win-y', `${win.bounds.y}px`);
  el.style.setProperty('--win-w', `${win.bounds.w}px`);
  el.style.setProperty('--win-h', `${win.bounds.h}px`);
  el.classList.add('desktop-window--interactiva');
  const titleBar = el.querySelector('.desktop-window__titlebar') as HTMLElement;
  let cleanup = () => {};
  if (titleBar) {
    cleanup = enableDragResize({
      windowEl: el,
      instanceId: win.instanceId,
      dragHandle: titleBar,
      resizable: true,
    });
  }
  el.addEventListener('mousedown', () => { focusWindow(win.instanceId); });
  /* El toque sobre el cuerpo tambien trae la ventana al frente: en captura y con
   * pointerdown, porque el contenido (p. ej. el grid del Finder) puede frenar el
   * mousedown de compatibilidad del tactil y la ventana de abajo no se enfocaba
   * salvo tocando su barra de titulo. */
  el.addEventListener('pointerdown', () => { focusWindow(win.instanceId); }, true);
  /* El contenido VST es un iframe: el clic dentro no burbujea al padre, pero el iframe sí gana
   * el foco al tocarlo; ese foco trae su ventana al frente igual que el mousedown fuera de él. */
  const alEntrarFoco = () => {
    if (!windowStore.get().find((w) => w.instanceId === win.instanceId)?.focused) focusWindow(win.instanceId);
  };
  el.addEventListener('focusin', alEntrarFoco);
  el.addEventListener('focus', alEntrarFoco, true);
  container.appendChild(el);
  rendered.set(win.instanceId, { el, cleanup, destroy: windowHandle.destroy });
}

function applyWindowState(entry: RenderedWindow, win: ShellWindow): void {
  const el = entry.el;
  el.classList.toggle('desktop-window--minimizada', win.state === 'minimized');
  el.classList.toggle('desktop-window--maximized', win.state === 'maximized');
  el.style.setProperty('--win-z', String(win.zIndex));
  el.classList.toggle('desktop-window--active', win.focused);
  el.style.setProperty('--win-x', `${win.bounds.x}px`);
  el.style.setProperty('--win-y', `${win.bounds.y}px`);
  el.style.setProperty('--win-w', `${win.bounds.w}px`);
  el.style.setProperty('--win-h', `${win.bounds.h}px`);
  /* [018A-77] El título de la barra se deriva del store (única fuente de
   * verdad). La navegación interna del Finder actualiza win.title y aquí
   * se sincroniza el DOM; antes se mutaba el DOM a mano y la taskbar
   * (fiel al store) quedaba desincronizada. */
  const titleEl = el.querySelector('.desktop-window__title');
  if (titleEl && titleEl.textContent !== win.title) titleEl.textContent = win.title;
}

export function bindDesktopWindows(container: HTMLElement): { destroy: () => void } {
  const rendered = new Map<string, RenderedWindow>();
  const stopWindows = windowStore.subscribe((windows) => {
    for (const win of windows) {
      if (!rendered.has(win.instanceId)) mountWindow(win, container, rendered);
    }
    for (const [id, entry] of rendered) {
      if (!windows.find(w => w.instanceId === id)) {
        entry.cleanup();
        entry.destroy();
        entry.el.remove();
        rendered.delete(id);
      }
    }
    for (const win of windows) {
      const entry = rendered.get(win.instanceId);
      if (entry) applyWindowState(entry, win);
    }
  });
  return {
    destroy: () => {
      stopWindows();
      for (const entry of rendered.values()) {
        entry.cleanup();
        entry.destroy();
        entry.el.remove();
      }
      rendered.clear();
    },
  };
}
