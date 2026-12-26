/**
 * Generador ligero de texturas procedurales en memoria para acabados táctiles 3D.
 *
 * [por que] Evita descargas externas y mantiene el coste en VRAM por debajo de ~600 KB:
 * todas las texturas son tileables de 128–256 px, se generan una sola vez por instancia
 * de THREE y se comparten entre los materiales del núcleo.
 */

import { crearCanvas2d } from '../../adapters/dom3d.mjs';

const CACHE_TEXTURAS = new WeakMap();

/** Generador determinista rápido (Mulberry32) para grano reproducible sin parpadeos. */
function crearRng(semilla) {
  let s = semilla >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function configurarTile(tex, THREE, repeticion = 4) {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeticion, repeticion);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Construye par bump + roughness a partir de una función de altura [0..1] tileable. */
function construirParSuperficie(THREE, tam, fnAltura, repeticion, rangoRugosidad = [0.78, 1.0]) {
  const n = tam * tam;
  const datosBump = new Uint8Array(n * 4);
  const datosRough = new Uint8Array(n * 4);
  const [rMin, rMax] = rangoRugosidad;
  for (let y = 0; y < tam; y++) {
    for (let x = 0; x < tam; x++) {
      const h = Math.max(0, Math.min(1, fnAltura(x, y, tam)));
      const idx = (y * tam + x) * 4;
      const b = Math.round(h * 255);
      datosBump[idx] = b;
      datosBump[idx + 1] = b;
      datosBump[idx + 2] = b;
      datosBump[idx + 3] = 255;

      /* Los micro-valles son ligeramente más mates que las crestas pulidas. */
      const r = Math.round((rMax - h * (rMax - rMin)) * 255);
      datosRough[idx] = r;
      datosRough[idx + 1] = r;
      datosRough[idx + 2] = r;
      datosRough[idx + 3] = 255;
    }
  }
  const bump = configurarTile(new THREE.DataTexture(datosBump, tam, tam, THREE.RGBAFormat), THREE, repeticion);
  const roughness = configurarTile(new THREE.DataTexture(datosRough, tam, tam, THREE.RGBAFormat), THREE, repeticion);
  return { bump, roughness };
}

/** Aluminio anodizado granallado (micrograno fino isotrópico tipo bead-blasted). */
function generarGranallado(THREE) {
  const tam = 256;
  const rng = crearRng(104729);
  const base = new Float32Array(tam * tam);
  for (let i = 0; i < base.length; i++) base[i] = rng();
  return construirParSuperficie(THREE, tam, (x, y, s) => {
    const xm = (x - 1 + s) % s;
    const xp = (x + 1) % s;
    const ym = (y - 1 + s) % s;
    const yp = (y + 1) % s;
    const c = base[y * s + x];
    const vecinos = (base[y * s + xm] + base[y * s + xp] + base[ym * s + x] + base[yp * s + x]) * 0.25;
    return c * 0.62 + vecinos * 0.38;
  }, 5, [0.84, 1.0]);
}

/** Aluminio cepillado direccional con micro-líneas horizontales finas. */
function generarCepillado(THREE) {
  const tam = 256;
  const rng = crearRng(203807);
  const filas = new Float32Array(tam);
  const detalle = new Float32Array(tam * tam);
  for (let y = 0; y < tam; y++) filas[y] = rng();
  for (let i = 0; i < detalle.length; i++) detalle[i] = rng();
  return construirParSuperficie(THREE, tam, (x, y, s) => {
    const banda = filas[y] * 0.7 + filas[(y + 1) % s] * 0.3;
    const trazo = (detalle[y * s + x] + detalle[y * s + ((x + 1) % s)] + detalle[y * s + ((x + 2) % s)]) / 3;
    return banda * 0.74 + trazo * 0.26;
  }, 4, [0.76, 1.0]);
}

/** Plástico PBT mate de teclas mecánicas (grano suave algo más grueso). */
function generarPbt(THREE) {
  const tam = 128;
  const rng = crearRng(314159);
  const base = new Float32Array(tam * tam);
  for (let i = 0; i < base.length; i++) base[i] = rng();
  return construirParSuperficie(THREE, tam, (x, y, s) => {
    const x1 = (x + 1) % s;
    const y1 = (y + 1) % s;
    const suave = (base[y * s + x] + base[y * s + x1] + base[y1 * s + x] + base[y1 * s + x1]) * 0.25;
    return suave * 0.72 + base[y * s + x] * 0.28;
  }, 6, [0.86, 1.0]);
}

/** Micro-tejido técnico para chasis oscuros. */
function generarMicroTejido(THREE) {
  const tam = 128;
  const rng = crearRng(524287);
  const ruido = new Float32Array(tam * tam);
  for (let i = 0; i < ruido.length; i++) ruido[i] = rng();
  return construirParSuperficie(THREE, tam, (x, y, s) => {
    const trama = 0.5 + 0.35 * Math.sin((x / 4) * Math.PI) * Math.sin((y / 4) * Math.PI);
    return trama * 0.82 + ruido[y * s + x] * 0.18;
  }, 8, [0.78, 1.0]);
}

/** Acabado satinado casi liso con mínima variación orgánica. */
function generarSatinado(THREE) {
  const tam = 64;
  const rng = crearRng(99991);
  const base = new Float32Array(tam * tam);
  for (let i = 0; i < base.length; i++) base[i] = 0.45 + rng() * 0.1;
  return construirParSuperficie(THREE, tam, (x, y, s) => base[y * s + x], 3, [0.94, 1.0]);
}

/** Textura punteada/moleteada para el borde lateral de la perilla principal (1 draw call). */
function generarMoleteadoPunteado(THREE) {
  const w = 512;
  const h = 96;
  const cvColor = crearCanvas2d(w, h);
  const cCtx = cvColor.getContext('2d');
  const cvBump = crearCanvas2d(w, h);
  const bCtx = cvBump.getContext('2d');

  cCtx.fillStyle = '#f2f2f0';
  cCtx.fillRect(0, 0, w, h);
  bCtx.fillStyle = '#e8e8e8';
  bCtx.fillRect(0, 0, w, h);

  const cols = 64;
  const filas = 4;
  const pasoX = w / cols;
  const margenY = 14;
  const pasoY = (h - margenY * 2) / (filas - 1);

  for (let f = 0; f < filas; f++) {
    const cy = margenY + f * pasoY;
    const offset = (f % 2) * (pasoX * 0.5);
    for (let c = 0; c < cols; c++) {
      const cx = (c * pasoX + offset) % w;
      const gColor = cCtx.createRadialGradient(cx, cy, 0.4, cx, cy, 2.7);
      gColor.addColorStop(0, '#5a5c60');
      gColor.addColorStop(0.55, '#9d9fa3');
      gColor.addColorStop(1, 'rgba(242,242,240,0)');
      cCtx.fillStyle = gColor;
      cCtx.beginPath();
      cCtx.arc(cx, cy, 2.8, 0, Math.PI * 2);
      cCtx.fill();

      const gBump = bCtx.createRadialGradient(cx, cy, 0.3, cx, cy, 2.8);
      gBump.addColorStop(0, '#181818');
      gBump.addColorStop(0.6, '#7a7a7a');
      gBump.addColorStop(1, '#e8e8e8');
      bCtx.fillStyle = gBump;
      bCtx.beginPath();
      bCtx.arc(cx, cy, 2.9, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  const map = new THREE.CanvasTexture(cvColor);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = 4;

  const bump = new THREE.CanvasTexture(cvBump);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.ClampToEdgeWrapping;
  bump.anisotropy = 4;

  return { map, bump };
}

/** Sombra de contacto circular 2D (AO barata bajo perillas y botones redondos). */
function generarAoCircular(THREE) {
  const cv = crearCanvas2d(128, 128);
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 24, 64, 64, 62);
  g.addColorStop(0, 'rgba(10,12,16,0.52)');
  g.addColorStop(0.52, 'rgba(10,12,16,0.34)');
  g.addColorStop(0.76, 'rgba(10,12,16,0.12)');
  g.addColorStop(1, 'rgba(10,12,16,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(cv);
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  return tex;
}

/** Sombra de contacto rectangular redondeada 2D (AO bajo teclas, pantallas y faders). */
function generarAoRectangular(THREE) {
  const cv = crearCanvas2d(128, 128);
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  ctx.shadowColor = 'rgba(8,10,14,0.44)';
  ctx.shadowBlur = 14;
  ctx.fillStyle = 'rgba(8,10,14,0.36)';
  ctx.beginPath();
  ctx.roundRect(18, 18, 92, 92, 16);
  ctx.fill();
  const tex = new THREE.CanvasTexture(cv);
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  return tex;
}

/** Halo LED aditivo suave para la base de la perilla (2 triángulos, cero postprocesado). */
function generarHaloLed(THREE) {
  const cv = crearCanvas2d(128, 128);
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 26, 64, 64, 63);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.62, 'rgba(255,255,255,0.58)');
  g.addColorStop(0.82, 'rgba(255,255,255,0.16)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(cv);
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  return tex;
}

export function obtenerTexturas3D(THREE) {
  let cache = CACHE_TEXTURAS.get(THREE);
  if (cache) return cache;
  cache = {
    superficies: {
      granallado: generarGranallado(THREE),
      cepillado: generarCepillado(THREE),
      pbt: generarPbt(THREE),
      tejido: generarMicroTejido(THREE),
      satinado: generarSatinado(THREE),
    },
    moleteado: generarMoleteadoPunteado(THREE),
    aoCircular: generarAoCircular(THREE),
    aoRectangular: generarAoRectangular(THREE),
    haloLed: generarHaloLed(THREE),
  };
  CACHE_TEXTURAS.set(THREE, cache);
  return cache;
}

export function ajustarEscalaTextura(par, repeticion) {
  if (!par) return;
  const r = Math.max(1, Math.min(16, repeticion));
  par.bump.repeat.set(r, r);
  par.roughness.repeat.set(r, r);
}
