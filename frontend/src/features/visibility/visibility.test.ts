import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./api', () => ({
  getOcultas: vi.fn(async () => ({ apps: [], aside: [], pages: [], plugins: [] })),
  getCatalogoAdmin: vi.fn(async () => ({ items: [], totales: { total: 0, publicos: 0, privados: 0, solo_admin: 0 } })),
  patchSiteVisibilidad: vi.fn(async (scope: string, key: string, isPublic: boolean) => ({
    scope, key, is_public: isPublic, estado: isPublic ? 'publico' : 'privado',
  })),
  patchPluginStatus: vi.fn(async () => undefined),
  patchMediaVisibility: vi.fn(async () => undefined),
}));

vi.mock('../../services', () => ({
  ArticleService: { update: vi.fn(async (id: string) => ({ id, status: 'published' })) },
  ProductService: { update: vi.fn(async (id: string) => ({ id, is_active: true })) },
  ProjectService: { update: vi.fn(async (id: string) => ({ id, is_visible: true })) },
}));

import { authStore } from '../../store';
import { anotarNodo, previewPublicStore } from '../runtime/workspace/stores';
import {
  OCULTAS_VACIAS,
  accionParaEstado,
  esAppSoloAdmin,
  esAppToggleable,
  type ItemVisibilidad,
} from './registro';
import {
  alternarModoVisibilidad,
  alternarVisibilidad,
  appVisibleEnSuperficie,
  cargarOcultas,
  estadoApp,
  estaAppOculta,
  estaOculta,
  modoVisibilidadStore,
  onVisibilidadCambiada,
  puedeAbrirApp,
  visibilidadStore,
} from './store';
import { patchPluginStatus, patchSiteVisibilidad } from './api';
import { abrirMenuVisibilidad, cerrarMenuVisibilidad, enlazarMenuVisibilidad } from './menu';
import { crearBadgePaginaVisibilidad } from './pagina-badge';

function item(over: Partial<ItemVisibilidad>): ItemVisibilidad {
  return {
    kind: 'app',
    key: 'gramo',
    title: 'Gramo',
    es_publico: true,
    estado: 'publico',
    source: 'site_visibility',
    actions: ['hacer-privado'],
    href: null,
    ...over,
  };
}

describe('visibilidad: registro y estado', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    delete document.body.dataset.modoVisibilidad;
    modoVisibilidadStore.set(false);
    previewPublicStore.set(false);
    visibilidadStore.set({ ocultas: OCULTAS_VACIAS, catalogo: null, cargandoCatalogo: false });
    authStore.set({ isAuthenticated: true, userId: 'u1', capability: 'admin' });
    vi.clearAllMocks();
  });

  it('clasifica apps toggleables y fijas de solo admin', () => {
    expect(esAppToggleable('gramo')).toBe(true);
    expect(esAppToggleable('admin')).toBe(false);
    expect(esAppSoloAdmin('terminal-linux')).toBe(false);
    expect(esAppToggleable('terminal-linux')).toBe(true);
    expect(accionParaEstado(true)).toBe('hacer-privado');
    expect(accionParaEstado(false)).toBe('hacer-publico');
  });

  it('el escritorio marca publica la terminal por defecto', () => {
    const terminal = anotarNodo({ id: 'prog-terminal', parentId: 'desktop', type: 'app', label: 'Terminal', refId: 'terminal-linux', requires: 'public' }, true);
    expect(terminal?.visibilidad).toBe('publico');
    // Sin sesion y sin modo, la app publica se abre igual.
    authStore.set({ isAuthenticated: false, userId: null, capability: 'public' });
    expect(puedeAbrirApp({ id: 'terminal-linux', requires: 'public' })).toBe(true);
    const iconos = anotarNodo({ id: 'prog-icon-editor', parentId: 'desktop', type: 'app', label: 'Iconos', refId: 'icon-editor', requires: 'public' }, true);
    expect(iconos?.visibilidad).toBe('publico');
  });
  it('oculta apps privadas fuera del modo incluso para la administradora', () => {
    visibilidadStore.set({
      ocultas: { apps: ['gramo'], aside: [], pages: ['/store'], plugins: [] },
      catalogo: null,
      cargandoCatalogo: false,
    });
    const gramo = { id: 'gramo', requires: 'public' };
    expect(estadoApp(gramo)).toBe('privado');
    expect(appVisibleEnSuperficie(gramo)).toBe(false);
    expect(puedeAbrirApp(gramo)).toBe(false);
    expect(estaAppOculta('store')).toBe(true);
    expect(estaOculta('page', '/store')).toBe(true);
    expect(estaOculta('page', '/about')).toBe(false);

    modoVisibilidadStore.set(true);
    expect(appVisibleEnSuperficie(gramo)).toBe(true);
    expect(puedeAbrirApp(gramo)).toBe(true);

    authStore.set({ isAuthenticated: false, userId: null, capability: 'public' });
    expect(estadoApp({ id: 'navegador', requires: 'public' })).toBe('publico');
    expect(estadoApp({ id: 'icon-editor', requires: 'public' })).toBe('publico');
    expect(appVisibleEnSuperficie({ id: 'icon-editor', requires: 'public' })).toBe(true);
    expect(appVisibleEnSuperficie({ id: 'admin', requires: 'admin' })).toBe(false);
    expect(puedeAbrirApp({ id: 'terminal-linux', requires: 'admin' })).toBe(false);
  });

  it('considera el plugin hidden como app privada', async () => {
    vi.mocked((await import('./api')).getOcultas).mockResolvedValueOnce({
      apps: [], aside: [], pages: [], plugins: ['replica'],
    });
    await cargarOcultas();
    expect(estaAppOculta('replica')).toBe(true);
    expect(estaAppOculta('gramo')).toBe(false);
  });

  it('alternar modo apaga la vista publica y marca el body', async () => {
    previewPublicStore.set(true);
    await alternarModoVisibilidad();
    expect(modoVisibilidadStore.get()).toBe(true);
    expect(previewPublicStore.get()).toBe(false);
    expect(document.body.dataset.modoVisibilidad).toBe('on');
    await alternarModoVisibilidad();
    expect(modoVisibilidadStore.get()).toBe(false);
    expect(document.body.dataset.modoVisibilidad).toBeUndefined();
  });

  it('alternarVisibilidad de app llama a la API, actualiza stores y emite evento', async () => {
    visibilidadStore.set({
      ocultas: OCULTAS_VACIAS,
      catalogo: { items: [item({})], totales: { total: 1, publicos: 1, privados: 0, solo_admin: 0 } },
      cargandoCatalogo: false,
    });
    const cambios: unknown[] = [];
    const dejar = onVisibilidadCambiada((c) => cambios.push(c));
    const ok = await alternarVisibilidad(item({}), false);
    dejar();
    expect(ok).toBe(true);
    expect(patchSiteVisibilidad).toHaveBeenCalledWith('app', 'gramo', false);
    expect(visibilidadStore.get().ocultas.apps).toContain('gramo');
    expect(visibilidadStore.get().catalogo?.items[0]?.estado).toBe('privado');
    expect(visibilidadStore.get().catalogo?.totales.privados).toBe(1);
    expect(cambios).toHaveLength(1);
  });

  it('alternarVisibilidad de plugin traduce a hidden/available', async () => {
    visibilidadStore.set({
      ocultas: OCULTAS_VACIAS,
      catalogo: {
        items: [item({ kind: 'plugin', key: 'gramo', source: 'plugins.status' })],
        totales: { total: 1, publicos: 1, privados: 0, solo_admin: 0 },
      },
      cargandoCatalogo: false,
    });
    await alternarVisibilidad(item({ kind: 'plugin', key: 'gramo', source: 'plugins.status' }), false);
    expect(patchPluginStatus).toHaveBeenCalledWith('gramo', 'hidden');
    expect(visibilidadStore.get().ocultas.plugins).toContain('gramo');
  });

  it('no permite alternar items solo_admin ni a sesiones sin admin', async () => {
    const fijo = item({ estado: 'solo_admin', es_publico: false, actions: [] });
    expect(await alternarVisibilidad(fijo, true)).toBe(false);
    authStore.set({ isAuthenticated: false, userId: null, capability: 'public' });
    expect(await alternarVisibilidad(item({}), false)).toBe(false);
    expect(patchSiteVisibilidad).not.toHaveBeenCalled();
  });

  it('menú contextual reutiliza el menú del OS y cierra con Escape', async () => {
    visibilidadStore.set({
      ocultas: OCULTAS_VACIAS,
      catalogo: { items: [item({})], totales: { total: 1, publicos: 1, privados: 0, solo_admin: 0 } },
      cargandoCatalogo: false,
    });
    const ancla = document.createElement('div');
    document.body.append(ancla);
    for (let i = 0; i < 3; i += 1) {
      const zona = i === 0 ? { kind: 'app', key: 'gramo', title: 'Gramo' } : { kind: 'article', key: 'x', title: 'X' };
      abrirMenuVisibilidad(zona, { clientX: 10, clientY: 10 });
      const menu = document.querySelector('.desktop-context-menu');
      expect(menu).not.toBeNull();
      await new Promise((r) => setTimeout(r, 0));
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      expect(document.querySelector('.desktop-context-menu')).toBeNull();
      cerrarMenuVisibilidad();
      const acciones = menu?.querySelectorAll('.desktop-context-menu__item:not(.desktop-context-menu__item--disabled)');
      if (i === 0) {
        expect(acciones).toHaveLength(1);
        expect(acciones?.[0]?.textContent).toBe('Hacer privado');
        expect(menu?.querySelector('.desktop-context-menu__icon svg')?.getAttribute('viewBox')).toBe('0 0 16 16');
      } else {
        expect(acciones).toHaveLength(0);
      }
    }
    const quitar = enlazarMenuVisibilidad(ancla, () => ({ kind: 'app', key: 'gramo', title: 'Gramo' }));
    ancla.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 5, clientY: 5 }));
    expect(document.querySelector('.desktop-context-menu')).not.toBeNull();
    quitar();
    cerrarMenuVisibilidad();
  });

  function prepararPaginaPrivada(): void {
    history.replaceState(null, '', '/store');
    visibilidadStore.set({
      ocultas: { apps: [], aside: [], pages: ['/store'], plugins: [] },
      catalogo: {
        items: [item({
          kind: 'page', key: '/store', title: 'Tienda', es_publico: false,
          estado: 'privado', actions: ['hacer-publico'], href: '/store',
        })],
        totales: { total: 1, publicos: 0, privados: 1, solo_admin: 0 },
      },
      cargandoCatalogo: false,
    });
  }

  it('insignia de pagina muestra y alterna la visibilidad de la pagina actual', async () => {
    prepararPaginaPrivada();
    const badge = crearBadgePaginaVisibilidad();
    document.body.append(badge.element);
    expect(badge.element.hidden).toBe(true);
    modoVisibilidadStore.set(true);
    expect(badge.element.hidden).toBe(false);
    expect(badge.element.dataset.visibilidadKind).toBe('page');
    expect(badge.element.dataset.visibilidadKey).toBe('/store');
    expect(badge.element.dataset.visibilidadEstado).toBe('privado');
    expect(badge.element.textContent).toContain('Tienda');

    badge.element.click();
    const opcion = document.querySelector<HTMLElement>('.desktop-context-menu .desktop-context-menu__item:not(.desktop-context-menu__item--disabled)');
    expect(opcion?.textContent).toBe('Hacer público');
    opcion?.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(patchSiteVisibilidad).toHaveBeenCalledWith('page', '/store', true);
    expect(badge.element.dataset.visibilidadEstado).toBe('publico');

    modoVisibilidadStore.set(false);
    expect(badge.element.hidden).toBe(true);
    badge.destroy();
    cerrarMenuVisibilidad();
    history.replaceState(null, '', '/');
  });
});
