/**
 * Modelo 3D procedural de GRAMO (granulador-vst) sobre `base-vst-3d.mjs`.
 */

import { crearCanvas2d } from '../../adapters/dom3d.mjs';
import {
  ESCALA_UI,
  uiA3D,
  construirCajaVst,
  crearPerilla3D,
  crearBoton3D,
  crearTeclado3D,
  crearPantalla3D,
} from '../nucleo/base-vst-3d.mjs';
import {
  ANCHO,
  ALTO,
  DPR,
  PERILLAS_GRAMO,
  generarOndaDemo,
  pintarPlacaGramo,
  pintarPantallaOndaGramo,
} from './gramo-spec.mjs';

const ONDA_W = 1056;
const ONDA_H = 196;

/** Lienzos del frontal y la onda, con la rejilla base ya pintada. */
function prepararLienzosGramo() {
  const lienzoFrontal = crearCanvas2d(ANCHO * DPR, ALTO * DPR);
  const fctx = lienzoFrontal.getContext('2d');
  const lienzoOnda = crearCanvas2d(ONDA_W, ONDA_H);
  const octx = lienzoOnda.getContext('2d');
  const ondaPts = generarOndaDemo(512);
  const lienzoOndaBase = crearCanvas2d(ONDA_W, ONDA_H);
  pintarRejillaOnda(lienzoOndaBase.getContext('2d'), ondaPts);
  return { lienzoFrontal, fctx, lienzoOnda, octx, lienzoOndaBase };
}

function pintarRejillaOnda(c, ondaPts) {
  const pad = 8;
  const uw = ONDA_W - pad * 2;
  const uh = ONDA_H - pad * 2;
  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, ONDA_W, ONDA_H);
  c.strokeStyle = '#d4d4d4';
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(pad, ONDA_H / 2);
  c.lineTo(ONDA_W - pad, ONDA_H / 2);
  c.stroke();
  c.fillStyle = '#1a1a1e';
  const pasoX = uw / ondaPts.length;
  for (let i = 0; i < ondaPts.length; i++) {
    const amp = ondaPts[i] * (uh * 0.44);
    c.fillRect(pad + i * pasoX, ONDA_H / 2 - amp, Math.max(1.3, pasoX * 0.78), amp * 2);
  }
}

/** Botones del frontal: transporte, compases, modos, pads y articulación. */
function crearBotonesGramo(THREE, caja, escala, estado, botones, pads) {
  const agregarBoton = (spec) => {
    const pos = uiA3D(spec.px, spec.py, ANCHO, ALTO, escala);
    const b = crearBoton3D(THREE, { ...spec, x: pos.x, z: pos.z, yBase: caja.placaY, escala });
    caja.raiz.add(b.grupo);
    botones.set(spec.id, b);
    return b;
  };
  agregarBoton({ id: 'abrir', texto: 'ABRIR', px: 992, py: 43, anchoPx: 62, altoPx: 22, altura: 0.036, fuentePx: 24 });
  agregarBoton({ id: 'entera', texto: 'ENTERA', px: 1058, py: 43, anchoPx: 62, altoPx: 22, altura: 0.036, fuentePx: 24 });
  ['LIBRE', '1', '2', '4', '8'].forEach((txt, i) => {
    agregarBoton({ id: `compas_${i}`, texto: txt, px: 446 + i * 44, py: 43, anchoPx: 41, altoPx: 21, altura: 0.036, activo: i === 0, fuentePx: 22 });
  });
  ['HOLD', 'STEP', 'KEYS'].forEach((txt, i) => {
    agregarBoton({ id: `modo_${i}`, texto: txt, px: 339 + i * 82, py: 306, anchoPx: 79, altoPx: 23, altura: 0.044, activo: i === estado.modo, fuentePx: 24 });
  });
  ['LIBRE', 'SINCRO'].forEach((txt, i) => {
    agregarBoton({ id: `sincro_${i}`, texto: txt, px: 360 + i * 123, py: 337, anchoPx: 120, altoPx: 23, altura: 0.044, activo: i === estado.sincro, fuentePx: 24 });
  });
  for (let i = 0; i < 16; i++) {
    const pad = agregarBoton({
      id: `pad_${i}`,
      tipo: 'pad',
      texto: String(i + 1),
      px: 595 + (i % 8) * 66,
      py: 325 + Math.floor(i / 8) * 34,
      anchoPx: 60,
      altoPx: 27,
      altura: 0.056,
      activo: i === estado.pasoActivo,
      fuentePx: 36,
    });
    pads.push(pad);
  }
  agregarBoton({ id: 'mute', texto: 'MUTE', px: 775, py: 403, anchoPx: 54, altoPx: 21, altura: 0.042, fuentePx: 24 });
  agregarBoton({ id: 'inv', texto: 'INV', px: 834, py: 403, anchoPx: 50, altoPx: 21, altura: 0.042, fuentePx: 24 });
  ['LIBRE', 'MONO', 'CHOKE'].forEach((txt, i) => {
    agregarBoton({ id: `art_${i}`, texto: txt, px: 929 + i * 64, py: 538, anchoPx: 60, altoPx: 24, altura: 0.048, activo: i === estado.articulacion, fuentePx: 24 });
  });
}

function crearPerillasGramo(THREE, caja, escala, perillas) {
  PERILLAS_GRAMO.forEach((p) => {
    const pos = uiA3D(p.px, p.py, ANCHO, ALTO, escala);
    const perilla = crearPerilla3D(THREE, {
      id: p.id,
      etiqueta: p.etiqueta,
      x: pos.x,
      z: pos.z,
      yBase: caja.placaY,
      diametroPx: p.tam,
      escala,
      valor: p.valor,
      hero: !!p.hero,
    });
    caja.raiz.add(perilla.grupo);
    perillas.set(p.id, perilla);
  });
}

/** Cambia un botón concreto; devuelve si era de grupo (modo, sincro, articulación). */
function aplicarBotonGrupo(id, estado, botones) {
  const grupos = [
    { prefijo: 'modo_', total: 3, campo: 'modo' },
    { prefijo: 'sincro_', total: 2, campo: 'sincro' },
    { prefijo: 'art_', total: 3, campo: 'articulacion' },
  ];
  const grupo = grupos.find((g) => id.startsWith(g.prefijo));
  if (!grupo) return false;
  const k = Number(id.split('_')[1]);
  estado[grupo.campo] = k;
  for (let i = 0; i < grupo.total; i++) botones.get(`${grupo.prefijo}${i}`)?.setActivo(i === k);
  return true;
}

function repintarPlacaGramo(caja, fctx, estado, tintaLetras, blancoVst) {
  pintarPlacaGramo(fctx, estado, tintaLetras.valor, blancoVst.valor);
  if (caja.matPlaca.map) caja.matPlaca.map.needsUpdate = true;
}

export function crearGramo3D(THREE, opciones = {}) {
  const escala = opciones.escala ?? ESCALA_UI;
  const estado = {
    modo: 1,
    sincro: 1,
    articulacion: 0,
    pasoActivo: 0,
    demoActiva: true,
    lectura: 0.25,
    valores: Object.fromEntries(PERILLAS_GRAMO.map((p) => [p.id, p.valor])),
    granosVivos: Array.from({ length: 10 }, (_, i) => ({
      x: (i * 0.11 + 0.08) % 0.92,
      w: 0.035 + (i % 3) * 0.018,
      fase: i * 0.63,
      vel: 0.18 + (i % 4) * 0.07,
    })),
  };

  const { lienzoFrontal, fctx, lienzoOnda, octx, lienzoOndaBase } = prepararLienzosGramo();
  const tintaLetras = { valor: opciones.tintaLetras ?? '#1a1a1d' };
  const blancoVst = { valor: opciones.blancoVst ?? '#ffffff' };
  pintarPlacaGramo(fctx, estado, tintaLetras.valor, blancoVst.valor);
  pintarPantallaOndaGramo(octx, ONDA_W, ONDA_H, lienzoOndaBase, estado, 0);

  const caja = construirCajaVst(THREE, {
    anchoPx: ANCHO,
    altoPx: ALTO,
    grosor: opciones.grosor,
    escala,
    nombre: 'Gramo',
    serie: 'GRAMO // WANDORIUS // 01',
    subtituloTrasero: 'GRANULAR SYNTHESIS ENGINE · 16 CELLS',
    lienzoFrontal,
  });

  const pantallaOnda = crearPantallaOnda(THREE, caja, escala, lienzoOnda);
  caja.raiz.add(pantallaOnda.grupo);
  const botones = new Map();
  const pads = [];
  crearBotonesGramo(THREE, caja, escala, estado, botones, pads);
  const perillas = new Map();
  crearPerillasGramo(THREE, caja, escala, perillas);
  const teclado = crearTecladoGramo(THREE, caja, escala);

  const reloj = { acumPaso: 0, acumOnda: 0, notaActivaDemo: -1, sucioFrontal: false };
  const fijarPaso = (indice) => fijarPasoGramo(reloj, estado, pads, indice);
  const pintar = { fctx, caja, pintarPlacaGramo, tintaLetras, blancoVst };
  const pantalla = { pantallaOnda, octx, lienzoOndaBase };

  return {
    raiz: caja.raiz,
    W: caja.W,
    D: caja.D,
    H: caja.H,
    matPlaca: caja.matPlaca,
    setContrasteLetras: (tinta) => { tintaLetras.valor = tinta; repintarPlacaGramo(caja, fctx, estado, tintaLetras, blancoVst); },
    setBlancoVst: (blanco) => { blancoVst.valor = blanco; repintarPlacaGramo(caja, fctx, estado, tintaLetras, blancoVst); },
    estado,
    perillas,
    botones,
    teclado,
    fijarPerilla: (id, valor) => fijarPerillaGramo(estado, perillas, reloj, id, valor),
    fijarPaso,
    manejarClick: (hit) => manejarClickGramo(hit, { estado, botones, teclado, fijarPaso, reloj }),
    setDemoActiva: (on) => setDemoActivaGramo(reloj, estado, teclado, on),
    tick: (t, dt, alDispararGrano) =>
      tickGramo({ reloj, estado, botones, teclado, pantalla, pintar, fijarPaso }, t, dt, alDispararGrano),
  };
}


function fijarPasoGramo(reloj, estado, pads, indice) {
  const prev = estado.pasoActivo;
  estado.pasoActivo = ((indice % 16) + 16) % 16;
  pads[prev]?.setActivo(false);
  pads[estado.pasoActivo]?.setActivo(true);
  reloj.sucioFrontal = true;
}

function fijarPerillaGramo(estado, perillas, reloj, id, valor) {
  const p = perillas.get(id);
  if (!p) return;
  estado.valores[id] = Math.max(0, Math.min(1, valor));
  p.setValor(estado.valores[id]);
  reloj.sucioFrontal = true;
}

function manejarClickGramo(hit, ctx) {
  const { estado, botones, teclado, fijarPaso, reloj } = ctx;
  const u = hit?.object?.userData;
  if (!u) return null;
  if (u.tipo === 'pad') {
    const idx = Number(u.id.replace('pad_', ''));
    fijarPaso(idx);
    return { tipo: 'pad', indice: idx, midi: notasDemo[idx] };
  }
  if (u.tipo === 'tecla') return manejarTecla(teclado, u);
  if (u.tipo !== 'boton') return null;
  if (!aplicarBotonGrupo(u.id, estado, botones)) {
    const b = botones.get(u.id);
    b?.setActivo(!b.isActivo());
  }
  reloj.sucioFrontal = true;
  return { tipo: 'boton', id: u.id };
}

function setDemoActivaGramo(reloj, estado, teclado, on) {
  estado.demoActiva = !!on;
  if (!on && reloj.notaActivaDemo >= 0) {
    teclado.setNota(reloj.notaActivaDemo, false);
    reloj.notaActivaDemo = -1;
  }
}

function tickGramo(ctx, t, dt, alDispararGrano) {
  const { reloj, estado, botones, teclado, pantalla, pintar, fijarPaso } = ctx;
  const velPasos = 1.6 + estado.valores.granos * 3.8;
  if (estado.demoActiva) {
    reloj.acumPaso += dt * velPasos;
    if (reloj.acumPaso >= 1) {
      reloj.acumPaso -= 1;
      fijarPaso(estado.pasoActivo + 1);
      const midi = notasDemo[estado.pasoActivo];
      if (reloj.notaActivaDemo >= 0) teclado.setNota(reloj.notaActivaDemo, false);
      teclado.setNota(midi, true);
      reloj.notaActivaDemo = midi;
      if (alDispararGrano) alDispararGrano(midi, estado.valores);
    }
    estado.lectura = ((estado.pasoActivo + reloj.acumPaso) / 16) % 1;
  }
  for (const [, b] of botones) b.tick(dt);
  teclado.tick(dt);
  reloj.acumOnda += dt;
  if (reloj.acumOnda >= 0.085) {
    reloj.acumOnda = 0;
    pintarPantallaOndaGramo(pantalla.octx, ONDA_W, ONDA_H, pantalla.lienzoOndaBase, estado, t);
    pantalla.pantallaOnda.actualizar();
  }
  if (reloj.sucioFrontal) {
    pintar.pintarPlacaGramo(pintar.fctx, estado, pintar.tintaLetras.valor, pintar.blancoVst.valor);
    pintar.caja.actualizarPlaca();
    reloj.sucioFrontal = false;
  }
}

const notasDemo = [60, 64, 67, 71, 69, 64, 67, 72, 62, 65, 69, 72, 67, 71, 74, 76];

function crearPantallaOnda(THREE, caja, escala, lienzoOnda) {
  const posOnda = uiA3D(32 + ONDA_W / 2, 64 + ONDA_H / 2, ANCHO, ALTO, escala);
  return crearPantalla3D(THREE, {
    xCentro: posOnda.x,
    zCentro: posOnda.z,
    anchoPx: ONDA_W,
    altoPx: ONDA_H,
    yBase: caja.placaY,
    escala,
    lienzo: lienzoOnda,
  });
}

function crearTecladoGramo(THREE, caja, escala) {
  const posTeclado = uiA3D(32 + 1056 / 2, 600 + 92 / 2, ANCHO, ALTO, escala);
  const teclado = crearTeclado3D(THREE, { xCentro: posTeclado.x, zCentro: posTeclado.z, anchoPx: 1056, altoPx: 92, yBase: caja.placaY, escala });
  /* Sin teclado visual (petición de la usuaria): se construye para la demo pero no se monta en la escena. */
  return teclado;
}

function manejarTecla(teclado, u) {
  teclado.setNota(u.midi, true);
  setTimeout(() => teclado.setNota(u.midi, false), 260);
  return { tipo: 'tecla', midi: u.midi };
}
