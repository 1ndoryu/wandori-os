/**
 * VST de laboratorio minimalista (`LAB-01`) para probar texturas, materiales e iluminación 3D.
 *
 * Incluye un ejemplar de cada familia de control sobre carcasa de aluminio mecanizado:
 * 1 perilla grande con halo LED, 1 pantalla OLED con vidrio, 2 teclas keycap y 1 fader.
 */

import { crearCanvas2d } from '../../adapters/dom3d.mjs';
import {
  ESCALA_UI,
  uiA3D,
  construirCajaVst,
  crearPerilla3D,
  crearFader3D,
  crearTeclaKeycap3D,
  crearPantalla3D,
} from '../nucleo/base-vst-3d.mjs';

const ANCHO = 460;
const ALTO = 320;
const DPR_SERIGRAFIA = 2;
const PANTALLA_W = 372;
const PANTALLA_H = 224;

/** Serigrafía transparente sobre el metal real del chasis (marcas finas sin tapar la textura). */
function pintarSerigrafiaLab(ctx) {
  ctx.save();
  ctx.scale(DPR_SERIGRAFIA, DPR_SERIGRAFIA);
  ctx.clearRect(0, 0, ANCHO, ALTO);

  ctx.fillStyle = 'rgba(24, 26, 30, 0.72)';
  ctx.font = 'bold 9px "Departure Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('LAB-01 // MATERIAL BENCH', 44, 34);

  const cx = 128;
  const cy = 126;
  ctx.strokeStyle = 'rgba(24, 26, 30, 0.45)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i <= 10; i++) {
    const rad = ((-225 + (i / 10) * 270) * Math.PI) / 180;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * 80, cy + Math.sin(rad) * 80);
    ctx.lineTo(cx + Math.cos(rad) * 86, cy + Math.sin(rad) * 86);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(24, 26, 30, 0.42)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 8; i++) {
    const x = 246 + (i / 8) * 160;
    ctx.beginPath();
    ctx.moveTo(x, 220);
    ctx.lineTo(x, 220 - (i % 4 === 0 ? 7 : 4));
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(24, 26, 30, 0.62)';
  ctx.font = '8px "Departure Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('MOD / FILTER', 326, 286);
  ctx.restore();
}

/** Pantalla OLED viva que reacciona a la perilla, el fader y las teclas pulsadas. */
function pintarPantallaLab(ctx, estado, t) {
  const w = PANTALLA_W;
  const h = PANTALLA_H;
  ctx.fillStyle = '#0e1014';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.lineWidth = 1;
  for (let x = 32; x < w; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 28);
    ctx.lineTo(x, h - 28);
    ctx.stroke();
  }
  for (let y = 44; y < h - 24; y += 36) {
    ctx.beginPath();
    ctx.moveTo(14, y);
    ctx.lineTo(w - 14, y);
    ctx.stroke();
  }

  const freq = Math.round(110 + estado.dial * 770);
  const filtro = Math.round(estado.fader * 100);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.font = 'bold 12px "Departure Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('LAB-01 // OSC', 16, 22);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ff9d47';
  ctx.fillText(`${freq} HZ · ${filtro}%`, w - 16, 22);

  const midY = h * 0.52;
  const ampBase = (28 + estado.fader * 38) * (1 + estado.pulso * 0.35);
  const ciclos = 2 + estado.dial * 5;
  const armonico = 0.18 + estado.fader * 0.45;

  ctx.strokeStyle = 'rgba(255, 157, 71, 0.25)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  for (let x = 16; x <= w - 16; x += 4) {
    const u = (x - 16) / (w - 32);
    const win = Math.sin(u * Math.PI);
    const y = midY
      - (Math.sin(u * Math.PI * 2 * ciclos + t * 2.4)
        + armonico * Math.sin(u * Math.PI * 2 * (ciclos * 2.5) - t * 3.8)) * ampBase * win;
    if (x === 16) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.strokeStyle = '#f4f6fa';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fillRect(16, h - 18, w - 32, 4);
  ctx.fillStyle = '#ff9d47';
  ctx.fillRect(16, h - 18, (w - 32) * estado.fader, 4);
}

function crearTecladoLab(THREE, caja, escala, estado) {
  const posT1 = uiA3D(86, 250, ANCHO, ALTO, escala);
  const posT2 = uiA3D(172, 250, ANCHO, ALTO, escala);
  const tecla1 = crearTeclaKeycap3D(THREE, {
    id: 'tecla_c', texto: 'C4', midi: 60, x: posT1.x, z: posT1.z, yBase: caja.placaY,
    anchoPx: 76, altoPx: 76, altura: 0.145, escala, acento: false,
  });
  const tecla2 = crearTeclaKeycap3D(THREE, {
    id: 'tecla_g', texto: 'G4', midi: 67, x: posT2.x, z: posT2.z, yBase: caja.placaY,
    anchoPx: 76, altoPx: 76, altura: 0.145, escala, acento: true,
  });
  caja.raiz.add(tecla1.grupo, tecla2.grupo);

  const resolver = (midi) => (midi === 60 || midi === 48 ? tecla1 : midi === 67 || midi === 50 || midi === 62 ? tecla2 : null);
  return {
    setNota: (midi, activa) => {
      const k = resolver(midi);
      if (!k) return;
      k.setPulsada(activa);
      if (activa) estado.pulso = 1;
    },
    limpiar: () => { tecla1.setPulsada(false); tecla2.setPulsada(false); },
    tick: (dt) => { tecla1.tick(dt); tecla2.tick(dt); },
  };
}

function montarControlesLab(THREE, caja, escala, estado, lienzoPantalla, moleteado) {
  const posDial = uiA3D(128, 126, ANCHO, ALTO, escala);
  const dial = crearPerilla3D(THREE, {
    id: 'dial', etiqueta: 'TUNE', x: posDial.x, z: posDial.z, yBase: caja.placaY,
    diametroPx: 148, alturaFija: 0.3, escala, valor: estado.dial, hero: true, haloLed: true, moleteado,
  });
  const posPant = uiA3D(326, 108, ANCHO, ALTO, escala);
  const pantalla = crearPantalla3D(THREE, {
    xCentro: posPant.x, zCentro: posPant.z, anchoPx: 186, altoPx: 112,
    yBase: caja.placaY, escala, lienzo: lienzoPantalla, vidrio: true,
  });
  const posFader = uiA3D(326, 248, ANCHO, ALTO, escala);
  const fader = crearFader3D(THREE, {
    id: 'fader', x: posFader.x, z: posFader.z, yBase: caja.placaY,
    altoPx: 166, anchoPx: 22, escala, valor: estado.fader, fino: false, orientacion: 'horizontal',
  });
  caja.raiz.add(dial.grupo, pantalla.grupo, fader.grupo);
  const teclado = crearTecladoLab(THREE, caja, escala, estado);
  return { dial, pantalla, fader, teclado };
}

export function crearLab3D(THREE, opciones = {}) {
  const escala = opciones.escala ?? ESCALA_UI;
  const estado = { dial: 0.54, fader: 0.62, pulso: 0 };

  const lienzoSerigrafia = crearCanvas2d(ANCHO * DPR_SERIGRAFIA, ALTO * DPR_SERIGRAFIA);
  pintarSerigrafiaLab(lienzoSerigrafia.getContext('2d'));
  const lienzoPantalla = crearCanvas2d(PANTALLA_W, PANTALLA_H);
  const pctx = lienzoPantalla.getContext('2d');
  pintarPantallaLab(pctx, estado, 0);

  const caja = construirCajaVst(THREE, {
    anchoPx: ANCHO, altoPx: ALTO, grosor: opciones.grosor ?? 0.44, escala,
    nombre: 'Lab', serie: 'LAB-01 // WANDORIUS', subtituloTrasero: 'MATERIAL & LIGHTING TESTBENCH',
    lienzoFrontal: lienzoSerigrafia, placaTransparente: true,
    radioEsquina: 0.24, bisel: 0.036, segmentosBisel: 4, estiloIndustrial: true,
  });

  const { dial, pantalla, fader, teclado } = montarControlesLab(
    THREE, caja, escala, estado, lienzoPantalla, opciones.moleteado ?? 'punteado',
  );
  let acumPantalla = 0;

  return {
    raiz: caja.raiz, W: caja.W, D: caja.D, H: caja.H, matPlaca: caja.matPlaca, estado,
    perillas: new Map([['dial', dial]]),
    faders: new Map([['fader', fader]]),
    teclado,
    setMoleteado: (modo) => dial.setMoleteado(modo),
    fijarPerilla: (id, valor) => {
      if (id !== 'dial') return;
      estado.dial = Math.max(0, Math.min(1, valor));
      dial.setValor(estado.dial);
    },
    fijarFader: (id, valor) => {
      if (id !== 'fader') return;
      estado.fader = Math.max(0, Math.min(1, valor));
      fader.setValor(estado.fader);
    },
    manejarClick: () => null,
    setDemoActiva: () => {},
    tick: (t, dt) => {
      teclado.tick(dt);
      if (estado.pulso > 0.001) estado.pulso = Math.max(0, estado.pulso - dt * 3.5);
      acumPantalla += dt;
      if (acumPantalla >= 0.09) {
        acumPantalla = 0;
        pintarPantallaLab(pctx, estado, t);
        pantalla.actualizar();
      }
    },
  };
}
