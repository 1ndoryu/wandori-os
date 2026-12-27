/* wandori.os — Estadísticas como programa del OS
 * Tres vistas reales con los datos de AnalyticsService.getStats():
 * resumen (métricas), contenido (top artículos) y actividad (últimos eventos).
 * Sin pestañas ni textos para dimensiones que el backend no entrega. */

import { Download } from 'lucide';
import { crearIcono as createElement } from '../../components/ui/icons/crear-icono';
import { AnalyticsService } from '../../services';
import type { AnalyticsStats } from '../../api/types';
import { createTabs } from '../../components/ui/tabs';
import { createVacio } from '../../components/ui/empty-state';
import { createEl } from '../../utils/dom';

type PanelId = 'resumen' | 'contenido' | 'actividad';

const ETIQUETAS_EVENTO: Record<string, string> = {
  page_view: 'vista de página',
  click: 'clic',
  download: 'descarga',
  purchase: 'compra',
  app: 'app abierta',
  window: 'ventana',
  error: 'error',
  publish: 'publicación',
  theme: 'tema',
  copy: 'copia',
};

function metricGrid(stats: AnalyticsStats): HTMLElement {
  const grid = createEl('div', { className: 'estadisticas-grid' });
  const metrics = [
    [stats.total_page_views, 'páginas vistas'],
    [stats.total_clicks, 'clics'],
    [stats.total_downloads, 'descargas'],
    [stats.total_purchases, 'compras'],
  ] as const;
  for (const [value, label] of metrics) {
    grid.appendChild(createEl('div', { className: 'estadisticas-item' },
      createEl('div', { className: 'estadisticas-valor', textContent: String(value) }),
      createEl('div', { className: 'estadisticas-etiqueta', textContent: label }),
    ));
  }
  return grid;
}

function renderPanel(panel: HTMLElement, id: PanelId, stats: AnalyticsStats): void {
  panel.replaceChildren();
  if (id === 'resumen') {
    panel.appendChild(metricGrid(stats));
    return;
  }
  if (id === 'contenido') {
    panel.appendChild(createEl('h3', { textContent: 'artículos más vistos' }));
    if (stats.top_articles.length === 0) {
      panel.appendChild(createVacio('no hay artículos con visitas.'));
      return;
    }
    for (const article of stats.top_articles) {
      panel.appendChild(createEl('div', { className: 'estadisticas-fila' },
        createEl('span', { textContent: article.title }),
        createEl('span', { className: 'estadisticas-fila__meta', textContent: `${article.views} vistas` }),
      ));
    }
    return;
  }
  panel.appendChild(createEl('h3', { textContent: 'actividad reciente' }));
  if (stats.recent_events.length === 0) {
    panel.appendChild(createVacio('no hay actividad reciente.'));
    return;
  }
  for (const event of stats.recent_events) {
    const etiqueta = ETIQUETAS_EVENTO[event.event_type] ?? event.event_type;
    const detalle = event.target_type ? `${etiqueta} · ${event.target_type}` : etiqueta;
    panel.appendChild(createEl('div', { className: 'estadisticas-fila' },
      createEl('span', { textContent: detalle }),
      createEl('time', {
        className: 'estadisticas-fila__meta',
        textContent: new Date(event.created_at).toLocaleString('es'),
      }),
    ));
  }
}

export function createAnalyticsPanel(signal?: AbortSignal): { element: HTMLElement; actions: HTMLElement; destroy: () => void } {
  const root = createEl('div', { className: 'analyticsPanel', 'data-estilo': 'vst' });
  /* La exportación vive en la franja de acciones de la ventana (como Admin). */
  const actionsBar = createEl('div', { className: 'desktop-window__actions', 'data-estilo': 'vst' });
  actionsBar.hidden = true;
  const exportButton = createEl('button', {
    type: 'button', className: 'boton boton-con-icono', 'aria-label': 'exportar estadísticas',
  }, createElement(Download), createEl('span', { textContent: 'exportar' }));
  exportButton.disabled = true;
  actionsBar.appendChild(exportButton);

  const panel = createEl('div', { className: 'analyticsPanel__contenido' });
  panel.appendChild(createEl('p', { className: 'cargando', textContent: 'cargando…' }));

  let stats: AnalyticsStats | null = null;
  let active: PanelId = 'resumen';
  let disposed = false;

  const render = (): void => {
    if (!stats || disposed) return;
    renderPanel(panel, active, stats);
  };
  const tabs = createTabs({
    tabs: [
      { id: 'resumen', label: 'resumen' },
      { id: 'contenido', label: 'contenido' },
      { id: 'actividad', label: 'actividad' },
    ],
    onSwitch: id => { active = id as PanelId; render(); },
  });
  root.append(tabs.el, panel);

  exportButton.addEventListener('click', () => {
    if (!stats) return;
    const blob = new Blob([JSON.stringify(stats, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = createEl('a', { href: url, download: 'wandorius-analytics.json' });
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  });

  void AnalyticsService.getStats().then(value => {
    if (disposed || signal?.aborted) return;
    stats = value;
    actionsBar.hidden = false;
    exportButton.disabled = false;
    render();
  }).catch(() => {
    if (!disposed && !signal?.aborted) panel.replaceChildren(createVacio('error al cargar estadísticas.'));
  });

  return {
    element: root,
    actions: actionsBar,
    destroy: () => { disposed = true; },
  };
}
