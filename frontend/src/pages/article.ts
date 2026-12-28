/* sentinel-disable-file html-sin-origen-declarado
 * [249A-2] tiptapToHtml es productor declarado: convierte TipTap JSON a HTML
 * y su UNICO consumo pasa por appendSanitizedHtml (linea 82, sanitizador).
 * La allowlist htmlProductoresPermitidos no llega por el path del gate
 * (analyzeDocument no propaga config), asi que el waiver file-level es la
 * via sancionada por la propia regla. No interpolar input sin sanitizar
 * aqui: cualquier cambio de consumo debe mantener el sanitizador.
 */
/* wandori.os O�� Article Page
 * Renderiza un articulo individual a partir de su slug.
 * [Auditoría v4 §1.2] Migrado a createEl(). */

import { safeRun, safeClick } from '../utils/safe-async';
import { ArticleService, ProductService } from '../services';
import { trackImageDownload } from '../features/analytics/tracker';
import { updateArticleMeta, setArticleJsonLd, resetMeta, updateMeta } from '../features/seo/meta';
import { showProfile } from '../store';
import { appendSanitizedHtml } from '../utils/sanitize-html';
import { createEl } from '../utils/dom';
import { tiptapToHtml } from '../utils/tiptap-html';
import type { Article, Product } from '../api/types';
import { aplicarAtributosVisibilidad } from '../features/visibility/insignia';
import { enlazarMenuVisibilidad } from '../features/visibility/menu';
import { esAdminActual, modoVisibilidadStore } from '../features/visibility/store';

function formatDate(iso: string): string {
  const d = new Date(iso);
  const meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  return `${d.getDate()} ${meses[d.getMonth()]} ${d.getFullYear()}`;
}

/** VIS-2026-12-28: en modo visibilidad (admin) un borrador tambien se abre. */
async function cargarArticulo(slug: string): Promise<{ article: Article; privado: boolean }> {
  try {
    return { article: await ArticleService.getBySlug(slug), privado: false };
  } catch (error) {
    if (!(esAdminActual() && modoVisibilidadStore.get())) throw error;
    const pagina = await ArticleService.listByStatus('all', 1, 100);
    const borrador = pagina.items.find((a) => a.slug === slug);
    if (!borrador) throw error;
    return { article: borrador, privado: borrador.status !== 'published' };
  }
}

export async function renderArticle(params: Record<string, string>): Promise<HTMLElement> {
  resetMeta();
  showProfile.set(false);

  const { slug } = params;
  const page = createEl('div', { className: 'articulo' });
  page.appendChild(createEl('p', { className: 'cargando', textContent: 'cargando...' }));

  try {
    const { article, privado } = await cargarArticulo(slug);
    page.innerHTML = '';

    if (privado) {
      updateMeta({ title: article.title, robots: 'noindex, follow' });
    } else {
      updateArticleMeta({ title: article.title, excerpt: article.excerpt, cover_image: article.cover_image || undefined, slug: article.slug });
      setArticleJsonLd({ title: article.title, excerpt: article.excerpt, cover_image: article.cover_image || undefined, slug: article.slug, published_at: article.published_at, created_at: article.created_at });
    }

    const titulo = createEl('h1', { className: 'articulo-titulo', textContent: article.title });
    const fecha = createEl('time', { className: 'articulo-fecha', textContent: formatDate(article.published_at || article.created_at) });
    const contenido = createEl('div', { className: 'articulo-contenido' });
    appendSanitizedHtml(contenido, tiptapToHtml(article.content));
    contenido.querySelectorAll('img').forEach((img) => { img.addEventListener('contextmenu', () => trackImageDownload(img.src)); });

    page.append(titulo, fecha, contenido);

    if (esAdminActual() && modoVisibilidadStore.get()) {
      const estado = privado ? 'privado' : 'publico';
      page.classList.add('visibilidad-ancla');
      aplicarAtributosVisibilidad(page, 'article', article.id, estado);
      enlazarMenuVisibilidad(page, () => ({
        kind: 'article',
        key: article.id,
        title: article.title,
        estado,
        esPublico: !privado,
      }));
    }

    try {
      const product = await ProductService.getByArticleId(article.id);
      if (product && product.is_active) {
        const btnCompra = createEl('button', { className: 'articulo-boton-compra boton', textContent: `comprar O�� $${(product.price_cents / 100).toFixed(2)} ${product.currency}` });
        btnCompra.addEventListener('click', () => openCheckoutModal(product));
        page.appendChild(btnCompra);
      }
    } catch (error) { console.warn('[artículo] sin productos asociados', error); }
  } catch {
    /* Sin articulo demo: un slug inexistente es un 404 de verdad (noindex). */
    page.innerHTML = '';
    updateMeta({ title: 'pagina no encontrada', robots: 'noindex, follow' });
    const titulo = createEl('h1', { className: 'articulo-titulo', textContent: 'pagina no encontrada' });
    const contenido = createEl('div', { className: 'articulo-contenido' },
      createEl('p', { textContent: 'este articulo no existe o ya no esta disponible.' }));
    page.append(titulo, contenido);
  }

  return page;
}

async function openCheckoutModal(product: Product): Promise<void> {
  const { createModal } = await import('../components/ui/dialogos/modal');
  const { createInput } = await import('../components/ui/input');
  const { showToast } = await import('../components/ui/toast');

  const container = createEl('div', { className: 'flex-columna gap-lg' });

  const desc = createEl('p', { textContent: product.description || product.name });
  let email = '';
  const emailInput = createInput({ label: 'email para recibir el archivo', type: 'email', placeholder: 'Tu@email.com', onInput: (v) => { email = v; } });
  /* [028A-4] Sin boton-grande: el modal es superficie OS, receta .boton
   * compacta (el chrome gobierna el tamaño, manual-001 §Botones según
   * superficie). */
  const btnPagar = createEl('button', { className: 'boton', textContent: 'proceder al pago' });
  btnPagar.addEventListener('click', safeClick(async () => {
    if (!email) { showToast('ingresa tu email'); return; }
    const result = await safeRun(ProductService.createCheckout(product.id, email), 'error al iniciar el pago');
    if (result.ok) {
      window.location.href = result.value.checkout_url;
    }
  }));

  container.append(desc, emailInput, btnPagar);
  createModal({ titulo: product.name, contenido: container, ancho: '440px' });
}
