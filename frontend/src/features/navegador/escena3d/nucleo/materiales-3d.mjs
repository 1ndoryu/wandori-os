/**
 * Materiales compartidos y entorno de estudio procedural para los VST 3D de Wandorius.
 */

export const ESCALA_UI = 1 / 140;

export const APARIENCIA_DEFECTO = {
  fondo: '#ffffff',
  grosorCaja: 0.38,
  reflejo: 1.05,
  rugosidad: 0.19,
  reflejoPlaca: 0.42,
  contrasteNegros: 0x1a1a1d,
  /* Tinta de las letras serigrafiadas bajo las perillas (color CSS). */
  contrasteLetras: '#1a1a1d',
  /* Blanco del VST: tiñe chasis/perillas/botones claros (y la placa vía el instrumento). */
  blancoVst: '#ffffff',
  exposicion: 1.0,
  /* Contraste de escena: >1 sube clave/rim y baja el ambiente (sombras más profundas). */
  contrasteEscena: 1,
  luzAmbiente: 0.78,
  /* 1.05 (antes 1.22): el instrumento llena más el hueco inferior. */
  distanciaCamara: 1.05,
  flotar: 1.0,
  fpsReposo: 28,
  /* Mejora: render mas nitido en pantallas HiDPI (antes 1,25). */
  dprMax: 2,
};

export function uiA3D(px, py, anchoPx, altoPx, escala = ESCALA_UI) {
  return {
    x: (px - anchoPx / 2) * escala,
    z: (py - altoPx / 2) * escala,
  };
}

const CACHE_MATS = new WeakMap();
export function obtenerMateriales(THREE) {
  let m = CACHE_MATS.get(THREE);
  if (m) return m;
  m = {
    plasticoChasis: new THREE.MeshStandardMaterial({ color: 0xf4f4f1, roughness: 0.2, metalness: 0.04, envMapIntensity: 1.05 }),
    ranura: new THREE.MeshStandardMaterial({ color: 0xd0d0cc, roughness: 0.55, metalness: 0.05 }),
    puertoOscuro: new THREE.MeshStandardMaterial({ color: 0x1a1a1d, roughness: 0.5, metalness: 0.25 }),
    metalClaro: new THREE.MeshStandardMaterial({ color: 0xd0d0d5, roughness: 0.22, metalness: 0.82 }),
    pata: new THREE.MeshStandardMaterial({ color: 0x9a9a98, roughness: 0.85, metalness: 0.0 }),
    collarPerilla: new THREE.MeshStandardMaterial({ color: 0xd9d9d5, roughness: 0.35, metalness: 0.02 }),
    faldonHero: new THREE.MeshStandardMaterial({ color: 0xe4e4e0, roughness: 0.26, metalness: 0.03 }),
    estriaPerilla: new THREE.MeshStandardMaterial({ color: 0xe6e6e2, roughness: 0.3, metalness: 0.02 }),
    perillaReposo: new THREE.MeshStandardMaterial({ color: 0xfbfbfa, roughness: 0.17, metalness: 0.04, envMapIntensity: 1.15 }),
    perillaActiva: new THREE.MeshStandardMaterial({ color: 0x1a1a1d, roughness: 0.24, metalness: 0.04, envMapIntensity: 0.65 }),
    marcaReposo: new THREE.MeshStandardMaterial({ color: 0x1a1a1d, roughness: 0.48, metalness: 0.0, envMapIntensity: 0.38 }),
    marcaActiva: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25, metalness: 0.05 }),
    zocaloBoton: new THREE.MeshStandardMaterial({ color: 0xd4d4d2, roughness: 0.62, metalness: 0.02 }),
    botonReposo: new THREE.MeshStandardMaterial({ color: 0xf7f7f5, roughness: 0.19, metalness: 0.04, envMapIntensity: 1.05 }),
    botonActivo: new THREE.MeshStandardMaterial({ color: 0x1a1a1d, roughness: 0.28, metalness: 0.03, envMapIntensity: 0.55 }),
    rielFader: new THREE.MeshStandardMaterial({ color: 0x525258, roughness: 0.6, metalness: 0.0 }),
    camaTeclado: new THREE.MeshStandardMaterial({ color: 0x1a1a1d, roughness: 0.58, envMapIntensity: 0.4 }),
    teclaBlanca: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.17, metalness: 0.03, envMapIntensity: 1.05 }),
    teclaBlancaOn: new THREE.MeshStandardMaterial({ color: 0x1a1a1d, roughness: 0.28, envMapIntensity: 0.5 }),
    teclaNegra: new THREE.MeshStandardMaterial({ color: 0x1a1a1d, roughness: 0.24, metalness: 0.04, envMapIntensity: 0.62 }),
    teclaNegraOn: new THREE.MeshStandardMaterial({ color: 0x5a5a62, roughness: 0.28 }),
    marcoPantalla: new THREE.MeshStandardMaterial({ color: 0x1a1a1d, roughness: 0.56, envMapIntensity: 0.4 }),
  };
  CACHE_MATS.set(THREE, m);
  return m;
}

export function aplicarAparienciaMateriales(THREE, ap, placaMat) {
  const m = obtenerMateriales(THREE);
  const r = ap.rugosidad ?? APARIENCIA_DEFECTO.rugosidad;
  const e = ap.reflejo ?? APARIENCIA_DEFECTO.reflejo;
  const negro = ap.contrasteNegros ?? APARIENCIA_DEFECTO.contrasteNegros;

  m.plasticoChasis.roughness = r + 0.01;
  m.plasticoChasis.envMapIntensity = e;
  m.perillaReposo.roughness = Math.max(0.08, r - 0.02);
  m.perillaReposo.envMapIntensity = e * 1.1;
  m.botonReposo.roughness = r;
  m.botonReposo.envMapIntensity = e;
  m.teclaBlanca.roughness = Math.max(0.08, r - 0.04);
  m.teclaBlanca.envMapIntensity = e * 1.1;

  for (const mat of [m.perillaActiva, m.botonActivo, m.teclaNegra, m.marcaReposo, m.teclaBlancaOn]) {
    mat.color.setHex(negro);
  }
  m.camaTeclado.color.setHex(negro);
  m.marcoPantalla.color.setHex(negro);
  if (ap.blancoVst) {
    const blanco = new THREE.Color(ap.blancoVst);
    m.plasticoChasis.color.copy(blanco);
    m.perillaReposo.color.copy(blanco).offsetHSL(0, 0, 0.02);
    m.botonReposo.color.copy(blanco).offsetHSL(0, 0, 0.01);
    m.collarPerilla.color.copy(blanco).offsetHSL(0, 0, -0.02);
    m.zocaloBoton.color.copy(blanco).offsetHSL(0, 0, -0.03);
    m.estriaPerilla.color.copy(blanco).offsetHSL(0, 0, -0.04);
    m.faldonHero.color.copy(blanco).offsetHSL(0, 0, -0.05);
  }
  if (placaMat && ap.reflejoPlaca !== undefined) {
    placaMat.envMapIntensity = ap.reflejoPlaca;
  }
}

export function crearEntornoEstudio(THREE, renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x7c7c84);

  const caja = (w, h, d, color, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color }));
    m.position.set(x, y, z);
    envScene.add(m);
  };

  caja(20, 0.2, 4.5, 0xffffff, 0, 9.5, 5.2);
  caja(16, 0.2, 4.0, 0xf2f4f8, 0, 9.5, -5.8);
  caja(0.2, 7.5, 14, 0xededf2, -11.5, 4.5, 0);
  caja(0.2, 6.0, 12, 0xd4d8e2, 11.5, 4.0, -1);
  caja(16, 3.5, 0.2, 0xe2e6ee, 0, 4.0, -10.5);
  caja(20, 0.2, 20, 0x35353a, 0, -7, 0);

  const rt = pmrem.fromScene(envScene, 0.03);
  pmrem.dispose();
  return rt.texture;
}
