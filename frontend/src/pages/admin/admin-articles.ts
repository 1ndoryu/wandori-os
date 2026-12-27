/* wandori.os — Admin Articles
 * Listado editorial legacy; el editor vive en la app lazy `article-editor`.
 * [297A-14] El Admin no contiene ventanas ni el editor Tiptap. */

import { ArticleService } from '../../services';
import { clearArticleCache } from '../../components/layout/sidebar';
import { createEl } from '../../utils/dom';
import { publishArticleEditorSaved, subscribeArticleEditorSaved } from '../../features/runtime/events/article-editor-events';
import { showToast } from '../../components/ui/toast';
import type { Article } from '../../api/types';
import { createAdminList } from './admin-list';

function openEditorDeferred(article?: Article): void {
  void import('../../features/runtime/session/route-app-adapter')
    .then(({ openAppWindow }) => {
      const params = article ? { articleId: article.id } : undefined;
      return openAppWindow('article-editor', params);
    })
    .catch(() => {
      showToast('no se pudo abrir el editor');
    });
}

export { openEditorDeferred as openEditor };

function formatDate(iso: string): string {
  const date = new Date(iso);
  return `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()}`;
}

function articleInfo(article: Article): HTMLElement {
  const title = createEl('span', {
    textContent: article.title
      + (article.status === 'draft' ? ' (borrador)' : '')
      + (article.is_pinned ? ' · fijado' : ''),
  });
  const date = createEl('small', {
    className: 'ml-sm',
    textContent: ` — ${formatDate(article.created_at)}`,
  });
  return createEl('div', {}, title, date);
}

const articleList = createAdminList<Article>({
  key: 'articles',
  emptyText: 'no hay artículos',
  errorText: 'error al cargar',
  confirmDelete: (article) => `eliminar "${article.title}"?`,
  deleteToast: 'articulo eliminado',
  load: async () => (await ArticleService.listByStatus('all')).items,
  subscribe: subscribeArticleEditorSaved,
  onEvent: () => { clearArticleCache(); },
  renderInfo: articleInfo,
  onEdit: (article) => openEditorDeferred(article),
  onDelete: (article) => ArticleService.delete(article.id),
  afterDelete: (article) => {
    /* [028A-12] El borrado es soft delete: notifica al canal de dominio para
     * que article-notas-sync retire el nodo del escritorio (tombstone). */
    publishArticleEditorSaved({ articleId: article.id, operation: 'deleted' });
    clearArticleCache();
  },
  handledByEvent: true,
});

/** Liberar la suscripción de una lista antes de desmontar su app contenedora. */
export function disposeArticleList(container: HTMLElement): void {
  articleList.dispose(container);
}

/** Liberar todas las listas pertenecientes a una página Admin. */
export function disposeAdminArticleLists(page: HTMLElement): void {
  articleList.disposePage(page);
}

export function renderArticleList(container: HTMLElement): Promise<void> {
  return articleList.render(container);
}
