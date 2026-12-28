/* wandori.os — Gallery Page
 * Muestra todas las imagenes de todos los articulos en un grid.
 * [Auditoría v4 §1.2] Migrado a createEl().
 * [VIS-2026-12-28] En modo visibilidad (admin) incluye medios privados atenuados. */

import { MediaService } from '../services';
import { createModal } from '../components/ui/dialogos/modal';
import { trackImageDownload } from '../features/analytics/tracker';
import { updateMeta, setPageJsonLd } from '../features/seo/meta';
import { showProfile } from '../store';
import { createEl } from '../utils/dom';
import { createVacio } from '../components/ui/empty-state';
import { siteName } from '../features/site';
import { tryCatch } from '../utils/result';
import { aplicarAtributosVisibilidad } from '../features/visibility/insignia';
import { enlazarMenuVisibilidad } from '../features/visibility/menu';
import { esAdminActual, modoVisibilidadStore, suscribirVisibilidad } from '../features/visibility/store';
import type { EstadoVisibilidad } from '../features/visibility/registro';

function abrirVisorImagen(src: string, alt: string, archivo: string): void {
  const fullImg = createEl('img', { src, alt, className: 'visor-imagen' });
  const btnDescargar = createEl('button', { className: 'boton', textContent: 'descargar' });
  btnDescargar.addEventListener('click', () => {
    trackImageDownload(src);
    const a = createEl('a', { href: src, download: archivo });
    a.click();
  });
  const container = createEl('div', {}, fullImg, btnDescargar);
  createModal({ titulo: 'imagen', contenido: container, ancho: '800px' });
}

type ItemGaleria = Awaited<ReturnType<typeof MediaService.list>>[number] | Awaited<ReturnType<typeof MediaService.listAdmin>>[number];

function crearTarjetaGaleria(item: ItemGaleria, modo: boolean): HTMLElement {
  const admin = item as { id?: string; admin_url?: string; visibility?: string };
  const src = modo ? (admin.admin_url || item.url) : item.url;
  const img = createEl('img', { src, alt: item.alt_text || '', loading: 'lazy' });
  img.addEventListener('click', () => abrirVisorImagen(src, item.alt_text || '', item.file_name || 'imagen'));
  const card = createEl('div', { className: 'galeria-item' }, img);
  if (modo && admin.id) {
    const estado: EstadoVisibilidad = admin.visibility === 'public' ? 'publico' : 'privado';
    card.classList.add('visibilidad-ancla');
    aplicarAtributosVisibilidad(card, 'media', admin.id, estado);
    enlazarMenuVisibilidad(card, () => ({
      kind: 'media',
      key: admin.id as string,
      title: item.alt_text || item.file_name,
      estado,
      esPublico: estado === 'publico',
    }));
  }
  return card;
}

export async function renderGallery(): Promise<HTMLElement> {
  showProfile.set(true);
  updateMeta({ title: 'galeria', description: `todas las imagenes de ${siteName()}` });
  setPageJsonLd('galeria', `todas las imagenes de ${siteName()}`);

  /* El h1 "galeria" duplicaba el título de la ventana ("Galería"). Eliminado. */
  /* [317A-2] pagina-contenido llena el area de contenido para centrar los estados vacios. */
  const page = createEl('div', { className: 'pagina-contenido' });
  let seq = 0;

  async function cargar(): Promise<void> {
    const actual = ++seq;
    page.replaceChildren(createEl('p', { className: 'cargando', textContent: 'cargando...' }));
    const modo = esAdminActual() && modoVisibilidadStore.get();
    const mediaResult = await tryCatch(modo ? MediaService.listAdmin() : MediaService.list());
    if (actual !== seq || !page.isConnected) return;
    if (!mediaResult.ok) {
      /* API no disponible: fuera de desarrollo no se fingen datos de ejemplo. */
      page.innerHTML = '';
      if (!import.meta.env.DEV) {
        page.appendChild(createVacio('no hay imagenes todavia'));
        return;
      }

      const grid = createEl('div', { className: 'galeria-grid' });
      const demoImages = [
        'https://images.unsplash.com/photo-1518837695005-2083093ee35b?w=400&q=80',
        'https://images.unsplash.com/photo-1555066931-4365d14bab8c?w=400&q=80',
        'https://images.unsplash.com/photo-1499750310107-5fef28a66643?w=400&q=80',
        'https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=400&q=80',
        'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?w=400&q=80',
        'https://images.unsplash.com/photo-1441974231531-c6227db76b6e?w=400&q=80',
      ];

      for (const src of demoImages) {
        const card = createEl('div', { className: 'galeria-item' },
          createEl('img', { src, loading: 'lazy' }),
        );
        grid.appendChild(card);
      }

      page.appendChild(grid);
      return;
    }

    const media = mediaResult.value;
    page.innerHTML = '';

    if (media.length === 0) {
      page.appendChild(createVacio('no hay imagenes todavia'));
      return;
    }

    const grid = createEl('div', { className: 'galeria-grid' });

    for (const item of media) grid.appendChild(crearTarjetaGaleria(item, modo));

    page.appendChild(grid);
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
