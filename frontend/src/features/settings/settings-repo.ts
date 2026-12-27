/* wandori.os — Settings Repository (perfil/redes)
 * Persistencia de la configuración de perfil y redes del OS.
 * [297A-29 F1] Se retiró la configuración de fuentes/tamaños (estáticos en
 * variables.css). Este módulo solo persiste lo que sigue siendo configurable:
 * dimensiones/borde de la foto de perfil, tamaño/separación de las redes,
 * enlaces sociales, layout de redes, imagen y entradas en inicio. */

import { safeRun } from '../../utils/safe-async';
import { profileStore, profileImage, siteConfig, socialLinksStore, redesLayoutStore } from '../../store';
import { SettingsService } from '../../services';
import { initAppearanceFromSettings } from '../runtime/sync/appearance-sync';

let saveTimer: ReturnType<typeof setTimeout> | null = null;

export function saveProfileSettings(): void {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    const p = profileStore.get();
    await safeRun(SettingsService.save({
        profile_width: String(p.profileWidth), profile_height: String(p.profileHeight),
        profile_border: String(p.profileBorder), redes_size: String(p.redesSize),
        redes_gap: String(p.redesGap),
      }), 'error al guardar configuración');
  }, 500);
}

export async function loadProfileSettings(): Promise<void> {
  let config = {
    profileWidth: 120, profileHeight: 120, profileBorder: true,
    redesSize: 13, redesGap: 8,
  };

  try {
    const settings = await SettingsService.getPublic();
    if (settings && Object.keys(settings).length > 0) {
      config = {
        profileWidth: settings.profile_width !== undefined ? Number(settings.profile_width) : config.profileWidth,
        profileHeight: settings.profile_height !== undefined ? Number(settings.profile_height) : config.profileHeight,
        profileBorder: settings.profile_border !== undefined ? settings.profile_border === 'true' : config.profileBorder,
        redesSize: settings.redes_size !== undefined ? Number(settings.redes_size) : config.redesSize,
        redesGap: settings.redes_gap !== undefined ? Number(settings.redes_gap) : config.redesGap,
      };
    }
    if (settings.profile_image) profileImage.set(settings.profile_image);
    siteConfig.update(s => ({
      ...s,
      showEntriesOnHome: settings.show_entries_on_home !== undefined
        ? settings.show_entries_on_home === 'true'
        : s.showEntriesOnHome,
      aboutContent: settings.about_content ?? s.aboutContent,
    }));
    if (settings.social_links) {
      try {
        const links = JSON.parse(settings.social_links) as Array<{ nombre: string; url: string }>;
        if (Array.isArray(links)) socialLinksStore.set(links);
      } catch (error) { console.warn('[ajustes] social_links con JSON inválido', error); }
    }
    if (settings.redes_layout === 'stacked' || settings.redes_layout === 'inline') {
      redesLayoutStore.set(settings.redes_layout as 'inline' | 'stacked');
    }
    /* [297A-29] Defaults globales de apariencia (los fija el admin). Si luego
     * hay sesión, syncAppearanceForUser los sobreescribe con los valores
     * efectivos de la cuenta. */
    initAppearanceFromSettings(settings);
  } catch (error) { console.warn('[ajustes] backend no disponible', error); }

  profileStore.set(config);
}
