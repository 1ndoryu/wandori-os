/**
 * Materiales compartidos, presets configurables y entorno de estudio PMREM para los VST 3D.
 */

import { crearCanvas2d } from '../../adapters/dom3d.mjs';
import { ajustarEscalaTextura, obtenerTexturas3D } from './texturas-3d.mjs';

export const ESCALA_UI = 1 / 140;

export const PRESETS_APARIENCIA = {
  aluminio: {
    nombre: 'Aluminio', preset: 'aluminio', texturaChasis: 'granallado', escalaTextura: 5,
    relieveChasis: 0.008, colorChasis: '#cdd1d6', metalicidad: 0.82, rugosidad: 0.34,
    reflejo: 1.28, reflejoPlaca: 0.55, texturaTeclas: 'pbt', colorTecla: '#ecebe6',
    rugosidadTecla: 0.58, colorAcento: '#d85c32', colorPerilla: '#e7e8ea',
    moleteado: 'punteado', colorHalo: '#ff8a24', intensidadHalo: 0.95,
    contrasteNegros: 0x1e2024, estudio: 'estudio', exposicion: 1.06,
  },
  grafito: {
    nombre: 'Grafito', preset: 'grafito', texturaChasis: 'granallado', escalaTextura: 6,
    relieveChasis: 0.009, colorChasis: '#34383f', metalicidad: 0.84, rugosidad: 0.32,
    reflejo: 1.35, reflejoPlaca: 0.48, texturaTeclas: 'pbt', colorTecla: '#26282e',
    rugosidadTecla: 0.54, colorAcento: '#e05d30', colorPerilla: '#4a4f59',
    moleteado: 'punteado', colorHalo: '#ff8a24', intensidadHalo: 1.1,
    contrasteNegros: 0x14161a, estudio: 'contraste', exposicion: 1.12,
  },
  cepillado: {
    nombre: 'Cepillado', preset: 'cepillado', texturaChasis: 'cepillado', escalaTextura: 4,
    relieveChasis: 0.012, colorChasis: '#c4c9d0', metalicidad: 0.88, rugosidad: 0.27,
    reflejo: 1.42, reflejoPlaca: 0.58, texturaTeclas: 'pbt', colorTecla: '#f2f2ee',
    rugosidadTecla: 0.52, colorAcento: '#1c1d22', colorPerilla: '#d6dade',
    moleteado: 'estriado', colorHalo: '#56c2ff', intensidadHalo: 0.72,
    contrasteNegros: 0x181a1f, estudio: 'contraste', exposicion: 1.04,
  },
  pbt: {
    nombre: 'PBT Blanco', preset: 'pbt', texturaChasis: 'pbt', escalaTextura: 6,
    relieveChasis: 0.006, colorChasis: '#f1f0ec', metalicidad: 0.05, rugosidad: 0.44,
    reflejo: 0.95, reflejoPlaca: 0.4, texturaTeclas: 'pbt', colorTecla: '#fafaf7',
    rugosidadTecla: 0.48, colorAcento: '#1a1a1e', colorPerilla: '#f6f6f3',
    moleteado: 'punteado', colorHalo: '#ff9c38', intensidadHalo: 0.25,
    contrasteNegros: 0x1a1a1d, estudio: 'calido', exposicion: 1.02,
  },
};

export const APARIENCIA_DEFECTO = {
  ...PRESETS_APARIENCIA.aluminio,
  fondo: '#ffffff',
  grosorCaja: 0.42,
  distanciaCamara: 1.18,
  flotar: 0.55,
  fpsReposo: 28,
  dprMax: 2,
};

export function uiA3D(px, py, anchoPx, altoPx, escala = ESCALA_UI) {
  return { x: (px - anchoPx / 2) * escala, z: (py - altoPx / 2) * escala };
}

const CACHE_MATS = new WeakMap();
const CACHE_ENTORNOS = new WeakMap();

function crearMaterialesChasis(THREE, tex) {
  const sup = tex.superficies.granallado;
  return {
    plasticoChasis: new THREE.MeshStandardMaterial({
      color: 0xcdd1d6, roughness: 0.34, metalness: 0.82,
      bumpMap: sup.bump, bumpScale: 0.008, roughnessMap: sup.roughness, envMapIntensity: 1.28,
    }),
    ranura: new THREE.MeshStandardMaterial({ color: 0x4b4e54, roughness: 0.65, metalness: 0.35 }),
    puertoOscuro: new THREE.MeshStandardMaterial({ color: 0x181a1e, roughness: 0.52, metalness: 0.25 }),
    metalClaro: new THREE.MeshStandardMaterial({ color: 0xd4d8de, roughness: 0.22, metalness: 0.88, envMapIntensity: 1.35 }),
    tornillo: new THREE.MeshStandardMaterial({ color: 0x767a82, roughness: 0.28, metalness: 0.85, envMapIntensity: 1.2 }),
    goma: new THREE.MeshStandardMaterial({ color: 0x3b3d42, roughness: 0.86, metalness: 0.02 }),
    pata: new THREE.MeshStandardMaterial({ color: 0x3a3c40, roughness: 0.88, metalness: 0.0 }),
    aoCircular: new THREE.MeshBasicMaterial({ map: tex.aoCircular, transparent: true, opacity: 0.9, depthWrite: false }),
    aoRectangular: new THREE.MeshBasicMaterial({ map: tex.aoRectangular, transparent: true, opacity: 0.85, depthWrite: false }),
    haloLed: new THREE.MeshBasicMaterial({
      map: tex.haloLed, color: 0xff8a24, transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }),
  };
}

function crearMaterialesPerilla(THREE, tex) {
  const supChasis = tex.superficies.granallado;
  const supTecla = tex.superficies.pbt;
  return {
    collarPerilla: new THREE.MeshStandardMaterial({ color: 0x26282e, roughness: 0.58, metalness: 0.42 }),
    faldonHero: new THREE.MeshStandardMaterial({
      color: 0xd8dade, roughness: 0.36, metalness: 0.35, bumpMap: supChasis.bump, bumpScale: 0.004, envMapIntensity: 1.1,
    }),
    estriaPerilla: new THREE.MeshStandardMaterial({ color: 0xa4a8b0, roughness: 0.28, metalness: 0.78, envMapIntensity: 1.25 }),
    perillaReposo: new THREE.MeshStandardMaterial({
      color: 0xe7e8ea, roughness: 0.42, metalness: 0.16,
      bumpMap: supTecla.bump, bumpScale: 0.004, roughnessMap: supTecla.roughness, envMapIntensity: 1.05,
    }),
    perillaBordePunteado: new THREE.MeshStandardMaterial({
      color: 0xe7e8ea, map: tex.moleteado.map, bumpMap: tex.moleteado.bump,
      bumpScale: 0.018, roughness: 0.48, metalness: 0.12, envMapIntensity: 0.95,
    }),
    perillaActiva: new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.28, metalness: 0.18, envMapIntensity: 0.8 }),
    marcaReposo: new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.48, metalness: 0.0, envMapIntensity: 0.38 }),
    marcaActiva: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25, metalness: 0.05 }),
  };
}

function crearMaterialesTeclasYPantalla(THREE, tex) {
  const sup = tex.superficies.pbt;
  return {
    zocaloBoton: new THREE.MeshStandardMaterial({ color: 0x202226, roughness: 0.65, metalness: 0.18 }),
    botonReposo: new THREE.MeshStandardMaterial({
      color: 0xecebe6, roughness: 0.56, metalness: 0.03, bumpMap: sup.bump, bumpScale: 0.004, roughnessMap: sup.roughness, envMapIntensity: 0.95,
    }),
    botonActivo: new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.34, metalness: 0.04, envMapIntensity: 0.55 }),
    teclaKeycap: new THREE.MeshStandardMaterial({
      color: 0xecebe6, roughness: 0.58, metalness: 0.02, bumpMap: sup.bump, bumpScale: 0.005, roughnessMap: sup.roughness, envMapIntensity: 0.92,
    }),
    teclaKeycapOn: new THREE.MeshStandardMaterial({ color: 0xd8d7d0, roughness: 0.52, metalness: 0.02, bumpMap: sup.bump, bumpScale: 0.005, envMapIntensity: 0.85 }),
    teclaAcento: new THREE.MeshStandardMaterial({
      color: 0xd85c32, roughness: 0.52, metalness: 0.04, bumpMap: sup.bump, bumpScale: 0.005, roughnessMap: sup.roughness, envMapIntensity: 0.98,
    }),
    teclaAcentoOn: new THREE.MeshStandardMaterial({ color: 0xb84824, roughness: 0.46, metalness: 0.04, bumpMap: sup.bump, bumpScale: 0.005, envMapIntensity: 0.85 }),
    faderCap: new THREE.MeshStandardMaterial({ color: 0x23252a, roughness: 0.38, metalness: 0.14, bumpMap: sup.bump, bumpScale: 0.003, envMapIntensity: 1.0 }),
    faderCapActivo: new THREE.MeshStandardMaterial({ color: 0xd85c32, roughness: 0.36, metalness: 0.1, envMapIntensity: 1.0 }),
    rielFader: new THREE.MeshStandardMaterial({ color: 0x16171a, roughness: 0.72, metalness: 0.1 }),
    camaTeclado: new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.62, envMapIntensity: 0.4 }),
    teclaBlanca: new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.42, metalness: 0.02, bumpMap: sup.bump, bumpScale: 0.003, envMapIntensity: 0.95 }),
    teclaBlancaOn: new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.32, envMapIntensity: 0.5 }),
    teclaNegra: new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.32, metalness: 0.05, envMapIntensity: 0.68 }),
    teclaNegraOn: new THREE.MeshStandardMaterial({ color: 0x5a5e68, roughness: 0.32 }),
    marcoPantalla: new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.42, metalness: 0.35, envMapIntensity: 0.85 }),
    vidrioPantalla: new THREE.MeshStandardMaterial({
      color: 0xffffff, roughness: 0.08, metalness: 0.15, transparent: true, opacity: 0.14, envMapIntensity: 1.4, depthWrite: false,
    }),
  };
}

export function obtenerMateriales(THREE) {
  let m = CACHE_MATS.get(THREE);
  if (m) return m;
  const tex = obtenerTexturas3D(THREE);
  m = {
    ...crearMaterialesChasis(THREE, tex),
    ...crearMaterialesPerilla(THREE, tex),
    ...crearMaterialesTeclasYPantalla(THREE, tex),
  };
  CACHE_MATS.set(THREE, m);
  return m;
}

function aplicarChasisYPerilla(m, ap, supChasis, supTecla) {
  const r = ap.rugosidad ?? APARIENCIA_DEFECTO.rugosidad;
  const met = ap.metalicidad ?? APARIENCIA_DEFECTO.metalicidad;
  const e = ap.reflejo ?? APARIENCIA_DEFECTO.reflejo;
  const relieve = ap.relieveChasis ?? APARIENCIA_DEFECTO.relieveChasis;
  const rTecla = ap.rugosidadTecla ?? APARIENCIA_DEFECTO.rugosidadTecla;

  m.plasticoChasis.color.set(ap.colorChasis ?? APARIENCIA_DEFECTO.colorChasis);
  m.plasticoChasis.roughness = r;
  m.plasticoChasis.metalness = met;
  m.plasticoChasis.bumpMap = supChasis.bump;
  m.plasticoChasis.roughnessMap = supChasis.roughness;
  m.plasticoChasis.bumpScale = relieve;
  m.plasticoChasis.envMapIntensity = e;
  m.plasticoChasis.needsUpdate = true;

  m.metalClaro.envMapIntensity = e * 1.05;
  m.tornillo.envMapIntensity = e * 0.95;

  m.perillaReposo.color.set(ap.colorPerilla ?? APARIENCIA_DEFECTO.colorPerilla);
  m.perillaReposo.roughness = Math.max(0.12, rTecla * 0.72);
  m.perillaReposo.metalness = met > 0.5 ? 0.18 : 0.06;
  m.perillaReposo.bumpMap = supTecla.bump;
  m.perillaReposo.roughnessMap = supTecla.roughness;
  m.perillaReposo.envMapIntensity = e * 0.85;
  m.perillaReposo.needsUpdate = true;

  m.perillaBordePunteado.color.set(ap.colorPerilla ?? APARIENCIA_DEFECTO.colorPerilla);
  m.perillaBordePunteado.roughness = Math.max(0.18, rTecla * 0.82);
  m.perillaBordePunteado.envMapIntensity = e * 0.78;
  m.perillaBordePunteado.needsUpdate = true;
}

function aplicarTeclasYHalo(m, ap, supTecla) {
  const e = ap.reflejo ?? APARIENCIA_DEFECTO.reflejo;
  const relieve = ap.relieveChasis ?? APARIENCIA_DEFECTO.relieveChasis;
  const rTecla = ap.rugosidadTecla ?? APARIENCIA_DEFECTO.rugosidadTecla;

  for (const matTecla of [m.teclaKeycap, m.botonReposo]) {
    matTecla.color.set(ap.colorTecla ?? APARIENCIA_DEFECTO.colorTecla);
    matTecla.roughness = rTecla;
    matTecla.bumpMap = supTecla.bump;
    matTecla.roughnessMap = supTecla.roughness;
    matTecla.bumpScale = Math.max(0.002, relieve * 0.65);
    matTecla.envMapIntensity = e * 0.72;
    matTecla.needsUpdate = true;
  }
  m.teclaKeycapOn.color.set(ap.colorTecla ?? APARIENCIA_DEFECTO.colorTecla).multiplyScalar(0.9);
  m.teclaKeycapOn.roughness = Math.max(0.15, rTecla - 0.06);

  m.teclaAcento.color.set(ap.colorAcento ?? APARIENCIA_DEFECTO.colorAcento);
  m.teclaAcento.roughness = Math.max(0.18, rTecla * 0.9);
  m.teclaAcento.bumpMap = supTecla.bump;
  m.teclaAcento.roughnessMap = supTecla.roughness;
  m.teclaAcento.envMapIntensity = e * 0.78;
  m.teclaAcento.needsUpdate = true;
  m.teclaAcentoOn.color.set(ap.colorAcento ?? APARIENCIA_DEFECTO.colorAcento).multiplyScalar(0.84);
  m.faderCapActivo.color.set(ap.colorAcento ?? APARIENCIA_DEFECTO.colorAcento);

  m.teclaBlanca.color.set(ap.colorTecla ?? APARIENCIA_DEFECTO.colorTecla);
  m.teclaBlanca.roughness = Math.max(0.16, rTecla * 0.75);
  m.teclaBlanca.envMapIntensity = e * 0.8;

  const halo = Math.max(0, ap.intensidadHalo ?? APARIENCIA_DEFECTO.intensidadHalo);
  m.haloLed.color.set(ap.colorHalo ?? APARIENCIA_DEFECTO.colorHalo);
  m.haloLed.opacity = Math.min(1, halo);
  m.haloLed.visible = halo > 0.01;
}

export function aplicarAparienciaMateriales(THREE, ap, placaMat) {
  const m = obtenerMateriales(THREE);
  const tex = obtenerTexturas3D(THREE);
  const supChasis = tex.superficies[ap.texturaChasis] ?? tex.superficies.granallado;
  const supTecla = tex.superficies[ap.texturaTeclas] ?? tex.superficies.pbt;
  ajustarEscalaTextura(supChasis, ap.escalaTextura ?? APARIENCIA_DEFECTO.escalaTextura);

  aplicarChasisYPerilla(m, ap, supChasis, supTecla);
  aplicarTeclasYHalo(m, ap, supTecla);

  const negro = ap.contrasteNegros ?? APARIENCIA_DEFECTO.contrasteNegros;
  for (const mat of [m.perillaActiva, m.botonActivo, m.teclaNegra, m.marcaReposo, m.teclaBlancaOn, m.camaTeclado, m.marcoPantalla]) {
    mat.color.setHex(negro);
  }
  if (placaMat) {
    const e = ap.reflejo ?? APARIENCIA_DEFECTO.reflejo;
    placaMat.envMapIntensity = (ap.reflejoPlaca ?? APARIENCIA_DEFECTO.reflejoPlaca) * (e / 1.28);
  }
}

function crearTexturaSoftbox(THREE, colorCentro, colorBorde) {
  const cv = crearCanvas2d(128, 128);
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 64);
  g.addColorStop(0, colorCentro);
  g.addColorStop(0.55, colorCentro);
  g.addColorStop(1, colorBorde);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const PALETAS_ESTUDIO = {
  estudio: { fondo: 0x8d919a, arriba: '#ffffff', izq: '#f6f8fc', der: '#dce2ec', contra: '#e7ebf4', banderaOscura: 0x202228, suelo: 0x42454c },
  contraste: { fondo: 0x525660, arriba: '#ffffff', izq: '#ffffff', der: '#c4d0e6', contra: '#eef2fa', banderaOscura: 0x0e1014, suelo: 0x22242a },
  calido: { fondo: 0x9b968e, arriba: '#fff8ef', izq: '#fff2e2', der: '#e4e8f2', contra: '#f6efe4', banderaOscura: 0x302c28, suelo: 0x4d4944 },
};

export function crearEntornoEstudio(THREE, renderer, preset = 'estudio') {
  let porRenderer = CACHE_ENTORNOS.get(renderer);
  if (!porRenderer) {
    porRenderer = new Map();
    CACHE_ENTORNOS.set(renderer, porRenderer);
  }
  const clave = PALETAS_ESTUDIO[preset] ? preset : 'estudio';
  if (porRenderer.has(clave)) return porRenderer.get(clave);

  const pal = PALETAS_ESTUDIO[clave];
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(pal.fondo);

  const softbox = (w, h, color, x, y, z, rx = 0, ry = 0) => {
    const tex = crearTexturaSoftbox(THREE, color, 'rgba(120,124,132,0)');
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide }));
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, 0);
    envScene.add(mesh);
  };
  const bandera = (w, h, d, color, x, y, z) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color }));
    mesh.position.set(x, y, z);
    envScene.add(mesh);
  };

  softbox(22, 9, pal.arriba, 0, 10, 4.5, Math.PI / 2, 0);
  softbox(18, 6, pal.contra, 0, 8.5, -7.2, Math.PI / 2.4, 0);
  softbox(16, 9, pal.izq, -11.5, 4.5, 1.5, 0, Math.PI / 2);
  softbox(14, 7.5, pal.der, 11.5, 3.8, -1.2, 0, -Math.PI / 2);
  bandera(0.3, 8, 6.5, pal.banderaOscura, -10.2, 2.2, -7.2);
  bandera(0.3, 8, 6.5, pal.banderaOscura, 10.2, 2.2, 6.8);
  bandera(22, 0.3, 22, pal.suelo, 0, -7.2, 0);

  const rt = pmrem.fromScene(envScene, 0.035);
  pmrem.dispose();
  porRenderer.set(clave, rt.texture);
  return rt.texture;
}
