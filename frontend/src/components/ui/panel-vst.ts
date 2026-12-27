/* wandori.os — PanelVst
 * Scaffold minimo de las ventanas VST: aplica el ancho compartido y ofrece
 * secciones, ayuda y estados de carga/vacio/error con clases neutras. Las apps
 * siguen construyendo su contenido; el shell aporta el scope data-estilo. */

import { createEl } from '../../utils/dom';
import { createVacio } from './empty-state';

export type AnchoPanelVst = 'estrecho' | 'medio' | 'ancho';

export interface PanelVstOptions {
  ancho?: AnchoPanelVst;
  /** Clases propias de la app (layout local) sin repetir vst-panel/ancho. */
  className?: string;
}

export interface PanelVst {
  readonly root: HTMLElement;
  readonly contenido: HTMLElement;
  seccion(titulo: string, ...hijos: HTMLElement[]): HTMLElement;
  ayuda(texto: string): HTMLElement;
  cargando(texto?: string): HTMLElement;
  vacio(texto: string): HTMLElement;
  error(texto: string): HTMLElement;
}

export function crearPanelVst(options: PanelVstOptions = {}): PanelVst {
  const { ancho = 'medio', className } = options;
  const root = createEl('div', {
    className: 'vst-panel vst-panel--' + ancho + (className ? ' ' + className : ''),
  });
  const contenido = createEl('div', { className: 'vst-panel__contenido' });
  root.appendChild(contenido);

  return {
    root,
    contenido,
    seccion(titulo, ...hijos) {
      /* Alias legacy preferences-conflict__title durante la migracion. */
      const heading = createEl('h2', {
        className: 'vst-titulo preferences-conflict__title',
        textContent: titulo,
      });
      return createEl('section', { className: 'vst-seccion' }, heading, ...hijos);
    },
    ayuda(texto) {
      return createEl('p', { className: 'vst-ayuda account-app__message', textContent: texto });
    },
    cargando(texto = 'cargando…') {
      return createEl('p', { className: 'cargando', textContent: texto });
    },
    vacio(texto) {
      return createVacio(texto);
    },
    error(texto) {
      return createVacio(texto);
    },
  };
}
