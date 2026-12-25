/**
 * Banco ligero de audio precargado por tecla (C2–C6) para los VST 3D de Wandorius.
 *
 * [por que] No replica el motor DSP completo en JS: precarga en memoria un buffer compacto
 * (o una muestra .ogg/.mp3 real si se pasa `urlMuestra`) por cada VST y lo transpone por
 * `playbackRate` en cada tecla MIDI, pasando por una reverb estéreo liviana compartida.
 * Coste: ~0 KB extra en disco y latencia instantánea al pulsar cualquier tecla 3D.
 */

const MIDI_BASE = 60; // C4 de referencia para transposición limpia en todo el rango C2–C6

/** Genera un impulso estéreo corto de reverb (1.4 s) para dar aire musical sin coste de CPU. */
function crearImpulsoReverb(ctx) {
  const sr = ctx.sampleRate;
  const largo = Math.floor(sr * 1.45);
  const buf = ctx.createBuffer(2, largo, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < largo; i++) {
      const env = Math.pow(1 - i / largo, 2.8);
      d[i] = (Math.random() * 2 - 1) * env * 0.42;
    }
  }
  return buf;
}

/**
 * Precarga un buffer de 1.8 s con textura granular cristalina para GRAMO (C4 = 261.63 Hz).
 * Combina micro-granos armónicos ligeramente desafinados con envolvente gaussiana suave.
 */
function sintetizarBufferGramo(ctx) {
  const sr = ctx.sampleRate;
  const dur = 1.8;
  const n = Math.floor(sr * dur);
  const buf = ctx.createBuffer(2, n, sr);
  const L = buf.getChannelData(0);
  const R = buf.getChannelData(1);
  const f0 = 261.6256; // C4

  // 18 micro-granos superpuestos (fundamental, quinta, octava y novena brillante)
  const razones = [1, 1, 1.5, 2, 2.005, 1.004, 0.996, 3, 2.25];
  for (let g = 0; g < 22; g++) {
    const inicio = Math.floor((g / 22) * n * 0.72);
    const largo = Math.floor(sr * (0.22 + (g % 4) * 0.08));
    const razon = razones[g % razones.length];
    const freq = f0 * razon * (1 + ((g % 5) - 2) * 0.0022);
    const pan = ((g % 2 === 0 ? 1 : -1) * (0.25 + (g % 4) * 0.16));
    const gL = Math.cos(((pan + 1) * Math.PI) / 4);
    const gR = Math.sin(((pan + 1) * Math.PI) / 4);
    const peso = razon > 2 ? 0.14 : 0.24;

    for (let i = 0; i < largo && inicio + i < n; i++) {
      const u = i / largo;
      const win = 0.5 * (1 - Math.cos(2 * Math.PI * u)); // ventana Hann sin clics
      const t = i / sr;
      const s = (Math.sin(2 * Math.PI * freq * t) + 0.35 * Math.sin(2 * Math.PI * freq * 2 * t)) * win * peso;
      L[inicio + i] += s * gL;
      R[inicio + i] += s * gR;
    }
  }
  // Envolvente global limpia de salida
  for (let i = 0; i < n; i++) {
    const fadeIn = Math.min(1, i / (sr * 0.015));
    const fadeOut = Math.min(1, (n - i) / (sr * 0.35));
    const k = fadeIn * fadeOut * 0.55;
    L[i] = Math.tanh(L[i] * k);
    R[i] = Math.tanh(R[i] * k);
  }
  return buf;
}

/**
 * Precarga un buffer de 2.2 s con timbre aditivo cálido tipo coro/pad para REPLICA (C4 = 261.63 Hz).
 * Emula la riqueza armónica y el unísono estéreo estilo Endomorph sin DSP pesado en tiempo real.
 */
function sintetizarBufferReplica(ctx) {
  const sr = ctx.sampleRate;
  const dur = 2.2;
  const n = Math.floor(sr * dur);
  const buf = ctx.createBuffer(2, n, sr);
  const L = buf.getChannelData(0);
  const R = buf.getChannelData(1);
  const f0 = 261.6256;

  // 5 voces unísono desafinadas con armónicos aditivos suavizados (1..7)
  const desafines = [-0.0085, -0.0038, 0, 0.0041, 0.0088];
  const paneos = [-0.75, -0.35, 0, 0.35, 0.75];
  const armonicos = [1.0, 0.52, 0.34, 0.21, 0.13, 0.08, 0.04];

  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const atk = Math.min(1, t / 0.045);
    const dec = 0.58 + 0.42 * Math.exp(-t * 1.4);
    const rel = Math.min(1, (dur - t) / 0.55);
    const env = atk * dec * rel;
    const vib = 1 + 0.0028 * Math.sin(2 * Math.PI * 4.8 * t) * Math.min(1, t / 0.35);

    let sL = 0;
    let sR = 0;
    for (let v = 0; v < desafines.length; v++) {
      const f = f0 * (1 + desafines[v]) * vib;
      let val = 0;
      for (let h = 0; h < armonicos.length; h++) {
        // Los armónicos altos decaen antes (morph de timbre tipo Replica)
        const brillo = Math.exp(-t * h * 0.32);
        val += Math.sin(2 * Math.PI * f * (h + 1) * t + v * 1.1) * armonicos[h] * brillo;
      }
      const p = paneos[v];
      sL += val * (0.5 - p * 0.4);
      sR += val * (0.5 + p * 0.4);
    }
    L[i] = Math.tanh(sL * env * 0.14);
    R[i] = Math.tanh(sR * env * 0.14);
  }
  return buf;
}

/**
 * Crea el reproductor precargado de Wandorius.
 * Soporta muestras externas opcionales vía `cargarMuestra(slug, url)` o usa las precargadas.
 */
export function crearBancoAudio() {
  let ctx = null;
  let master = null;
  let reverb = null;
  const buffers = new Map();
  let silenciado = false;

  function asegurarCtx() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.85;

      const dry = ctx.createGain();
      dry.gain.value = 0.82;
      const wet = ctx.createGain();
      wet.gain.value = 0.28;

      reverb = ctx.createConvolver();
      reverb.buffer = crearImpulsoReverb(ctx);

      master.connect(dry);
      master.connect(reverb);
      reverb.connect(wet);
      dry.connect(ctx.destination);
      wet.connect(ctx.destination);

      // Precarga inmediata en RAM (~20 ms) para Gramo y Replica
      buffers.set('gramo', sintetizarBufferGramo(ctx));
      buffers.set('replica', sintetizarBufferReplica(ctx));
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  /** Permite sustituir el buffer precargado por una muestra real .ogg/.mp3 exportada del VST. */
  async function cargarMuestra(slug, url) {
    const ac = asegurarCtx();
    if (!ac) return false;
    const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
    const arr = await res.arrayBuffer();
    const buf = await ac.decodeAudioData(arr);
    buffers.set(slug, buf);
    return true;
  }

  /** Dispara la nota MIDI de un VST con transposición limpia y control de velocidad. */
  function tocarNota(slug, midi, velocidad = 0.85) {
    if (silenciado) return;
    const ac = asegurarCtx();
    if (!ac) return;
    const buf = buffers.get(slug) || buffers.get('gramo');
    if (!buf) return;

    const src = ac.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = Math.pow(2, (midi - MIDI_BASE) / 12);

    const gain = ac.createGain();
    const ahora = ac.currentTime;
    const v = Math.max(0.08, Math.min(1, velocidad)) * 0.45;
    gain.gain.setValueAtTime(0.001, ahora);
    gain.gain.linearRampToValueAtTime(v, ahora + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, ahora + Math.min(2.1, buf.duration / src.playbackRate.value + 0.15));

    src.connect(gain);
    gain.connect(master);
    src.start(ahora);
    src.stop(ahora + Math.min(2.3, buf.duration / Math.max(0.25, src.playbackRate.value) + 0.2));
  }

  return {
    precargar: () => asegurarCtx(),
    cargarMuestra,
    tocarNota,
    setSilenciado: (s) => { silenciado = !!s; },
    isSilenciado: () => silenciado,
  };
}
