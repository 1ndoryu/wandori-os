/* wandori.os — Profile Settings Panel
 * [297A-29 F3] Controles de perfil extraídos del panel legacy: imagen,
 * dimensiones de la foto, borde, entradas en inicio y redes sociales.
 * Se monta DENTRO de la ventana Perfil (no es un modal global) y se abre
 * con el comando admin-only 'profile:settings' del toolbar.
 * Reutiliza recetas compartidas: config-tab-content, campo-etiqueta,
 * checkbox-personalizado, enlaces-editor y slider del sistema.
 * Dimensiones con Ancho y Alto (sin slider Tamaño duplicado). */

import { safeRun, safeClick } from '../../utils/safe-async';
import { profileStore, profileImage, siteConfig } from '../../store';
import { MediaService, SettingsService } from '../../services';
import { showToast } from '../../components/ui/toast';
import { createSizeSlider } from '../../components/ui/slider';
import { renderSocialLinksSection } from './social-links';
import { saveProfileSettings } from './settings-repo';
import { createEl } from '../../utils/dom';
import { createCheckboxMac } from '../../components/ui/checkbox-mac';

let profileSettingsSeq = 0;

export function createProfileSettingsPanel(): HTMLElement {
  const panel = createEl('div', { className: 'vst-pila profile-settings-panel config-tab-content' });

  function updateSize(key: 'profileWidth' | 'profileHeight' | 'redesSize' | 'redesGap', value: number): void {
    profileStore.update(s => ({ ...s, [key]: value }));
    saveProfileSettings();
  }

  const cfg = profileStore.get();

  const imgPreview = createEl('img', { className: 'vst-imagen-preview config-imagen-preview', src: profileImage.get() });
  imgPreview.onerror = () => { imgPreview.classList.add('oculto'); };

  const imgInput = createEl('input', { type: 'file', 'aria-label': 'elegir imagen de perfil' });
  imgInput.accept = 'image/*';
  imgInput.classList.add('oculto');

  const btnImgId = 'profile-img-btn-' + (++profileSettingsSeq);
  const btnImg = createEl('button', { id: btnImgId, className: 'boton', textContent: 'cambiar imagen' });
  btnImg.addEventListener('click', () => imgInput.click());

  imgInput.addEventListener('change', safeClick(async () => {
    const file = imgInput.files?.[0];
    if (!file) return;
    const result = await safeRun(MediaService.upload(file), 'error al subir imagen');
    if (result.ok) {
      profileImage.set(result.value.url);
      imgPreview.src = result.value.url;
      imgPreview.classList.remove('oculto');
      SettingsService.save({ profile_image: result.value.url }).catch((error: unknown) => { console.warn('[perfil] no se pudo guardar la imagen', error); });
      showToast('imagen actualizada');
    }
  }));

  const entradasLabel = createCheckboxMac('mostrar entradas en inicio', siteConfig.get().showEntriesOnHome, (checked) => {
    siteConfig.update(s => ({ ...s, showEntriesOnHome: checked }));
    SettingsService.save({ show_entries_on_home: String(checked) }).catch((error: unknown) => { console.warn('[perfil] no se pudo guardar el ajuste', error); });
  }).label;

  const imgWidthSlider = createSizeSlider('Ancho', 40, 600, cfg.profileWidth, (v) => updateSize('profileWidth', v));
  const imgHeightSlider = createSizeSlider('Alto', 40, 600, cfg.profileHeight, (v) => updateSize('profileHeight', v));

  const borderLabel = createCheckboxMac('borde', cfg.profileBorder, (checked) => {
    profileStore.update(s => ({ ...s, profileBorder: checked }));
    saveProfileSettings();
  }).label;

  const imgLabel = createEl('label', { className: 'campo-etiqueta', htmlFor: btnImgId, textContent: 'Imagen' });
  const separador = createEl('div', { className: 'vst-separador config-tab-separador' });
  const socialElements = renderSocialLinksSection(cfg, updateSize as (k: string, v: number) => void);

  panel.append(imgLabel, imgPreview, btnImg, imgInput, imgWidthSlider, imgHeightSlider, borderLabel, entradasLabel, separador, ...socialElements);
  return panel;
}
