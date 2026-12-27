/* wandori.os — Estadísticas como programa del OS
 * Tres vistas reales con los datos de AnalyticsService.getStats():
 * resumen (métricas), contenido (top artículos) y actividad (últimos eventos).
 * Sin pestañas ni textos para dimensiones que el backend no entrega.
 * El scope VST lo aplica el shell (AppDefinition.estilo = 'vst'). */

import { Download } from 'lucide';
import { crearIcono as createElement } from '../../components/ui/icons/crear-icono';
import { AnalyticsService } from '../../services';
import type { AnalyticsStats } from '../../api/types';
import { createTabs, conectarTabPanel } from '../../components/ui/tabs';
import { crearPanelVst } from '../../components/ui/panel-vst';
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
  const grid = createEl('div', { className: 'vst-metricas' });
  const metrics = [
    [stats.total_page_views, 'páginas vistas'],
    [stats.total_clicks, 'clics'],
    [stats.total_downloads, 'descargas'],
    [stats.total_purchases, 'compras'],
  ] as const;
  for (const [value, label] of metrics) {
    grid.appendChild(createEl('div', { className: 'vst-metrica' },
      createEl('div', { className: 'vst-metrica__valor', textContent: String(value) }),
      createEl('div', { className: 'vst-metrica__etiqueta', textContent: label }),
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
    panel.appendChild(createEl('h3', { className: 'vst-titulo', textContent: 'artículos más vistos' }));
    if (stats.top_articles.length === 0) {
      panel.appendChild(createVacio('no hay artículos con visitas.'));
      return;
    }
    for (const article of stats.top_articles) {
      panel.appendChild(createEl('div', { className: 'vst-fila' },
        createEl('span', { textContent: article.title }),
        createEl('span', { className: 'vst-fila__meta', textContent: `${article.views} vistas` }),
      ));
    }
    return;
  }
  panel.appendChild(createEl('h3', { className: 'vst-titulo', textContent: 'actividad reciente' }));
  if (stats.recent_events.length === 0) {
    panel.appendChild(createVacio('no hay actividad reciente.'));
    return;
  }
  for (const event of stats.recent_events) {
    const etiqueta = ETIQUETAS_EVENTO[event.event_type] ?? event.event_type;
    const detalle = event.target_type ? `${etiqueta} · ${event.target_type}` : etiqueta;
    panel.appendChild(createEl('div', { className: 'vst-fila' },
      createEl('span', { textContent: detalle }),
      createEl('time', {
        className: 'vst-fila__meta',
        textContent: new Date(event.created_at).toLocaleString('es'),
      }),
    ));
  }
}

export function createAnalyticsPanel(signal?: AbortSignal): { element: HTMLElement; actions: HTMLElement; destroy: () => void } {
  const panelVst = crearPanelVst({ ancho: 'ancho', className: 'analyticsPanel' });
  const root = panelVst.root;
  /* La exportación vive en la franja de acciones de la ventana (como Admin). */
  const actionsBar = createEl('div', { className: 'desktop-window__actions' });
  actionsBar.hidden = true;
  const exportButton = createEl('button', {
    type: 'button', className: 'boton boton-con-icono', 'aria-label': 'exportar estadísticas',
  }, createElement(Download), createEl('span', { textContent: 'exportar' }));
  exportButton.disabled = true;
  actionsBar.appendChild(exportButton);

  const panel = panelVst.contenido;
  panel.classList.add('analyticsPanel__contenido');
  conectarTabPanel(panel, 'analytics', 'resumen');
  panel.appendChild(panelVst.cargando());

  let stats: AnalyticsStats | null = null;
  let active: PanelId = 'resumen';
  let disposed = false;

  const render = (): void => {
    if (!stats || disposed) return;
    conectarTabPanel(panel, 'analytics', active);
    renderPanel(panel, active, stats);
  };
  const tabs = createTabs({
    tabs: [
      { id: 'resumen', label: 'resumen' },
      { id: 'contenido', label: 'contenido' },
      { id: 'actividad', label: 'actividad' },
    ],
    panelId: 'analytics',
    label: 'Vistas de estadísticas',
    onSwitch: id => { active = id as PanelId; render(); },
  });
  root.prepend(tabs.el);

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

  void AnalyticsService.getStats(signal).then(value => {
    if (disposed || signal?.aborted) return;
    stats = value;
    actionsBar.hidden = false;
    exportButton.disabled = false;
    render();
  }).catch(() => {
    if (!disposed && !signal?.aborted) panel.replaceChildren(panelVst.error('error al cargar estadísticas.'));
  });

  return {
    element: root,
    actions: actionsBar,
    destroy: () => { disposed = true; },
  };
}
