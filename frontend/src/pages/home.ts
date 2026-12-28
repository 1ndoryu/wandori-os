/* wandori.os — Home Page
 * Pagina de inicio. Las entradas son condicionales (configurable).
 * [Auditoría v4 §1.2] Migrado a createEl(). */

import { tryCatch } from '../utils/result';
import { ArticleService } from '../services';
import { navigate } from '../router';
import { trackArticleClick } from '../features/analytics/tracker';
import { resetMeta, setSiteJsonLd } from '../features/seo/meta';
import { siteConfig, showProfile } from '../store';
import { createEl } from '../utils/dom';
import type { Article } from '../api/types';
import { aplicarAtributosVisibilidad } from '../features/visibility/insignia';
import { enlazarMenuVisibilidad } from '../features/visibility/menu';
import { esAdminActual, modoVisibilidadStore, suscribirVisibilidad } from '../features/visibility/store';
import type { EstadoVisibilidad } from '../features/visibility/registro';

function formatDate(iso: string): string {
  const d = new Date(iso);
  const meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  return `${d.getDate()} ${meses[d.getMonth()]} ${d.getFullYear()}`;
}

function renderEntry(article: Article, modo = false): HTMLElement {
  const link = createEl('a', { href: `/article/${article.slug}`, textContent: article.title });
  link.addEventListener('click', (e) => {
    e.preventDefault();
    trackArticleClick(article.id);
    navigate(`/article/${article.slug}`);
  });

  const titulo = createEl('h2', { className: 'entrada-titulo' }, link);
  const fecha = createEl('time', { className: 'entrada-fecha', textContent: formatDate(article.published_at || article.created_at) });
  const entrada = createEl('article', { className: 'entrada' + (article.is_pinned ? ' entrada-fijada' : '') }, titulo, fecha);

  if (article.cover_image) {
    entrada.appendChild(createEl('img', { className: 'entrada-imagen', src: article.cover_image, alt: article.title, loading: 'lazy' }));
  }
  if (article.excerpt) {
    entrada.appendChild(createEl('p', { className: 'entrada-extracto', textContent: article.excerpt }));
  }

  if (modo) {
    const estado: EstadoVisibilidad = article.status === 'published' ? 'publico' : 'privado';
    entrada.classList.add('visibilidad-ancla');
    aplicarAtributosVisibilidad(entrada, 'article', article.id, estado);
    enlazarMenuVisibilidad(entrada, () => ({
      kind: 'article',
      key: article.id,
      title: article.title,
      estado,
      esPublico: estado === 'publico',
    }));
  }

  return entrada;
}

export const demoArticles: Article[] = [
  { id: 'demo-1', title: 'el silencio de las maquinas', slug: 'el-silencio-de-las-maquinas', content: {}, excerpt: 'hay algo en el ruido blanco de los servidores que me recuerda al mar.', cover_image: '/og-default.jpg', status: 'published', is_pinned: true, published_at: '2026-07-15T10:00:00Z', created_at: '2026-07-15T10:00:00Z', updated_at: '2026-07-15T10:00:00Z' },
  { id: 'demo-2', title: 'fragmentos de codigo y otras nostalgias', slug: 'fragmentos-de-codigo-y-otras-nostalgias', content: {}, excerpt: 'escribi mi primera linea de codigo a los catorce anos.', cover_image: '/og-default.jpg', status: 'published', is_pinned: false, published_at: '2026-06-22T14:30:00Z', created_at: '2026-06-22T14:30:00Z', updated_at: '2026-06-22T14:30:00Z' },
  { id: 'demo-3', title: 'sobre diseno y otros actos de fe', slug: 'sobre-diseno-y-otros-actos-de-fe', content: {}, excerpt: 'el buen diseno no se nota. eso dicen.', cover_image: null, status: 'published', is_pinned: false, published_at: '2026-05-10T08:00:00Z', created_at: '2026-05-10T08:00:00Z', updated_at: '2026-05-10T08:00:00Z' },
  { id: 'demo-4', title: 'notas sobre construir en publico', slug: 'notas-sobre-construir-en-publico', content: {}, excerpt: 'decidi construir este sitio en publico.', cover_image: '/og-default.jpg', status: 'published', is_pinned: false, published_at: '2026-04-01T12:00:00Z', created_at: '2026-04-01T12:00:00Z', updated_at: '2026-04-01T12:00:00Z' },
];

export async function renderHome(): Promise<HTMLElement> {
  resetMeta();
  setSiteJsonLd();
  showProfile.set(true);

  const page = createEl('div');

  if (!siteConfig.get().showEntriesOnHome) return page;

  let seq = 0;
  async function cargar(): Promise<void> {
    const actual = ++seq;
    page.replaceChildren(createEl('p', { className: 'cargando', textContent: 'cargando...' }));
    const modo = esAdminActual() && modoVisibilidadStore.get();
    let articles: Article[] = [];
    try {
      const data = modo ? await ArticleService.listByStatus('all', 1, 20) : await ArticleService.list(1, 20);
      articles = data.items;
    } catch { articles = []; }
    if (actual !== seq || !page.isConnected) return;
    page.innerHTML = '';
    const sorted = [...articles].sort((a, b) => {
      if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
      const dateA = a.published_at || a.created_at;
      const dateB = b.published_at || b.created_at;
      return new Date(dateB).getTime() - new Date(dateA).getTime();
    });
    for (const article of sorted) page.appendChild(renderEntry(article, modo));
  }
  await cargar();
  const dejarVisibilidad = suscribirVisibilidad(() => {
    if (!page.isConnected) {
      dejarVisibilidad();
      return;
    }
    void cargar();
  });
  return page;
}

export async function getArticles(): Promise<Article[]> {
  const result = await tryCatch(ArticleService.list(1, 50));
  return result.ok ? result.value.items : [];
}
