/**
 * Especificación visual, serigrafía y pantalla de onda de GRAMO (1120×720).
 */

export const ANCHO = 1120;
/* Sin teclado visual: el alto termina tras las etiquetas de la fila VOZ (~592). */
export const ALTO = 620;
export const DPR = 2;

export const PERILLAS_GRAMO = [
  { id: 'tempo', etiqueta: 'TEMPO', px: 318, py: 388, tam: 34, valor: 0.36, fmt: (v) => (v < 0.04 ? 'Auto' : `${Math.round(20 + v * 280)}`) },
  { id: 'longitud', etiqueta: 'LONGITUD', px: 112, py: 454, tam: 46, valor: 0.24, fmt: (v) => `${Math.round(10 + v * 990)} ms` },
  { id: 'posicion', etiqueta: 'POSICIÓN', px: 256, py: 454, tam: 46, valor: 0.46, fmt: (v) => v.toFixed(2) },
  { id: 'afinacion', etiqueta: 'AFINACIÓN', px: 400, py: 454, tam: 46, valor: 0.5, fmt: (v) => `${Math.round((v - 0.5) * 48)} st` },
  { id: 'granos', etiqueta: 'GRANOS', px: 560, py: 454, tam: 58, valor: 0.54, hero: true, fmt: (v) => ['1/12', '1/8', '1/6', '3/16', '1/4', '1/3', '3/8', '1/2', '1'][Math.min(8, Math.floor(v * 9))] },
  { id: 'caos', etiqueta: 'CAOS', px: 720, py: 454, tam: 46, valor: 0.32, fmt: (v) => v.toFixed(2) },
  { id: 'espacio', etiqueta: 'ESPACIO', px: 864, py: 454, tam: 46, valor: 0.68, fmt: (v) => v.toFixed(2) },
  { id: 'salida', etiqueta: 'SALIDA', px: 1008, py: 454, tam: 46, valor: 0.81, fmt: (v) => `${(-60 + v * 66).toFixed(1)} dB` },
  { id: 'vozataque', etiqueta: 'ATAQUE', px: 162, py: 538, tam: 42, valor: 0.12, fmt: (v) => `${Math.round(1 + v * v * 1200)} ms` },
  { id: 'vozdecay', etiqueta: 'DECAY', px: 306, py: 538, tam: 42, valor: 0.28, fmt: (v) => `${Math.round(1 + v * v * 1600)} ms` },
  { id: 'vozsustain', etiqueta: 'SUSTAIN', px: 450, py: 538, tam: 42, valor: 0.82, fmt: (v) => v.toFixed(2) },
  { id: 'vozrelease', etiqueta: 'RELEASE', px: 594, py: 538, tam: 42, valor: 0.42, fmt: (v) => `${Math.round(1 + v * v * 2000)} ms` },
];

export function generarOndaDemo(n = 512) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const golpe1 = Math.exp(-Math.pow((t - 0.14) * 7.5, 2));
    const golpe2 = Math.exp(-Math.pow((t - 0.48) * 6.0, 2)) * 0.92;
    const golpe3 = Math.exp(-Math.pow((t - 0.78) * 8.5, 2)) * 0.85;
    const env = Math.min(1, 0.18 + golpe1 * 0.85 + golpe2 * 0.8 + golpe3 * 0.78);
    const port =
      Math.sin(t * Math.PI * 2 * 38) * 0.52 +
      Math.sin(t * Math.PI * 2 * 91 + 0.7) * 0.31 +
      Math.sin(t * Math.PI * 2 * 163) * 0.17;
    pts.push(Math.min(0.95, env * (0.35 + Math.abs(port) * 0.65)));
  }
  return pts;
}

export function pintarPlacaGramo(c, estado, tintaLetras = '#1a1a1d', blanco = '#ffffff') {
  c.save();
  c.scale(DPR, DPR);
  pintarFondoGramo(c, blanco);
  pintarCabeceraGramo(c);
  pintarZonasGramo(c);
  pintarCurvasGramo(c, estado);
  pintarEtiquetasGramo(c, estado, tintaLetras);
  c.restore();
}

function pintarFondoGramo(c, blanco = '#ffffff') {
  c.fillStyle = blanco;
  c.fillRect(0, 0, ANCHO, ALTO);
  c.strokeStyle = '#1a1a1d';
  c.lineWidth = 1.6;
  c.strokeRect(1, 1, ANCHO - 2, ALTO - 2);
  c.beginPath();
  c.moveTo(0, 26);
  c.lineTo(ANCHO, 26);
  c.stroke();
}

function pintarCabeceraGramo(c) {
  c.fillStyle = '#1a1a1d';
  c.font = 'bold 11.5px "Departure Mono", monospace';
  c.textBaseline = 'middle';
  c.textAlign = 'left';
  c.fillText('GRAMO  //  WANDORIUS  v0.1.0', 14, 13.5);
  [740, 770, 916, 946, 1028, 1074].forEach((sx) => {
    c.beginPath();
    c.moveTo(sx, 0);
    c.lineTo(sx, 26);
    c.stroke();
  });
  c.textAlign = 'center';
  c.fillText('<', 755, 13.5);
  c.fillText('GLASS CLOUDS', 843, 13.5);
  c.fillText('>', 931, 13.5);
  c.fillText('CONFIG', 987, 13.5);
  c.fillText('—', 1051, 13.5);
  c.fillText('×', 1097, 13.5);
  c.textAlign = 'left';
  c.font = 'bold 10.5px "Departure Mono", monospace';
  c.fillText('ENDOMORPH_CHORD_120.WAV', 32, 43);
  c.fillText('COMPASES', 346, 43);
  c.textAlign = 'right';
  c.fillText('GRANULAR TEXTURE ENGINE · 16 CELLS', 944, 43);
}

function pintarZonasGramo(c) {
  [
    { x: 32, w: 246, titulo: 'ENVOLVENTE' },
    { x: 298, w: 246, titulo: 'TIEMPO' },
    { x: 564, w: 524, titulo: 'PASOS' },
  ].forEach((m) => {
    c.strokeStyle = '#1a1a1d';
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(m.x, 268);
    c.lineTo(m.x + m.w, 268);
    c.stroke();
    c.fillStyle = '#1a1a1d';
    c.font = 'bold 10.5px "Departure Mono", monospace';
    c.textAlign = 'left';
    c.fillText(m.titulo, m.x, 281);
  });
  c.strokeStyle = '#1a1a1d';
  c.lineWidth = 1.4;
  c.strokeRect(32, 294, 246, 22);
  c.textAlign = 'center';
  c.fillText('<    GAUSS    >', 155, 305.5);
}

function pintarEtiquetasGramo(c, estado, tintaLetras = '#1a1a1d') {
  c.fillStyle = '#1a1a1d';
  c.font = 'bold 10.5px "Departure Mono", monospace';
  c.textAlign = 'left';
  const bpmTxt = estado.valores.tempo < 0.04 ? 'SIGUE A 120 BPM' : `FIJO A ${Math.round(20 + estado.valores.tempo * 280)} BPM`;
  c.fillText(bpmTxt, 358, 389);
  c.fillText('16 CELDAS · STEP', 564, 297);
  c.textAlign = 'right';
  c.fillText(`CELDA ${String(estado.pasoActivo + 1).padStart(2, '0')}/16`, 1088, 297);
  c.textAlign = 'left';
  c.fillText(`REBANADA  ${String(estado.pasoActivo + 1).padStart(2, '0')}/16`, 588, 398);
  c.strokeStyle = '#1a1a1d';
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(32, 418);
  c.lineTo(1088, 418);
  c.stroke();
  c.font = 'bold 11px "Departure Mono", monospace';
  c.fillText('VOZ', 32, 540);
  c.fillText('ARTICULACIÓN', 898, 514);
  c.textAlign = 'center';
  PERILLAS_GRAMO.forEach((p) => {
    if (p.id === 'tempo') return;
    const offsetY = p.hero ? 41 : 33;
    c.fillStyle = tintaLetras;
    c.font = `bold ${p.hero ? 12.5 : 11.5}px "Departure Mono", monospace`;
    c.fillText(p.etiqueta, p.px, p.py + offsetY);
    c.font = '10.5px "Departure Mono", monospace';
    c.fillText(p.fmt(estado.valores[p.id]), p.px, p.py + offsetY + 14);
  });
}

function pintarCurvasGramo(c, estado) {
  c.fillStyle = '#1a1a1d';
  c.font = 'bold 10px "Departure Mono", monospace';
  c.textAlign = 'left';
  c.fillText('GRANO', 32, 336);
  c.strokeStyle = '#9ca3af';
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(32, 392);
  c.lineTo(148, 392);
  c.stroke();
  c.strokeStyle = '#1a1a1d';
  c.lineWidth = 1.8;
  c.beginPath();
  for (let i = 0; i <= 48; i++) {
    const t = i / 48;
    const g = Math.exp(-0.5 * Math.pow((t - 0.5) / 0.18, 2));
    const px = 32 + t * 116;
    const py = 392 - g * 44;
    if (i === 0) c.moveTo(px, py);
    else c.lineTo(px, py);
  }
  c.stroke();

  c.fillText('VOZ', 162, 336);
  c.strokeStyle = '#9ca3af';
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(162, 392);
  c.lineTo(278, 392);
  c.stroke();
  const va = estado.valores.vozataque * 28;
  const vd = estado.valores.vozdecay * 26;
  const vs = estado.valores.vozsustain;
  const vr = estado.valores.vozrelease * 34;
  c.strokeStyle = '#1a1a1d';
  c.lineWidth = 1.8;
  c.beginPath();
  c.moveTo(162, 392);
  c.lineTo(162 + 6 + va, 348);
  c.lineTo(162 + 6 + va + 8 + vd, 392 - vs * 44);
  c.lineTo(278 - 8 - vr, 392 - vs * 44);
  c.lineTo(278, 392);
  c.stroke();
}

export function pintarPantallaOndaGramo(c, W, H, lienzoOndaBase, estado, t) {
  const pad = 8;
  const uw = W - pad * 2;
  const uh = H - pad * 2;
  c.drawImage(lienzoOndaBase, 0, 0);

  const notas = ['C3', 'C#', 'D3', 'D#', 'E3', 'F3', 'F#', 'G3', 'G#', 'A3', 'A#', 'B3', 'C4', 'C#', 'D4', 'D#'];
  for (let i = 0; i < 16; i++) {
    const sx = pad + (i / 16) * uw;
    const activa = i === estado.pasoActivo;
    if (activa) {
      c.fillStyle = 'rgba(0, 0, 0, 0.08)';
      c.fillRect(sx, pad, uw / 16, uh);
    }
    c.strokeStyle = activa ? '#000000' : '#d4d4d4';
    c.lineWidth = activa ? 1.5 : 0.8;
    c.beginPath();
    c.moveTo(sx, pad);
    c.lineTo(sx, H - pad);
    c.stroke();

    c.fillStyle = activa ? '#000000' : '#666666';
    c.font = 'bold 9.5px "Departure Mono", monospace';
    c.textAlign = 'left';
    c.fillText(notas[i], sx + 4, pad + 11);
  }

  const densidad = Math.max(2, Math.round(2 + estado.valores.granos * 8));
  const anchoGrano = (0.02 + estado.valores.longitud * 0.08) * uw;
  const caos = estado.valores.caos;
  for (let i = 0; i < densidad; i++) {
    const g = estado.granosVivos[i];
    const vida = (t * g.vel + g.fase) % 1;
    const env = Math.sin(vida * Math.PI);
    const centroBase = estado.modo === 0 ? estado.valores.posicion : (estado.pasoActivo + 0.5) / 16;
    const jitter = Math.sin(i * 19.3 + t * 2.1) * 0.08 * (0.25 + caos * 1.4);
    const gx = pad + Math.max(0.02, Math.min(0.95, centroBase + jitter)) * uw - anchoGrano / 2;
    const gh = uh * (0.35 + env * 0.5);
    const gy = H / 2 - gh / 2;

    c.fillStyle = `rgba(0, 0, 0, ${(0.07 + env * 0.14).toFixed(3)})`;
    c.fillRect(gx, gy, anchoGrano, gh);
    c.strokeStyle = `rgba(0, 0, 0, ${(0.35 + env * 0.65).toFixed(3)})`;
    c.lineWidth = 1.2;
    c.strokeRect(gx, gy, anchoGrano, gh);
  }

  const pxPlay = pad + estado.lectura * uw;
  c.strokeStyle = '#000000';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(pxPlay, pad);
  c.lineTo(pxPlay, H - pad);
  c.stroke();

  c.fillStyle = '#ffffff';
  c.fillRect(W - 82, H - 28, 70, 18);
  c.strokeStyle = '#000000';
  c.lineWidth = 1.2;
  c.strokeRect(W - 82, H - 28, 70, 18);
  c.fillStyle = '#000000';
  c.font = 'bold 9.5px "Departure Mono", monospace';
  c.textAlign = 'center';
  c.fillText('1× · ENTERA', W - 47, H - 16);
}
