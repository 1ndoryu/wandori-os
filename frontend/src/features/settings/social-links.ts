/* wandori.os — Social Links Editor
 * Editor de enlaces sociales con guardado debounced.
 * [Auditoría v4 §1.2] Migrado a createEl() — demo de abstracción DOM. */

import { socialLinksStore, redesLayoutStore, type RedesLayout } from '../../store';
import { SettingsService } from '../../services';
import { createSizeSlider } from '../../components/ui/slider';
import { X } from 'lucide';
import { createEl, createContainer } from '../../utils/dom';
import { crearIcono } from '../../components/ui/icons/crear-icono';
import { createCheckboxMac } from '../../components/ui/checkbox-mac';

let socialSaveTimer: ReturnType<typeof setTimeout> | null = null;
let socialLinksSeq = 0;

function saveSocialLinks(): void {
  const links = socialLinksStore.get();
  SettingsService.save({
      social_links: JSON.stringify(links),
      redes_layout: redesLayoutStore.get(),
  }).catch((error: unknown) => { console.warn('[redes] no se pudieron guardar los enlaces', error); });
}

function debouncedSaveSocial(): void {
  if (socialSaveTimer) clearTimeout(socialSaveTimer);
  socialSaveTimer = setTimeout(saveSocialLinks, 500);
}

type SizeUpdateFn = (key: string, value: number) => void;

/* Renderiza la sección de enlaces sociales completa */
function updateSocialLinkField(index: number, field: 'nombre' | 'url', value: string): void {
  socialLinksStore.update(arr => {
    const copy = [...arr];
    copy[index] = { ...copy[index], [field]: value };
    return copy;
  });
  debouncedSaveSocial();
}

export function renderSocialLinksSection(
  cfg: { redesSize: number; redesGap: number },
  updateSize: SizeUpdateFn,
): HTMLElement[] {
  const enlacesLabelId = 'enlaces-label-' + (++socialLinksSeq);
  const enlacesLabel = createEl('span', { className: 'campo-etiqueta', id: enlacesLabelId, textContent: 'Enlaces' });

  const redesSizeSlider = createSizeSlider('Tamaño enlaces', 8, 24, cfg.redesSize, (v) => updateSize('redesSize', v));
  const redesGapSlider = createSizeSlider('Separación enlaces', 0, 20, cfg.redesGap, (v) => updateSize('redesGap', v));

  const enlacesContainer = createEl('div', {
    className: 'vst-enlaces enlaces-editor',
    role: 'group',
    'aria-labelledby': enlacesLabelId,
  });

  /* Toggle layout inline/stacked */
  const layoutLabel = createCheckboxMac('uno por linea', redesLayoutStore.get() === 'stacked', (checked) => {
    const layout: RedesLayout = checked ? 'stacked' : 'inline';
    redesLayoutStore.set(layout);
    saveSocialLinks();
  }).label;

  function renderEnlaces(): void {
    enlacesContainer.innerHTML = '';
    const links = socialLinksStore.get();

    for (let i = 0; i < links.length; i++) {
      const nombreInput = createEl('input', {
        className: 'campo-entrada enlace-nombre',
        placeholder: 'Nombre',
        'aria-label': 'Nombre del enlace',
      });
      nombreInput.value = links[i].nombre;
      nombreInput.addEventListener('input', () => {
        updateSocialLinkField(i, 'nombre', nombreInput.value);
      });

      const urlInput = createEl('input', {
        className: 'campo-entrada enlace-url',
        placeholder: 'Ejemplo: https://...',
        'aria-label': 'URL del enlace',
      });
      urlInput.value = links[i].url;
      urlInput.addEventListener('input', () => {
        updateSocialLinkField(i, 'url', urlInput.value);
      });

      const btnQuitar = createEl('button', {
        className: 'boton enlace-quitar',
        title: 'quitar enlace',
        ariaLabel: 'Quitar enlace',
      }, crearIcono(X, 16));
      btnQuitar.addEventListener('click', () => {
        socialLinksStore.update(arr => arr.filter((_, idx) => idx !== i));
        renderEnlaces();
        saveSocialLinks();
      });

      const row = createContainer('enlace-row', nombreInput, urlInput, btnQuitar);
      enlacesContainer.appendChild(row);
    }

    const btnAgregar = createEl('button', { className: 'boton mt-sm', textContent: '+ agregar enlace' });
    btnAgregar.addEventListener('click', () => {
      socialLinksStore.update(arr => [...arr, { nombre: '', url: '' }]);
      renderEnlaces();
    });
    enlacesContainer.appendChild(btnAgregar);
  }

  renderEnlaces();

  return [enlacesLabel, redesSizeSlider, redesGapSlider, layoutLabel, enlacesContainer];
}
