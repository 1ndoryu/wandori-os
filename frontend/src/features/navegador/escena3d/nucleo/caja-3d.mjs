/**
 * Carcasa mecanizada con esquinas redondeadas, bisel suave, detalles industriales y sombra flotante.
 */

import { crearCanvas2d } from '../../adapters/dom3d.mjs';
import { APARIENCIA_DEFECTO, ESCALA_UI, obtenerMateriales } from './materiales-3d.mjs';

function crearFormaRedondeada(THREE, w, d, r) {
  const hw = w / 2;
  const hd = d / 2;
  const cr = Math.max(0, Math.min(r, hw * 0.45, hd * 0.45));
  const shape = new THREE.Shape();
  if (cr <= 0.001) {
    shape.moveTo(-hw, -hd);
    shape.lineTo(hw, -hd);
    shape.lineTo(hw, hd);
    shape.lineTo(-hw, hd);
    shape.closePath();
    return shape;
  }
  shape.moveTo(-hw + cr, -hd);
  shape.lineTo(hw - cr, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + cr);
  shape.lineTo(hw, hd - cr);
  shape.quadraticCurveTo(hw, hd, hw - cr, hd);
  shape.lineTo(-hw + cr, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - cr);
  shape.lineTo(-hw, -hd + cr);
  shape.quadraticCurveTo(-hw, -hd, -hw + cr, -hd);
  return shape;
}

export function construirCajaVst(THREE, opciones) {
  const {
    anchoPx,
    altoPx,
    grosor = APARIENCIA_DEFECTO.grosorCaja,
    escala = ESCALA_UI,
    nombre = 'VST',
    serie = 'WANDORIUS // 01',
    subtituloTrasero = '24-BIT AUDIO ENGINE',
    lienzoFrontal = null,
    placaTransparente = false,
    radioEsquina = 0.12,
    bisel = 0.026,
    segmentosBisel = 3,
    estiloIndustrial = false,
  } = opciones;

  const mats = obtenerMateriales(THREE);
  const W = anchoPx * escala;
  const D = altoPx * escala;
  const H = grosor;
  const raiz = new THREE.Group();
  raiz.name = `vst-${nombre.toLowerCase()}`;

  const chaflan = Math.min(bisel, H * 0.22);
  const shape = crearFormaRedondeada(THREE, W - chaflan * 2, D - chaflan * 2, Math.max(0.02, radioEsquina - chaflan));

  const geoCuerpo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.04, H - chaflan * 2),
    bevelEnabled: true,
    bevelThickness: chaflan,
    bevelSize: chaflan,
    bevelSegments: segmentosBisel,
    curveSegments: 8,
  });
  geoCuerpo.rotateX(Math.PI / 2);
  geoCuerpo.translate(0, -chaflan, 0);
  geoCuerpo.computeVertexNormals();

  const cuerpo = new THREE.Mesh(geoCuerpo, mats.plasticoChasis);
  cuerpo.castShadow = true;
  cuerpo.receiveShadow = true;
  raiz.add(cuerpo);

  const placaY = 0.0022;
  let texturaFrontal = null;
  let matPlaca = null;
  if (lienzoFrontal) {
    const resPlaca = crearPlacaFrontal(THREE, raiz, lienzoFrontal, W, D, placaY, placaTransparente, chaflan);
    texturaFrontal = resPlaca.texturaFrontal;
    matPlaca = resPlaca.matPlaca;
  }

  if (estiloIndustrial) {
    agregarDetallesIndustriales(THREE, raiz, mats, { W, D, H, radioEsquina });
  } else {
    agregarDetallesClasicos(THREE, raiz, mats, { W, D, H });
  }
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
      if (texturaFrontal) texturaFrontal.needsUpdate = true;
    },
  };
}

function crearPlacaFrontal(THREE, raiz, lienzoFrontal, W, D, placaY, transparente, chaflan) {
  const texturaFrontal = new THREE.CanvasTexture(lienzoFrontal);
  texturaFrontal.colorSpace = THREE.SRGBColorSpace;
  texturaFrontal.anisotropy = 8;
  texturaFrontal.minFilter = THREE.LinearMipmapLinearFilter;
  texturaFrontal.magFilter = THREE.LinearFilter;

  const matPlaca = new THREE.MeshStandardMaterial({
    map: texturaFrontal,
    roughness: transparente ? 0.65 : 0.48,
    metalness: 0.0,
    transparent: transparente,
    depthWrite: !transparente,
    envMapIntensity: APARIENCIA_DEFECTO.reflejoPlaca,
  });
  if (!transparente) {
    matPlaca.userData.usaTexturaChasis = false;
  }
  const margen = transparente ? chaflan * 2.1 : Math.max(0.05, chaflan * 2.2);
  const placa = new THREE.Mesh(new THREE.PlaneGeometry(W - margen, D - margen), matPlaca);
  placa.rotation.x = -Math.PI / 2;
  placa.position.y = placaY;
  placa.receiveShadow = true;
  raiz.add(placa);
  return { texturaFrontal, matPlaca };
}

/** Tornillos avellanados en esquinas, gomas laterales y conector magnético pogo (instanciados). */
function agregarDetallesIndustriales(THREE, raiz, mats, { W, D, H, radioEsquina }) {
  const margen = Math.max(0.16, radioEsquina * 0.72);
  const sxPos = W / 2 - margen;
  const szPos = D / 2 - margen;
  const dummy = new THREE.Object3D();

  /* 4 tornillos avellanados en 2 draw calls (cabeza + hexágono interior). */
  const geoCabeza = new THREE.CylinderGeometry(0.044, 0.04, 0.008, 16);
  const geoHex = new THREE.CylinderGeometry(0.02, 0.02, 0.012, 6);
  const instCabeza = new THREE.InstancedMesh(geoCabeza, mats.tornillo, 4);
  const instHex = new THREE.InstancedMesh(geoHex, mats.puertoOscuro, 4);
  let idx = 0;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      dummy.position.set(sx * sxPos, 0.001, sz * szPos);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      instCabeza.setMatrixAt(idx, dummy.matrix);
      dummy.position.y = 0.0015;
      dummy.updateMatrix();
      instHex.setMatrixAt(idx, dummy.matrix);
      idx++;
    }
  }
  instCabeza.instanceMatrix.needsUpdate = true;
  instHex.instanceMatrix.needsUpdate = true;
  raiz.add(instCabeza, instHex);

  /* Frente y trasera: dos pies/almohadillas de goma + puerto magnético de 4 pines. */
  const yCentro = -H * 0.5;
  const geoGoma = new THREE.BoxGeometry(Math.min(0.42, W * 0.14), H * 0.28, 0.02);
  const instGoma = new THREE.InstancedMesh(geoGoma, mats.goma, 4);
  const xGoma = W * 0.3;
  let gIdx = 0;
  for (const sz of [-1, 1]) {
    for (const sx of [-1, 1]) {
      dummy.position.set(sx * xGoma, yCentro, sz * (D / 2 + 0.002));
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      instGoma.setMatrixAt(gIdx++, dummy.matrix);
    }
  }
  instGoma.instanceMatrix.needsUpdate = true;
  raiz.add(instGoma);

  /* Conector pogo magnético frontal con 4 pines metálicos instanciados. */
  const zFrontal = D / 2 + 0.001;
  const marcoPogo = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.095, 0.018), mats.puertoOscuro);
  marcoPogo.position.set(0, yCentro, zFrontal);
  raiz.add(marcoPogo);
  const geoPin = new THREE.CylinderGeometry(0.014, 0.014, 0.022, 10);
  geoPin.rotateX(Math.PI / 2);
  const instPines = new THREE.InstancedMesh(geoPin, mats.metalClaro, 4);
  for (let i = 0; i < 4; i++) {
    dummy.position.set(-0.09 + i * 0.06, yCentro, zFrontal + 0.004);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    instPines.setMatrixAt(i, dummy.matrix);
  }
  instPines.instanceMatrix.needsUpdate = true;
  raiz.add(instPines);
}

function agregarDetallesClasicos(THREE, raiz, mats, { W, D, H }) {
  const geoLinea = new THREE.BoxGeometry(0.01, 0.022, D * 0.8);
  for (const lado of [-1, 1]) {
    const linea = new THREE.Mesh(geoLinea, mats.ranura);
    linea.position.set(lado * (W / 2 - 0.002), -H * 0.5, 0);
    raiz.add(linea);
  }
  if (W < 5.5) return;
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
  bctx.fillStyle = '#c8ccd2';
  bctx.fillRect(0, 0, 512, 320);
  bctx.strokeStyle = '#9aa0a8';
  bctx.lineWidth = 2;
  bctx.strokeRect(24, 24, 464, 272);
  bctx.fillStyle = '#18181b';
  bctx.font = 'bold 14px "Departure Mono", monospace';
  bctx.textAlign = 'center';
  bctx.fillText(serie, 256, 138);
  bctx.fillStyle = '#484b52';
  bctx.font = '10px "Departure Mono", monospace';
  bctx.fillText(`${nombre.toUpperCase()} — ${subtituloTrasero}`, 256, 164);
  bctx.fillText('DESIGNED BY WANDORIUS · WINDOWS VST3 / STANDALONE', 256, 186);

  const texBase = new THREE.CanvasTexture(baseCanvas);
  texBase.colorSpace = THREE.SRGBColorSpace;
  const placaInf = new THREE.Mesh(
    new THREE.PlaneGeometry(Math.max(0.4, W - 0.32), Math.max(0.4, D - 0.32)),
    new THREE.MeshStandardMaterial({ map: texBase, roughness: 0.45, metalness: 0.35 })
  );
  placaInf.rotation.x = Math.PI / 2;
  placaInf.position.y = -H - 0.002;
  raiz.add(placaInf);

  const offsetX = Math.max(0.18, W / 2 - Math.min(0.42, W * 0.16));
  const offsetZ = Math.max(0.18, D / 2 - Math.min(0.42, D * 0.16));
  const geoPata = new THREE.CylinderGeometry(0.12, 0.1, 0.03, 16);
  const instPatas = new THREE.InstancedMesh(geoPata, mats.pata, 4);
  const dummy = new THREE.Object3D();
  let pIdx = 0;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      dummy.position.set(sx * offsetX, -H - 0.013, sz * offsetZ);
      dummy.updateMatrix();
      instPatas.setMatrixAt(pIdx++, dummy.matrix);
    }
  }
  instPatas.instanceMatrix.needsUpdate = true;
  raiz.add(instPatas);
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
  const plano = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  plano.rotation.x = -Math.PI / 2;
  plano.position.y = -1.05;
  const baseW = W * 1.42;
  const baseD = D * 1.48;
  plano.scale.set(baseW, baseD, 1);
  return {
    plano,
    mat,
    baseW,
    baseD,
    ajustarTamano: (nuevoW, nuevoD) => {
      plano.userData.baseW = nuevoW * 1.42;
      plano.userData.baseD = nuevoD * 1.48;
    },
  };
}
