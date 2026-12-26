/**
 * Escena unificada de la página de inicio de Wandorius (`escena-wandorius-3d.mjs`).
 */

import {
  dprSeguro,
  fijarFondoDocumento,
  medidasVentana,
  observarTamano,
  pestanaOculta,
  suscribirVentana,
} from '../adapters/dom3d.mjs';
import {
  APARIENCIA_DEFECTO,
  aplicarAparienciaMateriales,
  crearEntornoEstudio,
  crearSombraFlotante,
} from './nucleo/base-vst-3d.mjs';

const TECLAS_BAJA = 'zsxdcvgbhnjm,'.split('');
const TECLAS_ALTA = 'q2w3er5t6y7ui'.split('');
const mapaTeclas = {};
TECLAS_BAJA.forEach((k, i) => { mapaTeclas[k] = 48 + i; });
TECLAS_ALTA.forEach((k, i) => { mapaTeclas[k] = 60 + i; });

/** En el OS la escena convive con otras ventanas: solo reacciona si la suya esta activa. */
function ventanaActiva(ctx) {
  const ventana = ctx.raiz?.closest?.('.desktop-window');
  return !ventana || ventana.classList.contains('desktop-window--active');
}

function crearRenderizador(THREE, canvas, ap) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'default' });
  const winInit = medidasVentana(canvas);
  renderer.setPixelRatio(dprSeguro(ap.dprMax));
  /* updateStyle=false: el CSS (100% del escenario) manda en el tamano y asi el
   * lienzo sigue a la ventana del OS al redimensionarla. */
  renderer.setSize(winInit.ancho, winInit.alto, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = ap.exposicion;
  return { renderer, winInit };
}

function crearCamara(THREE, OrbitControls, canvas, winInit) {
  const camera = new THREE.PerspectiveCamera(34, winInit.aspecto, 0.1, 100);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minDistance = 2.0;
  controls.maxDistance = 30;
  controls.maxPolarAngle = Math.PI * 0.86;
  controls.enablePan = false;
  return { camera, controls };
}

function crearLuces(THREE, scene) {
  scene.add(new THREE.HemisphereLight(0xf8faff, 0xb6bac4, 0.72));
  const keyLight = new THREE.DirectionalLight(0xffffff, 1.72);
  keyLight.position.set(5.4, 10.8, 5.6);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 26;
  const d = 5.8;
  keyLight.shadow.camera.left = -d;
  keyLight.shadow.camera.right = d;
  keyLight.shadow.camera.top = d;
  keyLight.shadow.camera.bottom = -d;
  keyLight.shadow.bias = -0.00025;
  keyLight.shadow.normalBias = 0.014;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xeef4ff, 0.85);
  rimLight.position.set(-7.8, 5.2, -6.2);
  scene.add(rimLight);

  /* Luz de relleno suave para abrir las sombras del frontal izquierdo sin lavar el contraste. */
  const relleno = new THREE.DirectionalLight(0xfff9f2, 0.36);
  relleno.position.set(-4.5, 3.0, 7.6);
  scene.add(relleno);
  return { keyLight };
}

function ajustarFrustumSombra(keyLight, vst) {
  if (!keyLight || !vst) return;
  const d = Math.max(2.2, Math.max(vst.W, vst.D) * 0.72);
  keyLight.shadow.camera.left = -d;
  keyLight.shadow.camera.right = d;
  keyLight.shadow.camera.top = d;
  keyLight.shadow.camera.bottom = -d;
  keyLight.shadow.camera.updateProjectionMatrix();
}

function obtenerOInstanciar(ctx, idx) {
  const { THREE, catalogo, ap, pivoteFlotar, instancias } = ctx;
  const meta = catalogo[idx];
  if (instancias.has(meta.slug)) return instancias.get(meta.slug);
  const vst = meta.crearVst(THREE, { grosor: ap.grosorCaja, moleteado: ap.moleteado });
  vst.setDemoActiva?.(false);
  vst.teclado?.limpiar();
  aplicarAparienciaMateriales(THREE, ap, vst.matPlaca);
  vst.setMoleteado?.(ap.moleteado);
  vst.raiz.visible = false;
  pivoteFlotar.add(vst.raiz);
  instancias.set(meta.slug, vst);
  return vst;
}

function encuadreHero(ctx, vst, suave = false) {
  if (!vst) return;
  const { est, camera, controls, ap, canvas } = ctx;
  const { aspecto } = medidasVentana(canvas);
  const factorTam = Math.max(vst.W / 8.0, vst.D / 5.15);
  const k = Math.max(1, 1.48 / aspecto) * ap.distanciaCamara * factorTam;
  controls.minDistance = Math.max(1.8, 3.6 * factorTam);
  controls.maxDistance = Math.max(14, 28 * factorTam);
  const pos = new ctx.THREE.Vector3(0.42 * k, 7.2 * k, 8.0 * k);
  const blanco = new ctx.THREE.Vector3(0, -0.06, 0.08);
  if (!suave) {
    camera.position.copy(pos);
    controls.target.copy(blanco);
    est.encuadrando = 1;
    return;
  }
  /* Transicion suave (0,5 s) a la nueva pose al cambiar de instrumento. */
  est.camInicio = camera.position.clone();
  est.blancoInicio = controls.target.clone();
  est.camDestino = pos;
  est.blancoDestino = blanco;
  est.encuadrando = 0;
}

function mostrar(ctx, nuevoIdx, direccion = 1) {
  const { THREE, catalogo, scene, pivoteFlotar, renderer, alCambiarVst, est, luces } = ctx;
  const n = catalogo.length;
  const siguienteIdx = ((nuevoIdx % n) + n) % n;
  if (est.activo) est.activo.raiz.visible = false;
  est.indice = siguienteIdx;
  est.activo = obtenerOInstanciar(ctx, est.indice);
  est.activo.raiz.visible = true;
  if (!est.sombra) {
    est.sombra = crearSombraFlotante(THREE, est.activo.W, est.activo.D);
    scene.add(est.sombra.plano);
  }
  est.sombra.ajustarTamano(est.activo.W, est.activo.D);
  ajustarFrustumSombra(luces.keyLight, est.activo);

  const primeraVez = !est.mostrado;
  est.mostrado = true;
  est.desplazamientoX = direccion * 2.4;
  est.giroEntrada = direccion * 0.22;
  est.escalaEntrada = 0.92;
  pivoteFlotar.position.x = est.desplazamientoX;
  encuadreHero(ctx, est.activo, !primeraVez);
  renderer.shadowMap.needsUpdate = true;
  alCambiarVst?.(catalogo[est.indice], est.indice, n);
}

function actualizarMouse(ctx, e) {
  const r = ctx.canvas.getBoundingClientRect();
  ctx.mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1;
  ctx.mouse.y = -((e.clientY - r.top) / r.height) * 2 + 1;
  ctx.est.punteroNdc.x = ctx.mouse.x;
  ctx.est.punteroNdc.y = ctx.mouse.y;
}

function despertar(ctx) {
  ctx.est.activoHasta = performance.now() + 850;
}

function dispararTecla(ctx, midi) {
  const { est, catalogo, bancoAudio, renderer } = ctx;
  if (!est.activo) return;
  const slug = catalogo[est.indice].slug;
  est.activo.teclado?.setNota(midi, true);
  bancoAudio?.tocarNota(slug, midi, 0.85);
  despertar(ctx);
  renderer.shadowMap.needsUpdate = true;
  setTimeout(() => {
    est.activo?.teclado?.setNota(midi, false);
    renderer.shadowMap.needsUpdate = true;
  }, 240);
}

function alPulsar(ctx, e) {
  const { est, renderer, camera, controls, raycaster, mouse, catalogo, bancoAudio } = ctx;
  despertar(ctx);
  actualizarMouse(ctx, e);
  if (!est.activo) return;
  raycaster.setFromCamera(mouse, camera);
  const hits = raycaster.intersectObjects(est.activo.raiz.children, true);
  const hit = hits.find((h) => h.object.userData?.tipo);
  if (!hit) {
    est.encuadrando = 1;
    return;
  }
  const { tipo, id, midi } = hit.object.userData;
  if (tipo === 'tecla' && midi !== undefined) {
    dispararTecla(ctx, midi);
    return;
  }
  if (tipo === 'perilla' && est.activo.perillas?.has(id)) {
    iniciarArrastre(ctx, 'perilla', est.activo.perillas.get(id), e);
    return;
  }
  if (tipo === 'fader' && est.activo.faders?.has(id)) {
    iniciarArrastre(ctx, 'fader', est.activo.faders.get(id), e);
    return;
  }
  const ev = est.activo.manejarClick?.(hit);
  if (ev) {
    if (ev.midi !== undefined) bancoAudio?.tocarNota(catalogo[est.indice].slug, ev.midi, 0.8);
    renderer.shadowMap.needsUpdate = true;
  }
  void controls;
}

function iniciarArrastre(ctx, tipo, obj, e) {
  const { est, controls, renderer } = ctx;
  est.encuadrando = 1;
  obj.setActivo(true);
  est.controlArrastrado = { tipo, obj };
  est.ultimoX = e.clientX;
  est.ultimoY = e.clientY;
  controls.enabled = false;
  renderer.shadowMap.needsUpdate = true;
}

function alMoverPuntero(ctx, e) {
  if (!ventanaActiva(ctx)) return;
  const { est, renderer } = ctx;
  actualizarMouse(ctx, e);
  despertar(ctx);
  if (!est.controlArrastrado || !est.activo) return;
  const dx = e.clientX - est.ultimoX;
  const dy = est.ultimoY - e.clientY;
  est.ultimoX = e.clientX;
  est.ultimoY = e.clientY;
  const { tipo, obj } = est.controlArrastrado;
  const delta = tipo === 'fader' && obj.orientacion === 'horizontal' ? dx : dy;
  const nv = obj.getValor() + delta * 0.0055;
  if (tipo === 'perilla') est.activo.fijarPerilla?.(obj.id, nv);
  else est.activo.fijarFader?.(obj.id, nv);
  renderer.shadowMap.needsUpdate = true;
}

function alSoltarPuntero(ctx) {
  const { est, controls } = ctx;
  if (!est.controlArrastrado) return;
  est.controlArrastrado.obj.setActivo(false);
  est.controlArrastrado = null;
  controls.enabled = true;
}

function alPulsarTecla(ctx, e) {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target?.tagName)) return;
  if (!ventanaActiva(ctx)) return;
  if (e.key === 'ArrowRight') {
    mostrar(ctx, ctx.est.indice + 1, 1);
    despertar(ctx);
    return;
  }
  if (e.key === 'ArrowLeft') {
    mostrar(ctx, ctx.est.indice - 1, -1);
    despertar(ctx);
    return;
  }
  const midi = mapaTeclas[e.key.toLowerCase()];
  if (midi !== undefined) dispararTecla(ctx, midi);
}

function alRedimensionar(ctx) {
  const { camera, renderer, est, canvas } = ctx;
  const m = medidasVentana(canvas);
  if (m.ancho < 2 || m.alto < 2) return;
  camera.aspect = m.aspecto;
  camera.updateProjectionMatrix();
  renderer.setSize(m.ancho, m.alto, false);
  encuadreHero(ctx, est.activo);
  est.sucio = true;
}

function animar(ctx, ahora) {
  const { est, renderer, scene, camera, controls, pivoteFlotar, ap } = ctx;
  if (est.destruida) return;
  est.rafId = requestAnimationFrame((t) => animar(ctx, t));
  if (pestanaOculta() || !est.activo) {
    est.ultimoRender = ahora;
    return;
  }
  const interactivo = ahora < est.activoHasta || !!est.controlArrastrado || est.encuadrando < 1
    || Math.abs(est.desplazamientoX) > 0.02 || Math.abs(est.giroEntrada) > 0.002 || Math.abs(est.escalaEntrada - 1) > 0.002;
  const intervaloMin = interactivo ? 16 : Math.round(1000 / Math.max(12, ap.fpsReposo));
  if (est.ultimoRender && ahora - est.ultimoRender < intervaloMin) return;
  const dtReal = est.ultimoRender ? (ahora - est.ultimoRender) / 1000 : 0.016;
  const dt = Math.min(0.05, dtReal);
  est.ultimoRender = ahora;
  est.tiempoSim += dt;
  const t = est.tiempoSim;

  if (dtReal > 0.001) {
    const fpsInst = Math.min(120, 1 / dtReal);
    est.fpsSuave = est.fpsSuave ? est.fpsSuave * 0.85 + fpsInst * 0.15 : fpsInst;
  }

  est.desplazamientoX += (0 - est.desplazamientoX) * Math.min(1, dt * 10);
  pivoteFlotar.position.x = est.desplazamientoX;
  est.giroEntrada += (0 - est.giroEntrada) * Math.min(1, dt * 9);
  est.escalaEntrada += (1 - est.escalaEntrada) * Math.min(1, dt * 12);
  pivoteFlotar.rotation.y = est.giroEntrada;
  pivoteFlotar.scale.setScalar(est.escalaEntrada);

  if (est.encuadrando < 1 && est.camInicio && est.camDestino) {
    est.encuadrando = Math.min(1, est.encuadrando + dt / 0.5);
    const s = est.encuadrando * est.encuadrando * (3 - 2 * est.encuadrando);
    camera.position.lerpVectors(est.camInicio, est.camDestino, s);
    controls.target.lerpVectors(est.blancoInicio, est.blancoDestino, s);
  }
  const ampF = ap.flotar;
  const yFloat = Math.sin(t * 1.15) * 0.12 * ampF;
  pivoteFlotar.position.y += (yFloat - pivoteFlotar.position.y) * Math.min(1, dt * 6);
  const rx = (0.045 * Math.sin(t * 0.82) - est.punteroNdc.y * 0.06) * ampF;
  const rz = (0.038 * Math.cos(t * 0.71) - est.punteroNdc.x * 0.06) * ampF;
  pivoteFlotar.rotation.x += (rx - pivoteFlotar.rotation.x) * Math.min(1, dt * 4);
  pivoteFlotar.rotation.z += (rz - pivoteFlotar.rotation.z) * Math.min(1, dt * 4);

  if (est.sombra) {
    const bw = est.sombra.plano.userData.baseW ?? est.sombra.baseW;
    const bd = est.sombra.plano.userData.baseD ?? est.sombra.baseD;
    const s = 1 - yFloat * 0.25;
    est.sombra.plano.scale.set(bw * s, bd * s, 1);
    est.sombra.plano.position.x = est.desplazamientoX * 0.7;
  }
  est.acumSombra += dt;
  if (est.acumSombra >= 0.16 && (ampF > 0.01 || interactivo)) {
    est.acumSombra = 0;
    renderer.shadowMap.needsUpdate = true;
  }
  est.activo.tick?.(t, dt);
  controls.update();
  renderer.render(scene, camera);
}

function suscribirEntrada(ctx) {
  const { canvas } = ctx;
  const alBajar = (e) => alPulsar(ctx, e);
  const alDobleClic = () => { encuadreHero(ctx, ctx.est.activo, true); despertar(ctx); };
  canvas.addEventListener('pointerdown', alBajar);
  canvas.addEventListener('dblclick', alDobleClic);
  return [
    () => canvas.removeEventListener('pointerdown', alBajar),
    () => canvas.removeEventListener('dblclick', alDobleClic),
    suscribirVentana('pointermove', (e) => alMoverPuntero(ctx, e)),
    suscribirVentana('pointerup', () => alSoltarPuntero(ctx)),
    suscribirVentana('keydown', (e) => alPulsarTecla(ctx, e)),
    suscribirVentana('wheel', () => despertar(ctx), { passive: true }),
    observarTamano(canvas, () => alRedimensionar(ctx)),
  ];
}

function destruir(ctx) {
  const { est, controls, renderer } = ctx;
  est.destruida = true;
  cancelAnimationFrame(est.rafId);
  ctx.limpiarSuscripciones.forEach((fn) => fn());
  controls.dispose();
  renderer.dispose();
}

function crearEstadoEscena() {
  return {
    indice: 0,
    activo: null,
    sombra: null,
    mostrado: false,
    desplazamientoX: 0,
    giroEntrada: 0,
    escalaEntrada: 1,
    encuadrando: 1,
    camInicio: null,
    camDestino: null,
    blancoInicio: null,
    blancoDestino: null,
    sucio: false,
    controlArrastrado: null,
    ultimoX: 0,
    ultimoY: 0,
    punteroNdc: { x: 0, y: 0 },
    activoHasta: performance.now() + 1400,
    ultimoRender: 0,
    tiempoSim: 0,
    acumSombra: 0,
    fpsSuave: 60,
    rafId: 0,
    destruida: false,
  };
}

export function crearEscenaWandorius(THREE, OrbitControls, opciones) {
  const { canvas, catalogo, bancoAudio, apariencia = {}, alCambiarVst, raiz } = opciones;
  const ap = { ...APARIENCIA_DEFECTO, ...apariencia };
  const { renderer, winInit } = crearRenderizador(THREE, canvas, ap);
  const scene = new THREE.Scene();
  scene.environment = crearEntornoEstudio(THREE, renderer, ap.estudio);
  const { camera, controls } = crearCamara(THREE, OrbitControls, canvas, winInit);
  const luces = crearLuces(THREE, scene);
  const pivoteFlotar = new THREE.Group();
  scene.add(pivoteFlotar);
  const est = crearEstadoEscena();
  const ctx = {
    THREE,
    ap,
    scene,
    camera,
    controls,
    renderer,
    luces,
    canvas,
    catalogo,
    bancoAudio,
    alCambiarVst,
    raiz,
    pivoteFlotar,
    instancias: new Map(),
    est,
    raycaster: new THREE.Raycaster(),
    mouse: new THREE.Vector2(),
    limpiarSuscripciones: [],
  };
  mostrar(ctx, 0, 0);
  ctx.limpiarSuscripciones = suscribirEntrada(ctx);
  est.rafId = requestAnimationFrame((t) => animar(ctx, t));

  return {
    siguiente: () => { mostrar(ctx, est.indice + 1, 1); despertar(ctx); },
    anterior: () => { mostrar(ctx, est.indice - 1, -1); despertar(ctx); },
    irA: (i) => { mostrar(ctx, i, i >= est.indice ? 1 : -1); despertar(ctx); },
    actual: () => catalogo[est.indice],
    reencuadrar: () => { encuadreHero(ctx, est.activo, true); despertar(ctx); },
    getApariencia: () => ({ ...ap }),
    getEstadisticas: () => ({
      fps: Math.round(est.fpsSuave),
      llamadas: renderer.info.render.calls,
      triangulos: renderer.info.render.triangles,
    }),
    destruir: () => destruir(ctx),
    setApariencia: (parcial = {}) => {
      Object.assign(ap, parcial);
      if (parcial.fondo) fijarFondoDocumento(ap.fondo);
      if (parcial.exposicion !== undefined) renderer.toneMappingExposure = ap.exposicion;
      if (parcial.estudio) scene.environment = crearEntornoEstudio(THREE, renderer, ap.estudio);
      if (parcial.distanciaCamara !== undefined) encuadreHero(ctx, est.activo);
      for (const [, v] of ctx.instancias) {
        aplicarAparienciaMateriales(THREE, ap, v.matPlaca);
        if (parcial.moleteado) v.setMoleteado?.(ap.moleteado);
      }
      despertar(ctx);
      renderer.shadowMap.needsUpdate = true;
    },
  };
}
