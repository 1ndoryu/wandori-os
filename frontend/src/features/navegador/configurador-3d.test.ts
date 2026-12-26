/* @vitest-environment jsdom */
import { describe, expect, it, vi } from 'vitest';
import { crearConfigurador3D } from './configurador-3d';
import type { AparienciaEscena, EscenaWandorius } from './escena3d/escena';
import { APARIENCIA_DEFECTO, PRESETS_APARIENCIA } from './escena3d/nucleo/materiales-3d.mjs';

function crearEscenaMock(): { escena: EscenaWandorius; setApariencia: ReturnType<typeof vi.fn> } {
  const actual: AparienciaEscena = { ...APARIENCIA_DEFECTO };
  const setApariencia = vi.fn((parcial?: AparienciaEscena) => {
    Object.assign(actual, parcial ?? {});
  });
  const escena: EscenaWandorius = {
    siguiente: vi.fn(),
    anterior: vi.fn(),
    irA: vi.fn(),
    actual: () => ({ slug: 'lab', nombre: 'LAB-01', subtitulo: '', crearVst: () => null }),
    reencuadrar: vi.fn(),
    getApariencia: () => ({ ...actual }),
    getEstadisticas: () => ({ fps: 60, llamadas: 21, triangulos: 4200 }),
    destruir: vi.fn(),
    setApariencia,
  };
  return { escena, setApariencia };
}

describe('crearConfigurador3D', () => {
  it('aplica presets en vivo, refleja telemetría y permite plegar el panel', () => {
    const cfg = crearConfigurador3D();
    const { escena, setApariencia } = crearEscenaMock();
    cfg.enlazarEscena(escena);

    const perf = cfg.panel.querySelector('.cfg3d__perf');
    expect(perf?.textContent).toBe('60 FPS · 21 draws · 4.2k tris');

    const botones = Array.from(cfg.panel.querySelectorAll<HTMLButtonElement>('.cfg3d__preset'));
    const btnGrafito = botones.find((b) => b.textContent === PRESETS_APARIENCIA.grafito.nombre);
    expect(btnGrafito).toBeDefined();
    btnGrafito?.click();

    expect(setApariencia).toHaveBeenCalledWith(expect.objectContaining({
      preset: 'grafito',
      colorChasis: PRESETS_APARIENCIA.grafito.colorChasis,
      estudio: 'contraste',
    }));

    expect(cfg.panel.hidden).toBe(false);
    cfg.botonToggle.click();
    expect(cfg.panel.hidden).toBe(true);
    expect(cfg.botonToggle.getAttribute('aria-expanded')).toBe('false');

    cfg.destroy();
  });
});
