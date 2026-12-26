/**
 * Carcasa cuadrada arquitectónica (90°), conectividad trasera, chapa base y sombra flotante.
 */

import { crearCanvas2d } from '../../adapters/dom3d.mjs';
import { APARIENCIA_DEFECTO, ESCALA_UI, obtenerMateriales } from './materiales-3d.mjs';

export function construirCajaVst(THREE, opciones) {
  const {
    anchoPx,
    altoPx,
    grosor = APARIENCIA_DEFECTO.grosorCaja,
    escala = ESCALA_UI,
    nombre = 'VST',
    serie = 'WANDORIUS // 01',
    subtituloTrasero = '24-BIT AUDIO ENGINE',
    lienzoFrontal,
  } = opciones;

  const mats = obtenerMateriales(THREE);
  const W = anchoPx * escala;
  const D = altoPx * escala;
  const H = grosor;
  const raiz = new THREE.Group();
  raiz.name = `vst-${nombre.toLowerCase()}`;

  const chaflan = 0.009;
  const hw = W / 2 - chaflan;
  const hd = D / 2 - chaflan;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hd);
  shape.lineTo(hw, -hd);
  shape.lineTo(hw, hd);
  shape.lineTo(-hw, hd);
  shape.closePath();

  const geoCuerpo = new THREE.ExtrudeGeometry(shape, {
    depth: H - chaflan * 2,
    bevelEnabled: true,
    bevelThickness: chaflan,
    bevelSize: chaflan,
    bevelSegments: 1,
  });
  geoCuerpo.rotateX(Math.PI / 2);
  geoCuerpo.translate(0, -chaflan, 0);

  const cuerpo = new THREE.Mesh(geoCuerpo, mats.plasticoChasis);
  cuerpo.castShadow = true;
  cuerpo.receiveShadow = true;
  raiz.add(cuerpo);

  const placaY = 0.003;
  const { texturaFrontal, matPlaca } = crearPlacaFrontal(THREE, raiz, lienzoFrontal, W, D, placaY);

  const geoLinea = new THREE.BoxGeometry(0.01, 0.022, D * 0.8);
  for (const lado of [-1, 1]) {
    const linea = new THREE.Mesh(geoLinea, mats.ranura);
    linea.position.set(lado * (W / 2 - 0.002), -H * 0.5, 0);
    raiz.add(linea);
  }

  agregarPanelTrasero(THREE, raiz, mats, D, H);
  agregarBaseInferior(THREE, raiz, mats, { W, D, H, nombre, serie, subtituloTrasero });

  return {
    raiz,
    W,
    D,
    H,
    placaY,
    matPlaca,
    texturaFrontal,
    actualizarPlaca: () => {
      texturaFrontal.needsUpdate = true;
    },
  };
}

function crearPlacaFrontal(THREE, raiz, lienzoFrontal, W, D, placaY) {
  const texturaFrontal = new THREE.CanvasTexture(lienzoFrontal);
  texturaFrontal.colorSpace = THREE.SRGBColorSpace;
  texturaFrontal.anisotropy = 8;
  texturaFrontal.minFilter = THREE.LinearMipmapLinearFilter;
  texturaFrontal.magFilter = THREE.LinearFilter;
  const matPlaca = new THREE.MeshStandardMaterial({
    map: texturaFrontal,
    roughness: 0.56,
    metalness: 0.0,
    envMapIntensity: APARIENCIA_DEFECTO.reflejoPlaca,
  });
  const placa = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.04, D - 0.04), matPlaca);
  placa.rotation.x = -Math.PI / 2;
  placa.position.y = placaY;
  placa.receiveShadow = true;
  raiz.add(placa);
  return { texturaFrontal, matPlaca };
}

function agregarPanelTrasero(THREE, raiz, mats, D, H) {
  const zTrasero = -D / 2 - 0.001;
  const yPuerto = -H * 0.5;
  const geoAnilloJack = new THREE.CylinderGeometry(0.062, 0.072, 0.028, 16);
  geoAnilloJack.rotateX(Math.PI / 2);
  const geoHuecoJack = new THREE.CylinderGeometry(0.04, 0.04, 0.036, 12);
  geoHuecoJack.rotateX(Math.PI / 2);

  [-2.1, -1.72, -1.24, -0.86].forEach((x) => {
    const anillo = new THREE.Mesh(geoAnilloJack, mats.metalClaro);
    anillo.position.set(x, yPuerto, zTrasero - 0.008);
    raiz.add(anillo);
    const hueco = new THREE.Mesh(geoHuecoJack, mats.puertoOscuro);
    hueco.position.set(x, yPuerto, zTrasero - 0.011);
    raiz.add(hueco);
  });

  const usbMarco = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.076, 0.02), mats.metalClaro);
  usbMarco.position.set(1.5, yPuerto, zTrasero - 0.004);
  raiz.add(usbMarco);
  const usbHueco = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.046, 0.026), mats.puertoOscuro);
  usbHueco.position.set(1.5, yPuerto, zTrasero - 0.007);
  raiz.add(usbHueco);

  const swBase = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.072, 0.018), mats.puertoOscuro);
  swBase.position.set(2.2, yPuerto, zTrasero - 0.004);
  raiz.add(swBase);
  const swPalanca = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.056, 0.048), mats.metalClaro);
  swPalanca.position.set(2.24, yPuerto, zTrasero - 0.02);
  raiz.add(swPalanca);
}

function agregarBaseInferior(THREE, raiz, mats, opciones) {
  const { W, D, H, nombre, serie, subtituloTrasero } = opciones;
  const baseCanvas = crearCanvas2d(512, 320);
  const bctx = baseCanvas.getContext('2d');
  bctx.fillStyle = '#e8e8e4';
  bctx.fillRect(0, 0, 512, 320);
  bctx.strokeStyle = '#c4c4be';
  bctx.lineWidth = 2;
  bctx.strokeRect(24, 24, 464, 272);
  bctx.fillStyle = '#18181b';
  bctx.font = 'bold 14px "Departure Mono", monospace';
  bctx.textAlign = 'center';
  bctx.fillText(serie, 256, 138);
  bctx.fillStyle = '#52525b';
  bctx.font = '10px "Departure Mono", monospace';
  bctx.fillText(`${nombre.toUpperCase()} — ${subtituloTrasero}`, 256, 164);
  bctx.fillText('DESIGNED BY WANDORIUS · WINDOWS VST3 / STANDALONE', 256, 186);

  const texBase = new THREE.CanvasTexture(baseCanvas);
  texBase.colorSpace = THREE.SRGBColorSpace;
  const placaInf = new THREE.Mesh(
    new THREE.PlaneGeometry(W - 0.24, D - 0.24),
    new THREE.MeshStandardMaterial({ map: texBase, roughness: 0.45 })
  );
  placaInf.rotation.x = Math.PI / 2;
  placaInf.position.y = -H - 0.002;
  raiz.add(placaInf);

  const geoPata = new THREE.CylinderGeometry(0.15, 0.13, 0.032, 16);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const pata = new THREE.Mesh(geoPata, mats.pata);
      pata.position.set(sx * (W / 2 - 0.42), -H - 0.014, sz * (D / 2 - 0.42));
      raiz.add(pata);
    }
  }
}

export function crearSombraFlotante(THREE, W, D) {
  const cv = crearCanvas2d(256, 256);
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 18, 128, 128, 118);
  g.addColorStop(0, 'rgba(0,0,0,0.22)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.09)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(cv);
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.9 });
  const plano = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.4, D * 1.48), mat);
  plano.rotation.x = -Math.PI / 2;
  plano.position.y = -1.05;
  return { plano, mat };
}
