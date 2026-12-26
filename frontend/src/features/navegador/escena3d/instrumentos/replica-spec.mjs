/**
 * Especificación visual, serigrafía y pantallas de REPLICA (1120×820).
 */

export const ANCHO = 1120;
/* Sin teclado visual: el alto termina tras la última sección (~672). */
export const ALTO = 700;
export const DPR = 2;
export const TINTA = '#1a1a1d';

export const PERILLAS_REPLICA = [
  { id: 'mix_tabla', etiqueta: 'MIX', px: 212, py: 216, tam: 28, valor: 0.45 },
  { id: 'lfo_tabla', etiqueta: 'LFO', px: 248, py: 216, tam: 24, valor: 0.28 },
  { id: 'timbre_fase', etiqueta: 'PHASE', px: 284, py: 216, tam: 24, valor: 0.5 },

  { id: 'trem_hz', etiqueta: 'T.HZ', px: 424, py: 126, tam: 22, valor: 0.42 },
  { id: 'vel_ataque', etiqueta: 'ATK.V', px: 468, py: 126, tam: 22, valor: 0.25 },
  { id: 'vel_liberacion', etiqueta: 'REL.V', px: 512, py: 126, tam: 22, valor: 0.3 },
  { id: 'vel_brillo', etiqueta: 'BRI.V', px: 556, py: 126, tam: 22, valor: 0.48 },
  { id: 'vel_amp', etiqueta: 'VEL', px: 600, py: 126, tam: 22, valor: 0.62 },

  { id: 'trem_prof', etiqueta: 'TREM', px: 382, py: 204, tam: 32, valor: 0.18 },
  { id: 'ataque_s', etiqueta: 'ATK', px: 428, py: 204, tam: 32, valor: 0.14 },
  { id: 'decaimiento_s', etiqueta: 'DEC', px: 474, py: 204, tam: 32, valor: 0.48 },
  { id: 'sostenido', etiqueta: 'SUS', px: 520, py: 204, tam: 32, valor: 0.78 },
  { id: 'liberacion_s', etiqueta: 'REL', px: 566, py: 204, tam: 32, valor: 0.65 },
  { id: 'brillo_s', etiqueta: 'MORPH', px: 612, py: 204, tam: 32, valor: 0.44 },

  { id: 'grit', etiqueta: 'GRIT', px: 944, py: 102, tam: 22, valor: 0.22 },
  { id: 'mezcla_cuadrada', etiqueta: 'SQR', px: 944, py: 146, tam: 22, valor: 0.3 },
  { id: 'vibrato_cents', etiqueta: 'VIB', px: 944, py: 190, tam: 22, valor: 0.36 },
  { id: 'vibrato_hz', etiqueta: 'RATE', px: 944, py: 234, tam: 22, valor: 0.52 },
  { id: 'lfo_pitch_cents', etiqueta: 'L.AMT', px: 1006, py: 112, tam: 22, valor: 0.2 },
  { id: 'lfo_pitch_hz', etiqueta: 'L.HZ', px: 1054, py: 112, tam: 22, valor: 0.44 },
  { id: 'porta_s', etiqueta: 'PORTA', px: 1030, py: 168, tam: 22, valor: 0.18 },
  { id: 'vib_retardo_s', etiqueta: 'TIME', px: 1006, py: 224, tam: 22, valor: 0.32 },
  { id: 'vel_pitch', etiqueta: 'P.VEL', px: 1054, py: 224, tam: 22, valor: 0.15 },

  { id: 'filtro_att', etiqueta: 'ATT', px: 68, py: 326, tam: 28, valor: 0.15 },
  { id: 'filtro_dec', etiqueta: 'DEC', px: 110, py: 326, tam: 28, valor: 0.42 },
  { id: 'filtro_amt', etiqueta: 'AMT', px: 152, py: 326, tam: 28, valor: 0.58 },
  { id: 'lfo_flt_in', etiqueta: 'LFO', px: 214, py: 326, tam: 28, valor: 0.28 },
  { id: 'filtro_kb', etiqueta: 'KB.T', px: 256, py: 326, tam: 28, valor: 0.4 },
  { id: 'filtro_w', etiqueta: 'WIDTH', px: 298, py: 326, tam: 28, valor: 0.46 },
  { id: 'filtro_hz', etiqueta: 'FREQ', px: 346, py: 324, tam: 38, valor: 0.62 },
  { id: 'filtro_res', etiqueta: 'RES', px: 394, py: 326, tam: 28, valor: 0.36 },
  { id: 'filtro_ofs', etiqueta: 'OFS', px: 436, py: 326, tam: 28, valor: 0.5 },
  { id: 'vel_filtro', etiqueta: 'VEL', px: 478, py: 326, tam: 28, valor: 0.3 },
  { id: 'directo', etiqueta: 'DIR', px: 520, py: 326, tam: 28, valor: 0.2 },

  { id: 'unison_voces', etiqueta: 'VOICES', px: 866, py: 334, tam: 32, valor: 0.85 },
  { id: 'rasgueo_s', etiqueta: 'STRUM', px: 1044, py: 314, tam: 26, valor: 0.22 },
  { id: 'unison_blur', etiqueta: 'BLUR', px: 1044, py: 364, tam: 26, valor: 0.35 },

  { id: 'phaser_mix', etiqueta: 'AMT', px: 84, py: 440, tam: 34, valor: 0.48 },
  { id: 'phaser_w', etiqueta: 'WIDTH', px: 138, py: 440, tam: 34, valor: 0.55 },
  { id: 'phaser_ofs', etiqueta: 'OFS', px: 192, py: 440, tam: 28, valor: 0.42 },
  { id: 'phaser_hz', etiqueta: 'SPEED', px: 242, py: 440, tam: 28, valor: 0.38 },
  { id: 'phaser_kb', etiqueta: 'KB.T', px: 292, py: 440, tam: 28, valor: 0.5 },
  { id: 'phaser_lw', etiqueta: 'LFO W', px: 238, py: 494, tam: 24, valor: 0.34 },
  { id: 'phaser_lo', etiqueta: 'LFO O', px: 292, py: 494, tam: 24, valor: 0.5 },

  { id: 'harm_mix', etiqueta: 'AMT', px: 474, py: 440, tam: 34, valor: 0.52 },
  { id: 'harm_w', etiqueta: 'WIDTH', px: 534, py: 440, tam: 34, valor: 0.64 },
  { id: 'harm_str', etiqueta: 'STR', px: 594, py: 440, tam: 28, valor: 0.46 },
  { id: 'harm_lfo', etiqueta: 'LFO', px: 564, py: 494, tam: 24, valor: 0.3 },
  { id: 'vel_harm', etiqueta: 'VEL', px: 616, py: 494, tam: 24, valor: 0.4 },

  { id: 'lfo_atk', etiqueta: 'ATK', px: 768, py: 442, tam: 28, valor: 0.25 },
  { id: 'lfo_hz', etiqueta: 'RATE', px: 822, py: 442, tam: 28, valor: 0.44 },
  { id: 'lfo_vib', etiqueta: 'VIB', px: 876, py: 442, tam: 28, valor: 0.3 },
  { id: 'lfo_trem', etiqueta: 'TREM', px: 930, py: 442, tam: 30, valor: 0.35 },
  { id: 'lfo_flt', etiqueta: 'FILTER', px: 986, py: 442, tam: 30, valor: 0.5 },

  { id: 'coro_mix', etiqueta: 'MIX', px: 82, py: 604, tam: 42, hero: true, valor: 0.45 },
  { id: 'coro_hz', etiqueta: 'RATE', px: 138, py: 608, tam: 28, valor: 0.32 },
  { id: 'coro_prof', etiqueta: 'DEPTH', px: 184, py: 608, tam: 28, valor: 0.52 },
  { id: 'coro_ms', etiqueta: 'TIME', px: 230, py: 608, tam: 28, valor: 0.4 },

  { id: 'delay_ms', etiqueta: 'TIME', px: 326, py: 606, tam: 34, valor: 0.46 },
  { id: 'delay_fb', etiqueta: 'FB', px: 382, py: 608, tam: 28, valor: 0.42 },
  { id: 'delay_mix', etiqueta: 'MIX', px: 444, py: 604, tam: 44, hero: true, valor: 0.38 },

  { id: 'rev_mix', etiqueta: 'MIX', px: 556, py: 604, tam: 46, hero: true, valor: 0.76 },
  { id: 'rev_t60', etiqueta: 'T60', px: 618, py: 604, tam: 46, hero: true, valor: 0.64 },
  { id: 'rev_damp', etiqueta: 'DAMP', px: 676, py: 608, tam: 28, valor: 0.36 },
  { id: 'rev_pre', etiqueta: 'PRE', px: 722, py: 608, tam: 28, valor: 0.55 },
  { id: 'rev_mod_ms', etiqueta: 'MOD A', px: 768, py: 608, tam: 28, valor: 0.28 },
  { id: 'rev_mod_hz', etiqueta: 'MOD R', px: 814, py: 608, tam: 28, valor: 0.34 },
  { id: 'rev_sala', etiqueta: 'ROOM', px: 860, py: 608, tam: 28, valor: 0.82 },

  { id: 'comp_amt', etiqueta: 'AMT', px: 966, py: 606, tam: 34, valor: 0.54 },
  { id: 'comp_mix', etiqueta: 'MIX', px: 1028, py: 608, tam: 28, valor: 0.85 },
];

function franjaVertical(c, x, y, h, titulo, estadoOn = null) {
  c.strokeStyle = '#c4c4c8';
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(x + 20, y);
  c.lineTo(x + 20, y + h);
  c.stroke();

  c.save();
  c.translate(x + 10, y + (estadoOn !== null ? h * 0.36 : h * 0.5));
  c.rotate(-Math.PI / 2);
  c.fillStyle = TINTA;
  c.font = 'bold 9.5px "Departure Mono", monospace';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(titulo.toUpperCase(), 0, 0);
  c.restore();

  if (estadoOn !== null) {
    const bx = x + 3.5;
    const by = y + h - 30;
    c.fillStyle = estadoOn ? TINTA : '#ffffff';
    c.fillRect(bx, by, 13, 24);
    c.strokeStyle = TINTA;
    c.lineWidth = 1;
    c.strokeRect(bx, by, 13, 24);
    c.save();
    c.translate(bx + 6.5, by + 12);
    c.rotate(-Math.PI / 2);
    c.fillStyle = estadoOn ? '#ffffff' : TINTA;
    c.font = 'bold 7.5px "Departure Mono", monospace';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(estadoOn ? 'ON' : 'OFF', 0, 0);
    c.restore();
  }
}

export function pintarPlacaReplica(c, tintaLetras = TINTA, blanco = '#ffffff') {
  c.save();
  c.scale(DPR, DPR);
  pintarMarcoReplica(c, blanco);
  pintarFranjasReplica(c);
  pintarEtiquetasReplica(c, tintaLetras);
  c.restore();
}

function pintarMarcoReplica(c, blanco = '#ffffff') {
  c.fillStyle = blanco;
  c.fillRect(0, 0, ANCHO, ALTO);
  c.strokeStyle = TINTA;
  c.lineWidth = 1.6;
  c.strokeRect(1, 1, ANCHO - 2, ALTO - 2);
  c.beginPath();
  c.moveTo(0, 26);
  c.lineTo(ANCHO, 26);
  c.stroke();
  c.fillStyle = TINTA;
  c.font = 'bold 11px "Departure Mono", monospace';
  c.textBaseline = 'middle';
  c.textAlign = 'left';
  c.fillText('REPLICA  //  WANDORIUS  v0.1.0', 16, 13.5);
  c.textAlign = 'right';
  c.fillText('—    ×', ANCHO - 18, 13.5);
  c.strokeStyle = TINTA;
  c.lineWidth = 1.2;
  c.strokeRect(540, 35, 224, 22);
  c.textAlign = 'center';
  c.font = 'bold 10px "Departure Mono", monospace';
  c.fillText('<    ENDOMORPH V6    >', 652, 46.5);
  c.textAlign = 'right';
  c.fillText('48 BANDS · ADDITIVE', ANCHO - 24, 46.5);
  c.strokeStyle = TINTA;
  c.lineWidth = 1.3;
  c.strokeRect(24, 68, 1072, 200);
  c.strokeRect(24, 276, 1072, 250);
  c.strokeRect(24, 534, 1072, 138);
  c.strokeStyle = '#c4c4c8';
  c.lineWidth = 1;
  [314, 836].forEach((dx) => {
    c.beginPath();
    c.moveTo(dx, 68);
    c.lineTo(dx, 268);
    c.stroke();
  });
  c.beginPath();
  c.moveTo(24, 400);
  c.lineTo(1096, 400);
  c.moveTo(816, 276);
  c.lineTo(816, 400);
  c.moveTo(404, 400);
  c.lineTo(404, 526);
  c.moveTo(716, 400);
  c.lineTo(716, 526);
  c.stroke();
  [274, 496, 910].forEach((dx) => {
    c.beginPath();
    c.moveTo(dx, 534);
    c.lineTo(dx, 672);
    c.stroke();
  });
}

function pintarFranjasReplica(c) {
  franjaVertical(c, 24, 68, 200, 'TIMBRE');
  franjaVertical(c, 314, 68, 200, 'AMP');
  franjaVertical(c, 836, 68, 200, 'PITCH');
  franjaVertical(c, 24, 276, 124, 'FILTER', true);
  franjaVertical(c, 816, 276, 124, 'UNISON');
  franjaVertical(c, 24, 400, 126, 'PHASER');
  franjaVertical(c, 404, 400, 126, 'HARMONIZER');
  franjaVertical(c, 716, 400, 126, 'LFO');
  franjaVertical(c, 24, 534, 138, 'CHORUS', true);
  franjaVertical(c, 274, 534, 138, 'DELAY', true);
  franjaVertical(c, 496, 534, 138, 'REVERB', true);
  franjaVertical(c, 910, 534, 138, 'COMP', false);
}

function pintarEtiquetasReplica(c, tintaLetras = TINTA) {
  c.fillStyle = TINTA;
  c.font = 'bold 8.5px "Departure Mono", monospace';
  c.textAlign = 'center';
  c.fillText('LHP', 58, 162);
  c.fillText('SUB', 92, 162);
  c.fillText('EQUALIZER', 206, 162);
  c.fillText('HARMONIC MASK', 120, 256);
  c.fillText('LEVEL', 654, 256);
  c.fillText('BEND  DET', 890, 256);
  c.fillText('WIDTH', 918, 294);
  c.fillText('PITCH', 964, 294);
  c.fillText('PHASE', 941, 386);
  c.fillText('VAR', 987, 386);
  PERILLAS_REPLICA.forEach((p) => {
    const offY = p.hero ? 33 : p.tam >= 32 ? 25 : p.tam >= 26 ? 21 : 18;
    c.fillStyle = tintaLetras;
    c.font = `bold ${p.hero ? 10.5 : p.tam >= 28 ? 9 : 8}px "Departure Mono", monospace`;
    c.fillText(p.etiqueta, p.px, p.py + offY);
  });
}

export function pintarEspectroReplica(c, W, H, estado, t) {
  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, W, H);
  c.strokeStyle = '#d4d4d8';
  c.lineWidth = 1;
  for (let y = 1; y <= 3; y++) {
    c.beginPath();
    c.moveTo(0, (H / 4) * y);
    c.lineTo(W, (H / 4) * y);
    c.stroke();
  }
  const bandas = 30;
  const bw = (W - 14) / bandas;
  const brillo = estado.valores.filtro_hz;
  c.fillStyle = TINTA;
  for (let i = 0; i < bandas; i++) {
    const f = i / bandas;
    const caida = Math.exp(-f * (2.5 - brillo * 1.3));
    const onda = 0.55 + 0.45 * Math.sin(t * (3.1 + (i % 5) * 0.7) + i * 0.6);
    const h = Math.max(4, (H - 16) * caida * onda);
    c.fillRect(7 + i * bw, H - 8 - h, Math.max(2, bw - 2), h);
  }
}

export function pintarFiltroReplica(c, W, H, estado) {
  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, W, H);
  c.strokeStyle = '#c4c4c8';
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(0, H - 38);
  c.lineTo(W, H - 38);
  c.stroke();

  const corte = 50 + estado.valores.filtro_hz * (W - 105);
  const res = estado.valores.filtro_res * 44;
  c.strokeStyle = TINTA;
  c.lineWidth = 2.6;
  c.beginPath();
  c.moveTo(0, 36);
  c.lineTo(corte - 30, 36);
  c.quadraticCurveTo(corte, Math.max(8, 34 - res), corte + 30, H - 46);
  c.lineTo(W, H - 46);
  c.stroke();

  c.lineWidth = 1.8;
  c.beginPath();
  c.moveTo(8, H - 8);
  c.lineTo(52, H - 32);
  c.quadraticCurveTo(130, H - 14, W - 12, H - 8);
  c.stroke();
}
