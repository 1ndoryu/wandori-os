/**
 * Teclas mecánicas esculpidas (keycap PBT), botones moldeados y pantallas empotradas con vidrio.
 */

import { crearCanvas2d } from '../../adapters/dom3d.mjs';
import { ESCALA_UI, obtenerMateriales } from './materiales-3d.mjs';

export function formaRectRedondeado(THREE, w, h, r) {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  const cr = Math.min(r, hw * 0.48, hh * 0.48);
  s.moveTo(-hw + cr, -hh);
  s.lineTo(hw - cr, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  s.lineTo(hw, hh - cr);
  s.quadraticCurveTo(hw, hh, hw - cr, hh);
  s.lineTo(-hw + cr, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  s.lineTo(-hw, -hh + cr);
  s.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  return s;
}

export function agregarAoRectangular(THREE, grupo, mats, w, d, y = 0.0008) {
  const ao = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.24, d * 1.24), mats.aoRectangular);
  ao.rotation.x = -Math.PI / 2;
  ao.position.y = y;
  grupo.add(ao);
  return ao;
}

function pintarEtiquetaBoton(THREE, texto, anchoPx, altoPx, fuentePx, inv) {
  const cv = crearCanvas2d(Math.max(96, Math.round(anchoPx * 3)), Math.max(64, Math.round(altoPx * 3)));
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, cv.width, cv.height);
  if (texto) {
    ctx.fillStyle = inv ? '#ffffff' : '#1a1a1d';
    const tamPx = Math.round(fuentePx * 1.08) + 6;
    ctx.font = `bold ${tamPx}px "Departure Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(texto.toUpperCase(), cv.width / 2, cv.height / 2 + 1, cv.width * 0.9);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  return tex;
}

function crearGeoCapRedondeado(THREE, w, d, altura, bisel, radio, segBisel, segCurva) {
  const shapeCap = formaRectRedondeado(THREE, w - bisel * 2, d - bisel * 2, radio);
  const geoCap = new THREE.ExtrudeGeometry(shapeCap, {
    depth: Math.max(0.02, altura),
    bevelEnabled: true,
    bevelThickness: bisel,
    bevelSize: bisel,
    bevelSegments: segBisel,
    curveSegments: segCurva,
  });
  geoCap.rotateX(Math.PI / 2);
  geoCap.translate(0, -bisel, 0);
  geoCap.computeVertexNormals();
  return geoCap;
}

export function crearBoton3D(THREE, spec) {
  const {
    id, texto = '', x, z, yBase = 0.003, anchoPx, altoPx,
    altura = 0.052, escala = ESCALA_UI, activo = false, tipo = 'boton', fuentePx = 24,
  } = spec;
  const mats = obtenerMateriales(THREE);
  const w = anchoPx * escala;
  const d = altoPx * escala;
  const grupo = new THREE.Group();
  grupo.position.set(x, yBase, z);

  const zocalo = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.014, d + 0.02), mats.zocaloBoton);
  zocalo.position.y = 0.005;
  grupo.add(zocalo);

  const pivoteTecla = new THREE.Group();
  grupo.add(pivoteTecla);

  const bisel = Math.min(0.012, w * 0.09, d * 0.14);
  const geoCap = crearGeoCapRedondeado(THREE, w, d, altura, bisel, 0.016, 2, 4);
  const cuerpoCap = new THREE.Mesh(geoCap, activo ? mats.botonActivo : mats.botonReposo);
  cuerpoCap.receiveShadow = true;
  cuerpoCap.userData = { tipo, id };
  pivoteTecla.add(cuerpoCap);

  const matTxtReposo = new THREE.MeshStandardMaterial({
    map: pintarEtiquetaBoton(THREE, texto, anchoPx, altoPx, fuentePx, false),
    transparent: true, depthWrite: false, roughness: 0.56, envMapIntensity: 0.4,
  });
  const matTxtActivo = new THREE.MeshStandardMaterial({
    map: pintarEtiquetaBoton(THREE, texto, anchoPx, altoPx, fuentePx, true),
    transparent: true, depthWrite: false, roughness: 0.4, envMapIntensity: 0.25,
  });
  const planoTxt = new THREE.Mesh(
    new THREE.PlaneGeometry(Math.max(0.04, w - bisel * 2.2), Math.max(0.04, d - bisel * 2.2)),
    activo ? matTxtActivo : matTxtReposo,
  );
  planoTxt.rotation.x = -Math.PI / 2;
  planoTxt.position.y = 0.002;
  planoTxt.userData = { tipo, id };
  pivoteTecla.add(planoTxt);

  const yReposo = altura * 0.92;
  const yPulsado = altura * 0.48;
  let estadoActivo = activo;
  let yObjetivo = activo ? yPulsado : yReposo;
  pivoteTecla.position.y = yObjetivo;

  return {
    id, grupo, tecla: pivoteTecla,
    setActivo: (on) => {
      estadoActivo = !!on;
      cuerpoCap.material = estadoActivo ? mats.botonActivo : mats.botonReposo;
      planoTxt.material = estadoActivo ? matTxtActivo : matTxtReposo;
      yObjetivo = estadoActivo ? yPulsado : yReposo;
    },
    isActivo: () => estadoActivo,
    tick: (dt) => {
      const diff = yObjetivo - pivoteTecla.position.y;
      if (Math.abs(diff) > 0.0004) pivoteTecla.position.y += diff * Math.min(1, dt * 18);
    },
  };
}

function agregarLeyendaKeycap(THREE, pivote, cfg) {
  const { texto, anchoPx, altoPx, w, d, bisel, acento, id, midi } = cfg;
  if (!texto) return;
  const matTxt = new THREE.MeshStandardMaterial({
    map: pintarEtiquetaBoton(THREE, texto, anchoPx, altoPx, 28, acento),
    transparent: true, depthWrite: false, roughness: 0.6, envMapIntensity: 0.25,
  });
  const planoTxt = new THREE.Mesh(
    new THREE.PlaneGeometry(Math.max(0.08, w - bisel * 2.5), Math.max(0.08, d - bisel * 2.5)),
    matTxt,
  );
  planoTxt.rotation.x = -Math.PI / 2;
  planoTxt.position.y = 0.002;
  planoTxt.userData = { tipo: 'tecla', id, midi };
  pivote.add(planoTxt);
}

/** Tecla mecánica táctil esculpida estilo PBT: cavidad oscura, AO 2D y recorrido elástico. */
export function crearTeclaKeycap3D(THREE, spec) {
  const {
    id, texto = '', midi = 60, x, z, yBase = 0.003,
    anchoPx = 76, altoPx = 76, altura = 0.145, escala = ESCALA_UI, acento = false,
  } = spec;
  const mats = obtenerMateriales(THREE);
  const w = anchoPx * escala;
  const d = altoPx * escala;
  const grupo = new THREE.Group();
  grupo.position.set(x, yBase, z);

  agregarAoRectangular(THREE, grupo, mats, w + 0.06, d + 0.06, 0.0009);
  const zocalo = new THREE.Mesh(new THREE.BoxGeometry(w + 0.044, 0.016, d + 0.044), mats.zocaloBoton);
  zocalo.position.y = 0.006;
  zocalo.receiveShadow = true;
  grupo.add(zocalo);

  const pivote = new THREE.Group();
  grupo.add(pivote);

  const bisel = Math.min(0.032, w * 0.1, d * 0.1);
  const radio = Math.min(0.06, w * 0.16, d * 0.16);
  const geoCap = crearGeoCapRedondeado(THREE, w, d, Math.max(0.04, altura - bisel * 2), bisel, radio, 3, 6);
  const matReposo = acento ? mats.teclaAcento : mats.teclaKeycap;
  const matPulsado = acento ? mats.teclaAcentoOn : mats.teclaKeycapOn;
  const cap = new THREE.Mesh(geoCap, matReposo);
  cap.castShadow = true;
  cap.receiveShadow = true;
  cap.userData = { tipo: 'tecla', id, midi };
  pivote.add(cap);

  agregarLeyendaKeycap(THREE, pivote, { texto, anchoPx, altoPx, w, d, bisel, acento, id, midi });

  const yReposo = altura;
  const yPulsado = altura * 0.56;
  let yObjetivo = yReposo;
  pivote.position.y = yReposo;

  return {
    id, midi, grupo,
    setPulsada: (on) => {
      cap.material = on ? matPulsado : matReposo;
      yObjetivo = on ? yPulsado : yReposo;
    },
    tick: (dt) => {
      const diff = yObjetivo - pivote.position.y;
      if (Math.abs(diff) > 0.0004) pivote.position.y += diff * Math.min(1, dt * 24);
    },
  };
}

export function crearPantalla3D(THREE, spec) {
  const { xCentro, zCentro, anchoPx, altoPx, yBase = 0.003, escala = ESCALA_UI, lienzo, vidrio = false } = spec;
  const mats = obtenerMateriales(THREE);
  const W = anchoPx * escala;
  const D = altoPx * escala;
  const grupo = new THREE.Group();
  grupo.position.set(xCentro, yBase, zCentro);

  if (vidrio) agregarAoRectangular(THREE, grupo, mats, W + 0.08, D + 0.08, 0.0008);

  const marco = new THREE.Mesh(
    vidrio ? new THREE.BoxGeometry(W + 0.055, 0.018, D + 0.055) : new THREE.PlaneGeometry(W + 0.014, D + 0.014),
    mats.marcoPantalla,
  );
  if (vidrio) {
    marco.position.y = 0.007;
    marco.receiveShadow = true;
  } else {
    marco.rotation.x = -Math.PI / 2;
    marco.position.y = 0.0012;
  }
  grupo.add(marco);

  const textura = new THREE.CanvasTexture(lienzo);
  textura.colorSpace = THREE.SRGBColorSpace;
  textura.generateMipmaps = false;
  textura.minFilter = THREE.LinearFilter;
  textura.magFilter = THREE.LinearFilter;

  const pantalla = new THREE.Mesh(
    new THREE.PlaneGeometry(W, D),
    new THREE.MeshStandardMaterial({ map: textura, roughness: vidrio ? 0.28 : 0.5, metalness: 0.0, envMapIntensity: vidrio ? 0.55 : 0.38 }),
  );
  pantalla.rotation.x = -Math.PI / 2;
  pantalla.position.y = vidrio ? 0.0168 : 0.0025;
  grupo.add(pantalla);

  if (vidrio) {
    const capaVidrio = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.018, D + 0.018), mats.vidrioPantalla);
    capaVidrio.rotation.x = -Math.PI / 2;
    capaVidrio.position.y = 0.0185;
    grupo.add(capaVidrio);
  }
  return { grupo, textura, actualizar: () => { textura.needsUpdate = true; } };
}
