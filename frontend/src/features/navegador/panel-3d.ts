/* Panel TEMPORAL de ajuste en vivo del 3D del Navegador.
 * Sirve para encontrar la mejor configuración (reflejo, rugosidad/textura,
 * exposición y cámara) sobre el motor actual. Se retira borrando este archivo,
 * panel-3d.css y su montaje en pagina-vst.ts; no toca la escena. */
import { createEl } from '../../utils/dom';
import './panel-3d.css';

export interface Config3d {
  reflejo: number;
  reflejoPlaca: number;
  rugosidad: number;
  contrasteNegros: string;
  contrasteLetras: string;
  blancoVst: string;
  exposicion: number;
  contrasteEscena: number;
  luzAmbiente: number;
  distanciaCamara: number;
  flotar: number;
}

export interface Panel3d {
  destroy(): void;
  obtener(): Config3d;
}

/* Espejo de APARIENCIA_DEFECTO (materiales-3d.mjs) en los valores ajustables. */
export const CONFIG_3D_DEFECTO: Config3d = {
  reflejo: 1.05,
  reflejoPlaca: 0.42,
  rugosidad: 0.19,
  contrasteNegros: '#1a1a1d',
  contrasteLetras: '#1a1a1d',
  blancoVst: '#ffffff',
  exposicion: 1,
  contrasteEscena: 1,
  luzAmbiente: 0.78,
  distanciaCamara: 1.05,
  flotar: 1,
};

const PRESETS: Record<string, Partial<Config3d>> = {
  Brillante: { reflejo: 1.9, reflejoPlaca: 1.1, rugosidad: 0.08, exposicion: 1.12 },
  Mate: { reflejo: 0.35, reflejoPlaca: 0.15, rugosidad: 0.55, exposicion: 0.95 },
};

type ClaveNum = 'reflejo' | 'reflejoPlaca' | 'rugosidad' | 'exposicion' | 'contrasteEscena' | 'luzAmbiente' | 'distanciaCamara' | 'flotar';
type Aplicar = (parcial: Record<string, unknown>) => void;

function aMotor(cfg: Config3d): Record<string, unknown> {
  return { ...cfg, contrasteNegros: Number.parseInt(cfg.contrasteNegros.slice(1), 16) };
}

interface Contexto {
  readonly cfg: Config3d;
  readonly sincrolizar: Array<() => void>;
  readonly emitir: () => void;
}

function crearSeccion(titulo: string): HTMLParagraphElement {
  return createEl('p', { className: 'panel-3d__seccion', textContent: titulo });
}

function crearDeslizador(
  ctx: Contexto,
  etiqueta: string,
  clave: ClaveNum,
  min: number,
  max: number,
  paso: number,
): HTMLElement {
  const valor = createEl('span', { className: 'panel-3d__valor' });
  const input = document.createElement('input');
  input.type = 'range';
  input.className = 'panel-3d__rango';
  input.min = String(min);
  input.max = String(max);
  input.step = String(paso);
  input.setAttribute('aria-label', etiqueta);
  const pintar = (): void => {
    input.value = String(ctx.cfg[clave]);
    valor.textContent = ctx.cfg[clave].toFixed(2);
  };
  input.addEventListener('input', () => {
    ctx.cfg[clave] = Number.parseFloat(input.value);
    valor.textContent = ctx.cfg[clave].toFixed(2);
    ctx.emitir();
  });
  ctx.sincrolizar.push(pintar);
  pintar();
  return createEl(
    'label',
    { className: 'panel-3d__fila' },
    createEl('span', { className: 'panel-3d__etiqueta', textContent: etiqueta }, valor),
    input,
  );
}

function crearColor(ctx: Contexto, clave: 'contrasteNegros' | 'contrasteLetras' | 'blancoVst', etiqueta: string): HTMLElement {
  const input = document.createElement('input');
  input.type = 'color';
  input.className = 'panel-3d__color';
  input.setAttribute('aria-label', etiqueta);
  const pintar = (): void => { input.value = ctx.cfg[clave]; };
  input.addEventListener('input', () => {
    ctx.cfg[clave] = input.value;
    ctx.emitir();
  });
  ctx.sincrolizar.push(pintar);
  pintar();
  return createEl(
    'label',
    { className: 'panel-3d__fila panel-3d__fila--color' },
    createEl('span', { className: 'panel-3d__etiqueta', textContent: etiqueta }),
    input,
  );
}

function crearBoton(texto: string, alPulsar: () => void): HTMLButtonElement {
  const boton = createEl('button', { type: 'button', className: 'panel-3d__boton', textContent: texto });
  boton.addEventListener('click', alPulsar);
  return boton;
}

function crearCuerpo(
  ctx: Contexto,
  alPreset: (parcial: Partial<Config3d>) => void,
  botonCopiar: HTMLButtonElement,
): HTMLElement {
  const filaBotones = createEl(
    'div',
    { className: 'panel-3d__botones' },
    crearBoton('Restablecer', () => alPreset({})),
    botonCopiar,
  );
  const filaPresets = createEl(
    'div',
    { className: 'panel-3d__botones' },
    ...Object.entries(PRESETS).map(([nombre, preset]) => crearBoton(nombre, () => alPreset(preset))),
  );
  return createEl(
    'div',
    { className: 'panel-3d__cuerpo' },
    crearSeccion('Reflejo'),
    crearDeslizador(ctx, 'Entorno', 'reflejo', 0, 2.5, 0.01),
    crearDeslizador(ctx, 'Placa', 'reflejoPlaca', 0, 1.5, 0.01),
    crearSeccion('Textura'),
    crearDeslizador(ctx, 'Rugosidad', 'rugosidad', 0.05, 0.8, 0.01),
    crearColor(ctx, 'contrasteNegros', 'Negros'),
    crearColor(ctx, 'contrasteLetras', 'Letras perillas'),
    crearColor(ctx, 'blancoVst', 'Blanco VST'),
    crearSeccion('Imagen'),
    crearDeslizador(ctx, 'Exposición', 'exposicion', 0.4, 1.8, 0.01),
    crearDeslizador(ctx, 'Contraste escena', 'contrasteEscena', 0.4, 2, 0.01),
    crearDeslizador(ctx, 'Ambiente', 'luzAmbiente', 0, 1.5, 0.01),
    crearSeccion('Cámara'),
    crearDeslizador(ctx, 'Distancia', 'distanciaCamara', 0.8, 2, 0.01),
    crearDeslizador(ctx, 'Flotación', 'flotar', 0, 2, 0.01),
    filaPresets,
    filaBotones,
  );
}

export function montarPanel3d(raiz: HTMLElement, aplicar: Aplicar): Panel3d {
  const cfg: Config3d = { ...CONFIG_3D_DEFECTO };
  const sincrolizar: Array<() => void> = [];
  let temporizador = 0;
  const ctx: Contexto = { cfg, sincrolizar, emitir: () => aplicar(aMotor(cfg)) };
  const refrescar = (): void => sincrolizar.forEach((fn) => fn());

  const aplicarPreset = (parcial: Partial<Config3d>): void => {
    Object.assign(cfg, { ...CONFIG_3D_DEFECTO, ...parcial });
    refrescar();
    ctx.emitir();
  };

  const botonCopiar = crearBoton('Copiar config', () => {
    void navigator.clipboard.writeText(JSON.stringify(aMotor(cfg), null, 2)).then(() => {
      botonCopiar.textContent = 'Copiado';
      window.clearTimeout(temporizador);
      temporizador = window.setTimeout(() => { botonCopiar.textContent = 'Copiar config'; }, 1200);
    }).catch((err: unknown) => console.warn('[panel-3d] no se pudo copiar la configuración', err));
  });
  const cuerpo = crearCuerpo(ctx, aplicarPreset, botonCopiar);

  const panel = createEl(
    'section',
    { className: 'panel-3d panel-3d--abierto', 'aria-label': 'Panel temporal de ajuste 3D' },
    cuerpo,
  );
  const botonCerrar = createEl('button', { type: 'button', className: 'panel-3d__cerrar', textContent: '×' });
  botonCerrar.setAttribute('aria-label', 'Ocultar el panel de ajuste 3D');
  panel.prepend(botonCerrar);
  const chip = createEl('button', { type: 'button', className: 'panel-3d__chip', textContent: '3D' });
  chip.setAttribute('aria-expanded', 'true');
  chip.setAttribute('aria-label', 'Mostrar u ocultar el panel de ajuste 3D');
  const alternar = (): void => {
    const abierto = panel.classList.toggle('panel-3d--abierto');
    chip.setAttribute('aria-expanded', String(abierto));
  };
  chip.addEventListener('click', alternar);
  botonCerrar.addEventListener('click', alternar);

  raiz.append(panel, chip);
  return {
    obtener: () => ({ ...cfg }),
    destroy: () => {
      window.clearTimeout(temporizador);
      panel.remove();
      chip.remove();
    },
  };
}
