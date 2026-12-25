/**
 * Teclado físico 3D de piano (C2 a C6) de perfil delgado para los VST de Wandorius.
 */

import { ESCALA_UI, obtenerMateriales } from './materiales-3d.mjs';

function crearTeclasBlancas(ctx) {
  const { THREE, grupo, mats, teclas, blancasMidi, geoBlanca, W, D, anchoBlanca } = ctx;
  blancasMidi.forEach((midi, i) => {
    const pivote = new THREE.Group();
    pivote.position.set(-W / 2 + (i + 0.5) * anchoBlanca, 0.003, -D / 2 + 0.006);
    const malla = new THREE.Mesh(geoBlanca, mats.teclaBlanca);
    malla.receiveShadow = true;
    malla.userData = { tipo: 'tecla', midi };
    pivote.add(malla);
    grupo.add(pivote);
    teclas.set(midi, { pivote, malla, negra: false, objetivo: 0 });
  });
}

function crearTeclasNegras(ctx) {
  const { THREE, grupo, mats, teclas, blancasMidi, NEGRAS, W, D, anchoBlanca } = ctx;
  const anchoNegra = anchoBlanca * 0.64;
  const largoNegra = D * 0.6;
  const geoNegra = new THREE.BoxGeometry(anchoNegra, 0.04, largoNegra);
  geoNegra.translate(0, 0.02, largoNegra / 2);
  for (let m = 36; m <= 84; m++) {
    if (!NEGRAS.has(m % 12)) continue;
    const idxPrev = blancasMidi.indexOf(m - 1);
    if (idxPrev < 0) continue;
    const pivote = new THREE.Group();
    pivote.position.set(-W / 2 + (idxPrev + 1.0) * anchoBlanca, 0.014, -D / 2 + 0.006);
    const malla = new THREE.Mesh(geoNegra, mats.teclaNegra);
    malla.castShadow = true;
    malla.userData = { tipo: 'tecla', midi: m };
    pivote.add(malla);
    grupo.add(pivote);
    teclas.set(m, { pivote, malla, negra: true, objetivo: 0 });
  }
}

function avanzarTeclado(teclas, dt) {
  const k = Math.min(1, dt * 22);
  for (const [, t] of teclas) {
    const ang = t.objetivo * (t.negra ? 0.055 : 0.04);
    if (Math.abs(ang - t.pivote.rotation.x) > 0.0005) {
      t.pivote.rotation.x += (ang - t.pivote.rotation.x) * k;
    }
  }
}

export function crearTeclado3D(THREE, spec) {
  const { xCentro, zCentro, anchoPx, altoPx, yBase = 0.003, escala = ESCALA_UI } = spec;
  const mats = obtenerMateriales(THREE);
  const W = anchoPx * escala;
  const D = altoPx * escala;
  const grupo = new THREE.Group();
  grupo.position.set(xCentro, yBase, zCentro);

  const cama = new THREE.Mesh(new THREE.BoxGeometry(W + 0.014, 0.004, D + 0.014), mats.camaTeclado);
  cama.position.y = 0.001;
  grupo.add(cama);

  const NEGRAS = new Set([1, 3, 6, 8, 10]);
  const blancasMidi = [];
  for (let m = 36; m <= 84; m++) {
    if (!NEGRAS.has(m % 12)) blancasMidi.push(m);
  }

  const anchoBlanca = W / blancasMidi.length;
  const teclas = new Map();

  const geoBlanca = new THREE.BoxGeometry(anchoBlanca * 0.92, 0.022, D * 0.97);
  geoBlanca.translate(0, 0.011, D * 0.485);

  const teclasCtx = { THREE, grupo, mats, teclas, blancasMidi, NEGRAS, W, D, anchoBlanca };
  crearTeclasBlancas({ ...teclasCtx, geoBlanca });
  crearTeclasNegras(teclasCtx);

  return {
    grupo,
    setNota: (midi, activa) => {
      const t = teclas.get(midi);
      if (!t) return;
      t.objetivo = activa ? 1 : 0;
      t.malla.material = activa
        ? t.negra ? mats.teclaNegraOn : mats.teclaBlancaOn
        : t.negra ? mats.teclaNegra : mats.teclaBlanca;
    },
    limpiar: () => {
      for (const [, t] of teclas) {
        t.objetivo = 0;
        t.malla.material = t.negra ? mats.teclaNegra : mats.teclaBlanca;
      }
    },
    tick: (dt) => avanzarTeclado(teclas, dt),
  };
}
