/* wandori.os — Reframe de ventanas al cambiar el workspace (PB-WEB-1)
 * La ventana del VST abierta con pantalla estrecha se encoge en el clamp; al
 * ensanchar el workspace el reframe le devuelve su tamaño deseado sin recargar. */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  closeAllWindows,
  openWindow,
  openRestoredWindow,
  reframeAllWindows,
  toggleMaximizeWindow,
  updateWindowBounds,
  windowStore,
} from '../../session/window-manager';
import {
  _resetWindowCountersForTest as resetWindowCounters,
  setWorkspaceBounds,
  tamanoInicialAjustado,
} from '../../session/window-store';
import type { AppDefinition } from '../../apps/app-registry';
import type { MountedView } from '../../../../core/lifecycle';

const VST_TAMANO = { ancho: 896, alto: 656 };

const vstApp: AppDefinition = {
  id: 'test-vst-reframe',
  title: 'VST de prueba',
  icon: [],
  singleton: false,
  requires: 'public',
  tamanoInicial: VST_TAMANO,
  render: () => ({ element: document.createElement('div') }),
};

const appSinTamano: AppDefinition = {
  id: 'test-app-reframe',
  title: 'App de prueba',
  icon: [],
  singleton: false,
  requires: 'public',
  render: () => ({ element: document.createElement('div') }),
};

const vista = (): MountedView => ({ element: document.createElement('div') });

function abrirVst(): string {
  return openWindow(vstApp, vista(), new AbortController(), tamanoInicialAjustado(VST_TAMANO));
}

function boundsDe(instanceId: string) {
  return windowStore.get().find((w) => w.instanceId === instanceId)?.bounds;
}

beforeEach(() => {
  resetWindowCounters();
  closeAllWindows();
  setWorkspaceBounds(1200, 800);
});

describe('reframeAllWindows [PB-WEB-1]', () => {
  it('la ventana del VST abierta con pantalla estrecha recupera su tamaño al ensanchar', () => {
    setWorkspaceBounds(480, 800);
    const id = abrirVst();
    expect(boundsDe(id)).toEqual({ x: 0, y: 40, w: 480, h: 351 });

    setWorkspaceBounds(1400, 900);
    reframeAllWindows('sync');

    expect(boundsDe(id)).toEqual({ x: 0, y: 40, w: 896, h: 656 });
  });

  it('al encoger el workspace la ventana se recorta y al recuperarlo vuelve a su tamaño', () => {
    const id = abrirVst();
    expect(boundsDe(id)).toEqual({ x: 40, y: 40, w: 896, h: 656 });

    setWorkspaceBounds(600, 500);
    reframeAllWindows('sync');
    expect(boundsDe(id)).toEqual({ x: 40, y: 40, w: 600, h: 500 });

    setWorkspaceBounds(1400, 900);
    reframeAllWindows('sync');
    expect(boundsDe(id)).toEqual({ x: 40, y: 40, w: 896, h: 656 });
  });

  it('un resize manual manda: la ventana no crece por encima de lo que pidió la persona', () => {
    const id = abrirVst();
    updateWindowBounds(id, { w: 500, h: 400 });

    setWorkspaceBounds(600, 500);
    reframeAllWindows('sync');
    setWorkspaceBounds(1400, 900);
    reframeAllWindows('sync');

    expect(boundsDe(id)).toEqual({ x: 40, y: 40, w: 500, h: 400 });
  });

  it('mover la ventana no pisa el tamaño deseado', () => {
    setWorkspaceBounds(480, 800);
    const id = abrirVst();
    updateWindowBounds(id, { x: 10, y: 20 });

    setWorkspaceBounds(1400, 900);
    reframeAllWindows('sync');

    expect(boundsDe(id)).toEqual({ x: 10, y: 20, w: 896, h: 656 });
  });

  it('maximizada con pantalla estrecha y ensanchada: al restaurar vuelve al tamaño deseado', () => {
    setWorkspaceBounds(480, 800);
    const id = abrirVst();
    toggleMaximizeWindow(id);

    setWorkspaceBounds(1400, 900);
    reframeAllWindows('sync');
    expect(boundsDe(id)).toEqual({ x: 0, y: 0, w: 1400, h: 900 });

    toggleMaximizeWindow(id);
    expect(boundsDe(id)).toEqual({ x: 0, y: 40, w: 896, h: 656 });
  });

  it('restaurada de sesión con pantalla estrecha y luego ensanchada recupera su tamaño', () => {
    setWorkspaceBounds(480, 800);
    const id = openRestoredWindow(vstApp, vista(), new AbortController(), {
      bounds: { x: 0, y: 40, w: 480, h: 351 },
      state: 'open',
      zIndex: 10,
      focused: true,
    });

    setWorkspaceBounds(1400, 900);
    reframeAllWindows('sync');

    expect(boundsDe(id)).toEqual({ x: 0, y: 40, w: 896, h: 656 });
  });

  it('una app sin tamaño inicial también recupera el tamaño con el que se abrió', () => {
    setWorkspaceBounds(480, 800);
    const id = openWindow(appSinTamano, vista(), new AbortController());
    expect(boundsDe(id)?.w).toBe(480);

    setWorkspaceBounds(1400, 900);
    reframeAllWindows('sync');

    expect(boundsDe(id)).toEqual({ x: 40, y: 40, w: 640, h: 480 });
  });
});
