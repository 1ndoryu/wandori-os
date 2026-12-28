/* wandori.os - Ayudas de visibilidad para el aside (VIS-2026-12-28). */

import { createEl } from '../../utils/dom';
import { AppRegistry, type AppDefinition } from '../../features/runtime/apps/app-registry';
import { aplicarAtributosVisibilidad } from '../../features/visibility/insignia';
import { enlazarMenuVisibilidad } from '../../features/visibility/menu';
import { estadoApp, estaOculta, esAdminActual, modoVisibilidadStore } from '../../features/visibility/store';
import type { EstadoVisibilidad } from '../../features/visibility/registro';

export function modoVisibilidadAsideActivo(): boolean {
  return esAdminActual() && modoVisibilidadStore.get();
}

export function estadoAside(key: string): EstadoVisibilidad | 'oculto' {
  if (!estaOculta('aside', key)) return 'publico';
  return modoVisibilidadAsideActivo() ? 'privado' : 'oculto';
}

export function decorarAside(
  el: HTMLElement,
  kind: string,
  key: string,
  estado: EstadoVisibilidad,
  title: string,
): void {
  if (!modoVisibilidadAsideActivo()) return;
  el.classList.add('visibilidad-ancla');
  aplicarAtributosVisibilidad(el, kind, key, estado);
  enlazarMenuVisibilidad(el, () => ({
    kind,
    key,
    title,
    estado,
    esPublico: estado === 'publico',
  }));
}

/** Apps de Aplicaciones que van en una categoria del aside segun su visibilidad. */
export function appsVisiblesEnMenu(
  grupo: 'music' | 'programming',
  busqueda: string,
): AppDefinition[] {
  const consulta = busqueda.trim().toLowerCase();
  const visibles: AppDefinition[] = [];
  for (const app of AppRegistry.getAll()) {
    if (!app.enMenuAplicaciones) continue;
    if ((app.grupoAside ?? 'music') !== grupo) continue;
    if (consulta && !app.title.toLowerCase().includes(consulta)) continue;
    const estado = estadoApp(app);
    if (estado === 'privado' && !modoVisibilidadAsideActivo()) continue;
    if (estado === 'solo_admin' && !esAdminActual()) continue;
    visibles.push(app);
  }
  return visibles;
}

export function crearBotonTodosVst(texto: string, alAbrir: () => void): HTMLButtonElement | null {
  const estado = estadoAside('vst-todos');
  if (estado === 'oculto') return null;
  const boton = createEl('button', {
    type: 'button',
    className: 'sidebar-nav-link sidebar-accion',
    textContent: texto,
  });
  boton.addEventListener('click', alAbrir);
  decorarAside(boton, 'aside', 'vst-todos', estado, texto);
  return boton;
}
