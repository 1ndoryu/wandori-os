/**
 * Controles 3D rotativos y deslizantes: perillas torneadas (con halo LED y moleteado
 * configurable) y faders ergonómicos. Re-exporta botones, keycaps y pantallas.
 */

import { ESCALA_UI, obtenerMateriales } from './materiales-3d.mjs';
import { agregarAoRectangular, crearBoton3D, crearPantalla3D, crearTeclaKeycap3D } from './controles-extra-3d.mjs';

export { crearBoton3D, crearPantalla3D, crearTeclaKeycap3D };

function agregarAoCircular(THREE, grupo, mats, radio, y = 0.0008) {
  const ao = new THREE.Mesh(new THREE.PlaneGeometry(radio * 2.55, radio * 2.55), mats.aoCircular);
  ao.rotation.x = -Math.PI / 2;
  ao.position.y = y;
  grupo.add(ao);
}

function crearCuerpoPerilla(THREE, rotor, mats, id, radio, altura, segmentos) {
  const rTop = radio * 0.91;
  const rCh = radio * 0.98;
  const perfil = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(radio * 0.96, 0),
    new THREE.Vector2(radio, altura * 0.08),
    new THREE.Vector2(rCh, altura * 0.85),
    new THREE.Vector2(rTop + (rCh - rTop) * 0.55, altura * 0.94),
    new THREE.Vector2(rTop, altura),
    new THREE.Vector2(0, altura),
  ];
  const geo = new THREE.LatheGeometry(perfil, segmentos);
  geo.computeVertexNormals();
  const cuerpo = new THREE.Mesh(geo, mats.perillaReposo);
  cuerpo.castShadow = true;
  cuerpo.receiveShadow = true;
  cuerpo.userData = { tipo: 'perilla', id };
  rotor.add(cuerpo);
  return cuerpo;
}

function crearEstriasPerilla(THREE, rotor, mats, radio, altura, numEstrias, id) {
  const instEstrias = new THREE.InstancedMesh(
    new THREE.BoxGeometry(Math.max(0.006, radio * 0.045), altura * 0.72, Math.max(0.006, radio * 0.045)),
    mats.estriaPerilla,
    numEstrias,
  );
  const dummy = new THREE.Object3D();
  for (let i = 0; i < numEstrias; i++) {
    const a = (i / numEstrias) * Math.PI * 2;
    dummy.position.set(Math.sin(a) * radio * 0.99, altura * 0.46, Math.cos(a) * radio * 0.99);
    dummy.rotation.set(0, a, 0);
    dummy.updateMatrix();
    instEstrias.setMatrixAt(i, dummy.matrix);
  }
  instEstrias.instanceMatrix.needsUpdate = true;
  instEstrias.userData = { tipo: 'perilla', id };
  rotor.add(instEstrias);
  return instEstrias;
}

function crearBandaPunteada(THREE, rotor, mats, radio, altura, segmentos, id) {
  const geo = new THREE.CylinderGeometry(radio * 0.992, radio * 1.006, altura * 0.76, segmentos, 1, true);
  const banda = new THREE.Mesh(geo, mats.perillaBordePunteado);
  banda.position.y = altura * 0.46;
  banda.receiveShadow = true;
  banda.userData = { tipo: 'perilla', id };
  rotor.add(banda);
  return banda;
}

function agregarBasePerilla(THREE, grupo, mats, radio, segmentos, haloLed) {
  agregarAoCircular(THREE, grupo, mats, radio, 0.0008);
  if (haloLed) {
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(radio * 2.85, radio * 2.85), mats.haloLed);
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.0032;
    grupo.add(halo);
  }
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(radio * 1.04, radio * 1.09, 0.018, segmentos), mats.collarPerilla);
  collar.position.y = 0.007;
  collar.receiveShadow = true;
  grupo.add(collar);
}

export function crearPerilla3D(THREE, spec) {
  const {
    id, etiqueta, x, z, yBase = 0.003, diametroPx = 46, escala = ESCALA_UI,
    valor = 0.5, hero = false, alturaFija = null, haloLed = false, moleteado = 'punteado',
  } = spec;
  const mats = obtenerMateriales(THREE);
  const radio = (diametroPx / 2) * escala;
  const altura = alturaFija ?? (hero ? 0.25 : diametroPx <= 30 ? 0.125 : diametroPx <= 38 ? 0.15 : 0.185);
  const segmentos = hero || diametroPx >= 90 ? 40 : 24;

  const grupo = new THREE.Group();
  grupo.position.set(x, yBase, z);
  grupo.userData = { tipo: 'perilla', id, etiqueta };
  agregarBasePerilla(THREE, grupo, mats, radio, segmentos, haloLed);

  const rotor = new THREE.Group();
  rotor.position.y = 0.016;
  grupo.add(rotor);

  const cuerpo = crearCuerpoPerilla(THREE, rotor, mats, id, radio, altura, segmentos);
  const numEstrias = diametroPx >= 90 ? 36 : hero ? 24 : diametroPx <= 30 ? 14 : 18;
  const estrias = crearEstriasPerilla(THREE, rotor, mats, radio, altura, numEstrias, id);
  const bandaPunteada = hero || diametroPx >= 72 ? crearBandaPunteada(THREE, rotor, mats, radio, altura, segmentos, id) : null;

  const aplicarMoleteado = (modo) => {
    if (modo === 'ninguno') {
      if (bandaPunteada) bandaPunteada.visible = false;
      estrias.visible = false;
      return;
    }
    const esPunteado = modo === 'punteado' && !!bandaPunteada;
    if (bandaPunteada) bandaPunteada.visible = esPunteado;
    estrias.visible = !esPunteado;
  };
  aplicarMoleteado(moleteado);

  if (hero && diametroPx < 90) {
    const faldon = new THREE.Mesh(new THREE.CylinderGeometry(radio * 1.03, radio * 1.06, 0.032, 32), mats.faldonHero);
    faldon.position.y = 0.016;
    rotor.add(faldon);
  }

  const largoMarca = radio * 0.42;
  const marca = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.015, radio * 0.065), 0.012, largoMarca), mats.marcaReposo);
  marca.position.set(0, altura + 0.001, -(radio * 0.42 + largoMarca * 0.35));
  marca.userData = { tipo: 'perilla', id };
  rotor.add(marca);

  let valorActual = valor;
  const aplicarAngulo = (v) => {
    valorActual = Math.max(0, Math.min(1, v));
    rotor.rotation.y = (-(-135 + valorActual * 270) * Math.PI) / 180;
  };
  aplicarAngulo(valor);

  return {
    id, grupo, rotor, setValor: aplicarAngulo, getValor: () => valorActual, setMoleteado: aplicarMoleteado,
    setActivo: (activo) => {
      cuerpo.material = activo ? mats.perillaActiva : mats.perillaReposo;
      marca.material = activo ? mats.marcaActiva : mats.marcaReposo;
    },
  };
}

function crearGeoCapFaderEsculpido(THREE, wCap, hCap, dCap) {
  const s = new THREE.Shape();
  const hw = wCap / 2;
  s.moveTo(-hw, 0);
  s.lineTo(hw, 0);
  s.lineTo(hw * 0.62, hCap);
  s.quadraticCurveTo(0, hCap * 0.72, -hw * 0.62, hCap);
  s.closePath();
  const bisel = Math.min(0.014, dCap * 0.16);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: Math.max(0.02, dCap - bisel * 2),
    bevelEnabled: true, bevelThickness: bisel, bevelSize: bisel, bevelSegments: 2, curveSegments: 6,
  });
  geo.translate(0, 0, -(dCap - bisel * 2) / 2);
  geo.computeVertexNormals();
  return geo;
}

export function crearFader3D(THREE, spec) {
  const {
    id, x, z, yBase = 0.003, altoPx = 62, anchoPx = 10, escala = ESCALA_UI,
    valor = 0.5, fino = false, orientacion = 'vertical',
  } = spec;
  const mats = obtenerMateriales(THREE);
  const esHorizontal = orientacion === 'horizontal';
  const largo = altoPx * escala;
  const wCap = (fino ? Math.max(8, anchoPx) : Math.max(18, anchoPx)) * escala;
  const dCap = (fino ? 8 : 22) * escala;
  const hCap = fino ? 0.055 : 0.17;

  const grupo = new THREE.Group();
  grupo.position.set(x, yBase, z);
  if (!fino) {
    agregarAoRectangular(THREE, grupo, mats, esHorizontal ? largo + 0.08 : wCap + 0.1, esHorizontal ? dCap + 0.1 : largo + 0.08, 0.0008);
  }

  const anchoRiel = fino ? 0.011 : 0.036;
  const riel = new THREE.Mesh(
    esHorizontal ? new THREE.BoxGeometry(largo, 0.006, anchoRiel) : new THREE.BoxGeometry(anchoRiel, 0.006, largo),
    mats.rielFader,
  );
  riel.position.y = 0.002;
  grupo.add(riel);

  const cursor = new THREE.Group();
  grupo.add(cursor);
  const matReposo = fino ? mats.botonReposo : mats.faderCap;
  const matActivo = fino ? mats.botonActivo : mats.faderCapActivo;
  const geoCap = fino ? new THREE.BoxGeometry(wCap, hCap, dCap) : crearGeoCapFaderEsculpido(THREE, esHorizontal ? dCap : wCap, hCap, esHorizontal ? wCap : dCap);
  const cap = new THREE.Mesh(geoCap, matReposo);
  cap.position.y = fino ? hCap / 2 + 0.003 : 0.008;
  cap.castShadow = !fino;
  cap.receiveShadow = true;
  cap.userData = { tipo: 'fader', id };
  cursor.add(cap);

  const recorrido = Math.max(0.04, largo - dCap * 1.15);
  let valorActual = valor;
  const aplicarPos = (v) => {
    valorActual = Math.max(0, Math.min(1, v));
    if (esHorizontal) cursor.position.x = (valorActual - 0.5) * recorrido;
    else cursor.position.z = (0.5 - valorActual) * recorrido;
  };
  aplicarPos(valor);

  return {
    id, orientacion, grupo, setValor: aplicarPos, getValor: () => valorActual,
    setActivo: (activo) => { cap.material = activo ? matActivo : matReposo; },
  };
}
