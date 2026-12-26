/* Panel plegable de materiales, texturas e iluminación en vivo para los VST 3D.
 * Aplica los cambios al núcleo compartido (LAB-01, Gramo y Réplica) y muestra
 * telemetría real del renderer (FPS, draw calls y triángulos) solo mientras está abierto. */
import { createEl } from '../../utils/dom';
import type { AparienciaEscena, EscenaWandorius } from './escena3d/escena';
import { APARIENCIA_DEFECTO, PRESETS_APARIENCIA } from './escena3d/nucleo/materiales-3d.mjs';

export interface PanelConfigurador3D {
  readonly botonToggle: HTMLButtonElement;
  readonly panel: HTMLElement;
  enlazarEscena(escena: EscenaWandorius): void;
  destroy(): void;
}

interface OpcionSelect {
  readonly valor: string;
  readonly etiqueta: string;
}

const OPCIONES_TEXTURA: readonly OpcionSelect[] = [
  { valor: 'granallado', etiqueta: 'Granallado' },
  { valor: 'cepillado', etiqueta: 'Cepillado' },
  { valor: 'pbt', etiqueta: 'PBT Mate' },
  { valor: 'tejido', etiqueta: 'Micro-tejido' },
  { valor: 'satinado', etiqueta: 'Satinado' },
];

const OPCIONES_MOLETEADO: readonly OpcionSelect[] = [
  { valor: 'punteado', etiqueta: 'Punteado' },
  { valor: 'estriado', etiqueta: 'Estriado' },
  { valor: 'ninguno', etiqueta: 'Ninguno' },
];

const OPCIONES_ESTUDIO: readonly OpcionSelect[] = [
  { valor: 'estudio', etiqueta: 'Estudio' },
  { valor: 'contraste', etiqueta: 'Contraste' },
  { valor: 'calido', etiqueta: 'Cálido' },
];

type Actualizador = (ap: AparienciaEscena) => void;
type CambioApariencia = (parcial: AparienciaEscena) => void;

function crearRango(
  etiqueta: string,
  clave: keyof AparienciaEscena,
  min: number,
  max: number,
  paso: number,
  decimales: number,
  onCambio: CambioApariencia,
  actualizadores: Actualizador[],
): HTMLDivElement {
  const valorTexto = createEl('span', { className: 'cfg3d__valor' });
  const cabecera = createEl(
    'div',
    { className: 'cfg3d__fila-cab' },
    createEl('span', { className: 'cfg3d__etiqueta', textContent: etiqueta }),
    valorTexto,
  );
  const input = createEl('input', { type: 'range', className: 'cfg3d__rango' });
  input.min = String(min);
  input.max = String(max);
  input.step = String(paso);
  input.setAttribute('aria-label', etiqueta);

  input.addEventListener('input', () => {
    const n = Number(input.value);
    valorTexto.textContent = n.toFixed(decimales);
    onCambio({ [clave]: n });
  });
  actualizadores.push((ap) => {
    const v = typeof ap[clave] === 'number' ? ap[clave] : min;
    input.value = String(v);
    valorTexto.textContent = v.toFixed(decimales);
  });
  return createEl('div', { className: 'cfg3d__campo' }, cabecera, input);
}

function crearSelector(
  etiqueta: string,
  clave: keyof AparienciaEscena,
  opciones: readonly OpcionSelect[],
  onCambio: CambioApariencia,
  actualizadores: Actualizador[],
): HTMLDivElement {
  const select = createEl('select', { className: 'cfg3d__select' });
  select.setAttribute('aria-label', etiqueta);
  for (const op of opciones) {
    select.appendChild(createEl('option', { value: op.valor, textContent: op.etiqueta }));
  }
  select.addEventListener('change', () => onCambio({ [clave]: select.value }));
  actualizadores.push((ap) => {
    const v = typeof ap[clave] === 'string' ? ap[clave] : opciones[0].valor;
    select.value = v;
  });
  return createEl(
    'div',
    { className: 'cfg3d__fila-inline' },
    createEl('span', { className: 'cfg3d__etiqueta', textContent: etiqueta }),
    select,
  );
}

function crearColor(
  etiqueta: string,
  clave: keyof AparienciaEscena,
  onCambio: CambioApariencia,
  actualizadores: Actualizador[],
): HTMLDivElement {
  const input = createEl('input', { type: 'color', className: 'cfg3d__color' });
  input.setAttribute('aria-label', etiqueta);
  const hex = createEl('span', { className: 'cfg3d__valor' });
  input.addEventListener('input', () => {
    hex.textContent = input.value.toUpperCase();
    onCambio({ [clave]: input.value });
  });
  actualizadores.push((ap) => {
    const v = typeof ap[clave] === 'string' ? ap[clave] : '#cccccc';
    input.value = v;
    hex.textContent = v.toUpperCase();
  });
  return createEl(
    'div',
    { className: 'cfg3d__fila-inline' },
    createEl('span', { className: 'cfg3d__etiqueta', textContent: etiqueta }),
    createEl('div', { className: 'cfg3d__color-wrap' }, hex, input),
  );
}

function crearSeccion(titulo: string, hijos: HTMLElement[]): HTMLFieldSetElement {
  const fs = createEl('fieldset', { className: 'cfg3d__grupo' });
  fs.appendChild(createEl('legend', { className: 'cfg3d__titulo-grupo', textContent: titulo }));
  for (const h of hijos) fs.appendChild(h);
  return fs;
}

function crearCuerpoPanel(
  aplicar: CambioApariencia,
  sincronizar: () => void,
  actualizadores: Actualizador[],
  botonesPreset: Map<string, HTMLButtonElement>,
): HTMLDivElement {
  const barraPresets = createEl('div', { className: 'cfg3d__presets' });
  for (const [id, spec] of Object.entries(PRESETS_APARIENCIA)) {
    const btn = createEl('button', { type: 'button', className: 'cfg3d__preset', textContent: spec.nombre });
    btn.addEventListener('click', () => {
      aplicar({ ...spec, preset: id });
      sincronizar();
    });
    botonesPreset.set(id, btn);
    barraPresets.appendChild(btn);
  }
  return createEl(
    'div',
    { className: 'cfg3d__cuerpo' },
    barraPresets,
    crearSeccion('Chasis', [
      crearSelector('Textura', 'texturaChasis', OPCIONES_TEXTURA, aplicar, actualizadores),
      crearColor('Color', 'colorChasis', aplicar, actualizadores),
      crearRango('Metalicidad', 'metalicidad', 0, 1, 0.02, 2, aplicar, actualizadores),
      crearRango('Rugosidad', 'rugosidad', 0.08, 0.9, 0.02, 2, aplicar, actualizadores),
      crearRango('Relieve grano', 'relieveChasis', 0, 0.024, 0.001, 3, aplicar, actualizadores),
      crearRango('Escala grano', 'escalaTextura', 1, 14, 1, 0, aplicar, actualizadores),
    ]),
    crearSeccion('Perilla y teclas', [
      crearSelector('Acabado teclas', 'texturaTeclas', OPCIONES_TEXTURA, aplicar, actualizadores),
      crearColor('Tecla clara', 'colorTecla', aplicar, actualizadores),
      crearColor('Tecla acento', 'colorAcento', aplicar, actualizadores),
      crearRango('Mate teclas', 'rugosidadTecla', 0.14, 0.9, 0.02, 2, aplicar, actualizadores),
      crearColor('Perilla', 'colorPerilla', aplicar, actualizadores),
      crearSelector('Moleteado', 'moleteado', OPCIONES_MOLETEADO, aplicar, actualizadores),
      crearColor('Color halo', 'colorHalo', aplicar, actualizadores),
      crearRango('Halo LED', 'intensidadHalo', 0, 1.4, 0.05, 2, aplicar, actualizadores),
    ]),
    crearSeccion('Estudio y cámara', [
      crearSelector('Iluminación', 'estudio', OPCIONES_ESTUDIO, aplicar, actualizadores),
      crearRango('Reflejo', 'reflejo', 0.2, 2.2, 0.05, 2, aplicar, actualizadores),
      crearRango('Exposición', 'exposicion', 0.65, 1.55, 0.02, 2, aplicar, actualizadores),
      crearRango('Flotación', 'flotar', 0, 1.4, 0.05, 2, aplicar, actualizadores),
    ]),
  );
}

function crearPiePanel(obtenerAp: () => AparienciaEscena, onReset: () => void): HTMLDivElement {
  const btnCopiar = createEl('button', { type: 'button', className: 'cfg3d__accion', textContent: 'Copiar JSON' });
  const btnReset = createEl('button', { type: 'button', className: 'cfg3d__accion', textContent: 'Restaurar' });
  btnCopiar.addEventListener('click', () => {
    const texto = JSON.stringify(obtenerAp(), null, 2);
    void navigator.clipboard?.writeText(texto).then(() => {
      btnCopiar.textContent = 'Copiado';
      window.setTimeout(() => { btnCopiar.textContent = 'Copiar JSON'; }, 1200);
    }).catch((err: unknown) => {
      console.warn('[configurador-3d] no se pudo copiar el JSON', err);
    });
  });
  btnReset.addEventListener('click', onReset);
  return createEl('div', { className: 'cfg3d__pie' }, btnCopiar, btnReset);
}

export function crearConfigurador3D(): PanelConfigurador3D {
  let escena: EscenaWandorius | null = null;
  let abierto = true;
  let presetActivo = String(APARIENCIA_DEFECTO.preset ?? 'aluminio');
  const actualizadores: Actualizador[] = [];
  const botonesPreset = new Map<string, HTMLButtonElement>();

  const botonToggle = createEl('button', { type: 'button', className: 'pagina-vst__btn-cfg', textContent: 'Ajustes 3D' });
  const telemetria = createEl('div', { className: 'cfg3d__perf', textContent: '60 FPS · -- draws · -- tris' });
  const btnCerrar = createEl('button', { type: 'button', className: 'cfg3d__cerrar', textContent: '×' });
  btnCerrar.setAttribute('aria-label', 'Ocultar ajustes 3D');

  const cabecera = createEl(
    'div',
    { className: 'cfg3d__cabecera' },
    createEl('div', { className: 'cfg3d__cab-izq' }, createEl('span', { className: 'cfg3d__titulo', textContent: 'MATERIALES 3D' }), telemetria),
    btnCerrar,
  );

  const aplicar: CambioApariencia = (parcial) => { escena?.setApariencia(parcial); };
  const sincronizar = (): void => {
    const ap = escena?.getApariencia() ?? APARIENCIA_DEFECTO;
    for (const fn of actualizadores) fn(ap);
    presetActivo = String(ap.preset ?? presetActivo);
    for (const [k, btn] of botonesPreset) btn.classList.toggle('cfg3d__preset--activo', k === presetActivo);
  };

  const cuerpo = crearCuerpoPanel(aplicar, sincronizar, actualizadores, botonesPreset);
  const pie = crearPiePanel(
    () => escena?.getApariencia() ?? APARIENCIA_DEFECTO,
    () => { aplicar({ ...APARIENCIA_DEFECTO }); sincronizar(); },
  );
  const panel = createEl('aside', { className: 'cfg3d', 'aria-label': 'Configurador 3D' }, cabecera, cuerpo, pie);
  panel.addEventListener('pointerdown', (e) => e.stopPropagation());

  const actualizarPerf = (): void => {
    if (!abierto || !escena) return;
    const st = escena.getEstadisticas();
    const tris = st.triangulos >= 1000 ? `${(st.triangulos / 1000).toFixed(1)}k` : String(st.triangulos);
    telemetria.textContent = `${st.fps} FPS · ${st.llamadas} draws · ${tris} tris`;
  };

  const fijarAbierto = (estado: boolean): void => {
    abierto = estado;
    panel.hidden = !abierto;
    botonToggle.setAttribute('aria-expanded', String(abierto));
    botonToggle.classList.toggle('pagina-vst__btn-cfg--activo', abierto);
    if (abierto) actualizarPerf();
  };

  botonToggle.addEventListener('click', () => fijarAbierto(!abierto));
  btnCerrar.addEventListener('click', () => fijarAbierto(false));
  const timerPerf = window.setInterval(actualizarPerf, 500);
  fijarAbierto(true);
  sincronizar();

  return {
    botonToggle,
    panel,
    enlazarEscena: (nuevaEscena: EscenaWandorius) => {
      escena = nuevaEscena;
      sincronizar();
      actualizarPerf();
    },
    destroy: () => {
      window.clearInterval(timerPerf);
      escena = null;
    },
  };
}
