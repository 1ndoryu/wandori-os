/**
 * Controles 3D reutilizables: perillas torneadas, faders, botones moldeados y pantallas planas.
 */

import { crearCanvas2d } from '../../adapters/dom3d.mjs';
import { ESCALA_UI, obtenerMateriales } from './materiales-3d.mjs';

function formaRectRedondeado(THREE, w, h, r) {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  const cr = Math.min(r, hw, hh);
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

function crearCuerpoPerilla(THREE, rotor, mats, id, radio, altura) {
  const rTop = radio * 0.9;
  const rCh = radio * 0.96;
  const rBase = radio * 1.01;
  const perfil = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(rBase, 0),
    new THREE.Vector2(rBase, altura * 0.14),
    new THREE.Vector2(rCh, altura * 0.84),
    new THREE.Vector2(rTop + (rCh - rTop) * 0.5, altura * 0.96),
    new THREE.Vector2(rTop, altura),
    new THREE.Vector2(0, altura),
  ];
  const cuerpo = new THREE.Mesh(new THREE.LatheGeometry(perfil, 26), mats.perillaReposo);
  cuerpo.castShadow = true;
  cuerpo.receiveShadow = true;
  cuerpo.userData = { tipo: 'perilla', id };
  rotor.add(cuerpo);
  return cuerpo;
}

function crearEstriasPerilla(THREE, rotor, mats, radio, altura, numEstrias) {
  const instEstrias = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.006, altura * 0.64, 0.005),
    mats.estriaPerilla,
    numEstrias
  );
  const dummy = new THREE.Object3D();
  for (let i = 0; i < numEstrias; i++) {
    const a = (i / numEstrias) * Math.PI * 2;
    dummy.position.set(Math.sin(a) * radio * 0.985, altura * 0.48, Math.cos(a) * radio * 0.985);
    dummy.rotation.set(0, a, 0);
    dummy.updateMatrix();
    instEstrias.setMatrixAt(i, dummy.matrix);
  }
  instEstrias.instanceMatrix.needsUpdate = true;
  rotor.add(instEstrias);
}

function crearFaldonPerilla(THREE, rotor, mats, radio) {
  const faldon = new THREE.Mesh(new THREE.CylinderGeometry(radio * 1.04, radio * 1.08, 0.046, 26), mats.faldonHero);
  faldon.position.y = 0.023;
  rotor.add(faldon);
}

export function crearPerilla3D(THREE, spec) {
  const {
    id,
    etiqueta,
    x,
    z,
    yBase = 0.003,
    diametroPx = 46,
    escala = ESCALA_UI,
    valor = 0.5,
    hero = false,
  } = spec;

  const mats = obtenerMateriales(THREE);
  const radio = (diametroPx / 2) * escala;
  const altura = hero ? 0.235 : diametroPx <= 30 ? 0.125 : diametroPx <= 38 ? 0.15 : 0.185;

  const grupo = new THREE.Group();
  grupo.position.set(x, yBase, z);
  grupo.userData = { tipo: 'perilla', id, etiqueta };

  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(radio * 1.07, radio * 1.12, 0.018, 22),
    mats.collarPerilla
  );
  collar.position.y = 0.007;
  collar.receiveShadow = true;
  grupo.add(collar);

  const rotor = new THREE.Group();
  rotor.position.y = 0.014;
  grupo.add(rotor);

  const cuerpo = crearCuerpoPerilla(THREE, rotor, mats, id, radio, altura);
  crearEstriasPerilla(THREE, rotor, mats, radio, altura, hero ? 24 : diametroPx <= 30 ? 14 : 18);
  if (hero) crearFaldonPerilla(THREE, rotor, mats, radio);

  const largoMarca = radio * 0.58;
  const marca = new THREE.Mesh(
    new THREE.BoxGeometry(hero ? 0.024 : diametroPx <= 30 ? 0.015 : 0.019, 0.013, largoMarca),
    mats.marcaReposo
  );
  marca.position.set(0, altura + 0.002, -(radio * 0.3 + largoMarca / 2));
  marca.userData = { tipo: 'perilla', id };
  rotor.add(marca);

  let valorActual = valor;
  const aplicarAngulo = (v) => {
    valorActual = Math.max(0, Math.min(1, v));
    const grados = -135 + valorActual * 270;
    rotor.rotation.y = (-grados * Math.PI) / 180;
  };
  aplicarAngulo(valor);

  return {
    id,
    grupo,
    rotor,
    setValor: aplicarAngulo,
    getValor: () => valorActual,
    setActivo: (activo) => {
      cuerpo.material = activo ? mats.perillaActiva : mats.perillaReposo;
      marca.material = activo ? mats.marcaActiva : mats.marcaReposo;
    },
  };
}

export function crearFader3D(THREE, spec) {
  const {
    id,
    x,
    z,
    yBase = 0.003,
    altoPx = 62,
    anchoPx = 10,
    escala = ESCALA_UI,
    valor = 0.5,
    fino = false,
  } = spec;

  const mats = obtenerMateriales(THREE);
  const largo = altoPx * escala;
  const wCap = (fino ? Math.max(8, anchoPx) : Math.max(13, anchoPx)) * escala;
  const dCap = (fino ? 8 : 11) * escala;
  const hCap = fino ? 0.055 : 0.075;

  const grupo = new THREE.Group();
  grupo.position.set(x, yBase, z);

  const riel = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.004, largo), mats.rielFader);
  riel.position.y = 0.002;
  grupo.add(riel);

  const cursor = new THREE.Group();
  grupo.add(cursor);

  const cap = new THREE.Mesh(new THREE.BoxGeometry(wCap, hCap, dCap), mats.botonReposo);
  cap.position.y = hCap / 2 + 0.003;
  cap.castShadow = !fino;
  cap.receiveShadow = true;
  cap.userData = { tipo: 'fader', id };
  cursor.add(cap);

  const recorrido = Math.max(0.04, largo - dCap * 1.1);
  let valorActual = valor;
  const aplicarPos = (v) => {
    valorActual = Math.max(0, Math.min(1, v));
    cursor.position.z = (0.5 - valorActual) * recorrido;
  };
  aplicarPos(valor);

  return {
    id,
    grupo,
    setValor: aplicarPos,
    getValor: () => valorActual,
    setActivo: (activo) => {
      cap.material = activo ? mats.botonActivo : mats.botonReposo;
    },
  };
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

function crearCapaBoton(THREE, mats, opciones) {
  const { w, d, bisel, altura, activo, tipo, id } = opciones;
  const shapeCap = formaRectRedondeado(THREE, w - bisel * 2, d - bisel * 2, 0.014);
  const geoCap = new THREE.ExtrudeGeometry(shapeCap, {
    depth: altura,
    bevelEnabled: true,
    bevelThickness: bisel,
    bevelSize: bisel,
    bevelSegments: 1,
    curveSegments: 3,
  });
  geoCap.rotateX(Math.PI / 2);
  geoCap.translate(0, -bisel, 0);
  const cuerpoCap = new THREE.Mesh(geoCap, activo ? mats.botonActivo : mats.botonReposo);
  cuerpoCap.receiveShadow = true;
  cuerpoCap.userData = { tipo, id };
  return cuerpoCap;
}

export function crearBoton3D(THREE, spec) {
  const {
    id,
    texto = '',
    x,
    z,
    yBase = 0.003,
    anchoPx,
    altoPx,
    altura = 0.052,
    escala = ESCALA_UI,
    activo = false,
    tipo = 'boton',
    fuentePx = 24,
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

  const bisel = Math.min(0.011, w * 0.09, d * 0.14);
  const cuerpoCap = crearCapaBoton(THREE, mats, { w, d, bisel, altura, activo, tipo, id });
  pivoteTecla.add(cuerpoCap);

  const matTxtReposo = new THREE.MeshStandardMaterial({ map: pintarEtiquetaBoton(THREE, texto, anchoPx, altoPx, fuentePx, false), transparent: true, roughness: 0.56, envMapIntensity: 0.4 });
  const matTxtActivo = new THREE.MeshStandardMaterial({ map: pintarEtiquetaBoton(THREE, texto, anchoPx, altoPx, fuentePx, true), transparent: true, roughness: 0.4, envMapIntensity: 0.25 });

  const planoTxt = new THREE.Mesh(
    new THREE.PlaneGeometry(Math.max(0.04, w - bisel * 2.2), Math.max(0.04, d - bisel * 2.2)),
    activo ? matTxtActivo : matTxtReposo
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
    id,
    grupo,
    tecla: pivoteTecla,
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

export function crearPantalla3D(THREE, spec) {
  const { xCentro, zCentro, anchoPx, altoPx, yBase = 0.003, escala = ESCALA_UI, lienzo } = spec;
  const mats = obtenerMateriales(THREE);
  const W = anchoPx * escala;
  const D = altoPx * escala;
  const grupo = new THREE.Group();
  grupo.position.set(xCentro, yBase, zCentro);

  const marco = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.014, D + 0.014), mats.marcoPantalla);
  marco.rotation.x = -Math.PI / 2;
  marco.position.y = 0.0012;
  grupo.add(marco);

  const textura = new THREE.CanvasTexture(lienzo);
  textura.colorSpace = THREE.SRGBColorSpace;
  textura.generateMipmaps = false;
  textura.minFilter = THREE.LinearFilter;
  textura.magFilter = THREE.LinearFilter;

  const pantalla = new THREE.Mesh(
    new THREE.PlaneGeometry(W, D),
    new THREE.MeshStandardMaterial({ map: textura, roughness: 0.5, metalness: 0.0, envMapIntensity: 0.38 })
  );
  pantalla.rotation.x = -Math.PI / 2;
  pantalla.position.y = 0.0025;
  grupo.add(pantalla);

  return {
    grupo,
    textura,
    actualizar: () => {
      textura.needsUpdate = true;
    },
  };
}
