/* wandori.os — Sidebar Tests
 * Árbol de categorías (Music / Programming / Art / Blog), sin datos de
 * ejemplo: el contenido real llega de sidebar-content (servicios públicos)
 * y hasta que haya contenido las listas quedan vacías. Sin reproductor
 * en el aside; el pie lleva los selectores de tema e idioma, por diseño. */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSidebar } from './sidebar';
import { ArticleService } from '../../services';
import { publishArticleEditorSaved } from '../../features/runtime/events/article-editor-events';
import { getLocale, setLocale } from '../../features/i18n/locale-store';
import { themeStore } from '../../features/runtime/sync/theme-store';
import '../../features/runtime/apps/diferidas/app-registration-vst';

function montar(): HTMLElement {
  const el = createSidebar();
  document.body.appendChild(el);
  return el;
}

/** Ítems interactivos (a/button) cuyo texto exacto es el dado. */
function itemsConTexto(raiz: HTMLElement, texto: string): HTMLElement[] {
  return [...raiz.querySelectorAll('a, button')].filter(
    (el) => el.textContent?.trim() === texto,
  ) as HTMLElement[];
}

beforeEach(() => {
  document.body.innerHTML = '';
  localStorage.clear();
  setLocale('es');
});

describe('sidebar', () => {
  it('renderiza la banda con la marca, la bio, las 4 categorías y los enlaces secundarios', () => {
    const raiz = montar();
    expect(raiz.querySelector('.sidebar-cabecera .sidebar-marca')).not.toBeNull();
    expect(itemsConTexto(raiz, 'wandori.us')).toHaveLength(1);
    expect(raiz.querySelector('.sidebar-scroll .sidebar-bio')?.textContent).toContain('Música, programación y arte');
    expect(itemsConTexto(raiz, '[–] Música')).toHaveLength(1);
    expect(itemsConTexto(raiz, '[–] Programación')).toHaveLength(1);
    expect(itemsConTexto(raiz, '[–] Arte')).toHaveLength(1);
    expect(itemsConTexto(raiz, '[–] Blog')).toHaveLength(1);
    expect(itemsConTexto(raiz, 'Mercado')).toHaveLength(1);
    expect(itemsConTexto(raiz, 'Acerca de')).toHaveLength(1);
    expect(itemsConTexto(raiz, 'Trabajos y encargos')).toHaveLength(1);
    expect(raiz.querySelector('a[href="mailto:work@wandori.os"]')).not.toBeNull();
    expect(raiz.querySelector('.sidebar-entradas')).toBeNull();
  });

  it('sin contenido de ejemplo: ningún título de muestra y listas vacías sin ver más', () => {
    const raiz = montar();
    for (const titulo of ['Orbe', 'Bosque al amanecer', 'Serie costa']) {
      expect(itemsConTexto(raiz, titulo)).toHaveLength(0);
    }
    expect(raiz.querySelectorAll('button.sidebar-ver-mas')).toHaveLength(0);
  });

  it('música: «all music» sigue inerte, sin reproductor en el aside', () => {
    const raiz = montar();
    expect(itemsConTexto(raiz, 'Toda la música')).toHaveLength(1);
    expect(itemsConTexto(raiz, 'Todos los VST')).toHaveLength(1);
    expect(raiz.querySelector('audio')).toBeNull();
    expect(raiz.querySelector('.sidebar-reproductor')).toBeNull();
    /* El idioma sí vive en el pie (icono junto al tema); el reproductor, no. */
    expect(raiz.querySelector('.sidebar-idioma')).not.toBeNull();
  });

  it('música: sin subcarpeta VST, Réplica suelta en la categoría y «Todos los VST» es botón', () => {
    const raiz = montar();
    expect(itemsConTexto(raiz, '[–] VST')).toHaveLength(0);
    expect(itemsConTexto(raiz, '[+] VST')).toHaveLength(0);
    expect(raiz.querySelector('.sidebar-carpeta')).toBeNull();
    expect(itemsConTexto(raiz, 'Réplica')).toHaveLength(1);
    expect(itemsConTexto(raiz, 'Todos los VST')[0]?.tagName).toBe('BUTTON');
  });

  it('task no es un VST: vive en Programación y no entre los de Música', () => {
    const raiz = montar();
    const grupos = [...raiz.querySelectorAll<HTMLElement>('.sidebar-grupo')];
    expect(grupos).toHaveLength(4);
    expect(itemsConTexto(grupos[0] as HTMLElement, 'Task')).toHaveLength(0);
    expect(itemsConTexto(grupos[1] as HTMLElement, 'Task')).toHaveLength(1);
    expect(itemsConTexto(grupos[0] as HTMLElement, 'Gramo')).toHaveLength(1);
  });

  it('al cambiar el locale en el store, el aside se re-renderiza en el nuevo idioma', () => {
    const raiz = montar();
    setLocale('en');

    expect(getLocale()).toBe('en');
    expect(localStorage.getItem('wandorius:idioma')).toBe('en');
    expect(itemsConTexto(raiz, '[–] Music')).toHaveLength(1);
    expect(itemsConTexto(raiz, '[–] Programming')).toHaveLength(1);
    expect(itemsConTexto(raiz, '[–] Art')).toHaveLength(1);
    expect(itemsConTexto(raiz, '[–] Blog')).toHaveLength(1);
    expect(itemsConTexto(raiz, 'Market')).toHaveLength(1);
    expect(itemsConTexto(raiz, 'About')).toHaveLength(1);
    expect(itemsConTexto(raiz, 'Work inquiries')).toHaveLength(1);

    setLocale('es');
    expect(getLocale()).toBe('es');
    expect(localStorage.getItem('wandorius:idioma')).toBe('es');
    expect(itemsConTexto(raiz, '[–] Blog')).toHaveLength(1);
  });

  it('bajo la bio: herramientas contraer/expandir/buscar y pie con selector de tema a la altura de la taskbar', () => {
    const raiz = montar();
    const herramientas = raiz.querySelector('.sidebar-herramientas');
    expect(herramientas).not.toBeNull();
    expect(raiz.querySelector('.sidebar-bio')?.parentElement).toBe(raiz.querySelector('.sidebar-scroll'));
    expect(herramientas?.parentElement).toBe(raiz.querySelector('.sidebar-scroll'));
    expect(raiz.querySelector('button[aria-label="Contraer categorías"]')).not.toBeNull();
    expect(raiz.querySelector('button[aria-label="Expandir categorías"]')).not.toBeNull();
    expect(raiz.querySelector('button[aria-label="Buscar"]')).not.toBeNull();
    expect(raiz.querySelector('.sidebar-pie')).not.toBeNull();
    expect(raiz.querySelector('.sidebar-pie')).not.toBeNull();
    const selectorTema = raiz.querySelector('.sidebar-tema') as HTMLButtonElement | null;
    expect(selectorTema).not.toBeNull();
    /* Los menus viven en el portal del OS (fuera del aside): se buscan en el documento. */
    const menuTema = document.querySelector('.sidebar-tema-menu') as HTMLElement | null;
    expect(menuTema?.hidden).toBe(true);
    selectorTema?.click();
    expect(menuTema?.hidden).toBe(false);
    const opciones = menuTema?.querySelectorAll('.sidebar-tema-opcion');
    expect(opciones).toHaveLength(4);
    const opcionOscuro = [...(opciones ?? [])].find((o) => o.textContent === 'Oscuro') as HTMLButtonElement | undefined;
    opcionOscuro?.click();
    expect(themeStore.get()).toBe('oscuro');
    expect(menuTema?.hidden).toBe(true);
    expect(selectorTema?.textContent).toBe('Oscuro');
    /* Selector de idioma: solo icono, junto al de tema. */
    const selectorIdioma = raiz.querySelector('.sidebar-idioma') as HTMLButtonElement | null;
    expect(selectorIdioma).not.toBeNull();
    expect(selectorIdioma?.querySelector('svg')).not.toBeNull();
    expect(selectorIdioma?.textContent?.trim()).toBe('');
    const menuIdioma = document.querySelector('.sidebar-idioma-menu') as HTMLElement | null;
    expect(menuIdioma?.hidden).toBe(true);
    selectorIdioma?.click();
    expect(menuIdioma?.hidden).toBe(false);
    const opcionesIdioma = menuIdioma?.querySelectorAll('.sidebar-idioma-opcion');
    expect(opcionesIdioma).toHaveLength(2);
    const opcionIngles = [...(opcionesIdioma ?? [])].find((o) => o.textContent === 'English') as HTMLButtonElement | undefined;
    opcionIngles?.click();
    expect(getLocale()).toBe('en');
    expect(menuIdioma?.hidden).toBe(true);
  });


  it('muestra en Blog los artículos publicados y se actualiza al guardar o publicar', async () => {
    const listSpy = vi.spyOn(ArticleService, 'list')
      .mockResolvedValueOnce({ items: [], total: 0, page: 1, per_page: 50 } as never)
      .mockResolvedValue({
        items: [{
          id: 'a1', title: 'Artículo publicado', slug: 'articulo-publicado',
          excerpt: '', content: {}, status: 'published', is_pinned: false,
          published_at: '2026-12-27T00:00:00Z', created_at: '2026-12-27T00:00:00Z',
          updated_at: '2026-12-27T00:00:00Z', trashed: false,
        }],
        total: 1, page: 1, per_page: 50,
      } as never);
    const raiz = montar();
    await vi.waitFor(() => expect(listSpy).toHaveBeenCalledTimes(1));
    expect(itemsConTexto(raiz, 'Artículo publicado')).toHaveLength(0);

    publishArticleEditorSaved({ articleId: 'a1', operation: 'updated' });
    await vi.waitFor(() => expect(itemsConTexto(raiz, 'Artículo publicado')).toHaveLength(1));
    expect(raiz.querySelector('a[href="/article/articulo-publicado"]')?.textContent).toBe('Artículo publicado');
    listSpy.mockRestore();
  });

  it('contraer cierra las 4 categorías y expandir las vuelve a abrir', () => {
    const raiz = montar();
    (raiz.querySelector('button[aria-label="Contraer categorías"]') as HTMLButtonElement).click();
    expect(itemsConTexto(raiz, '[+] Música')).toHaveLength(1);
    expect(itemsConTexto(raiz, '[+] Programación')).toHaveLength(1);
    expect(itemsConTexto(raiz, '[+] Arte')).toHaveLength(1);
    expect(itemsConTexto(raiz, '[+] Blog')).toHaveLength(1);

    (raiz.querySelector('button[aria-label="Expandir categorías"]') as HTMLButtonElement).click();
    expect(itemsConTexto(raiz, '[–] Música')).toHaveLength(1);
    expect(itemsConTexto(raiz, '[–] Blog')).toHaveLength(1);
  });

  it('buscar muestra el campo y, mientras busca, fuerza las categorías abiertas', () => {
    const raiz = montar();
    (raiz.querySelector('button[aria-label="Contraer categorías"]') as HTMLButtonElement).click();
    expect(itemsConTexto(raiz, '[+] Música')).toHaveLength(1);

    (raiz.querySelector('button[aria-label="Buscar"]') as HTMLButtonElement).click();
    const buscador = raiz.querySelector('.sidebar-buscador') as HTMLElement;
    expect(buscador.hidden).toBe(false);
    const campo = raiz.querySelector('.sidebar-buscador-campo') as HTMLInputElement;
    campo.value = 'x';
    campo.dispatchEvent(new Event('input', { bubbles: true }));

    expect(itemsConTexto(raiz, '[–] Música')).toHaveLength(1);
    expect(campo.placeholder).toContain('Buscar');
  });
});
