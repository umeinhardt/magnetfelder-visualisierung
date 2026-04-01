import './style.css';
import {
  driftVelocity, contractionFactor, deltaN,
  ampereForce, relativisticForce, fxNormalized,
  RHO_E, C, E_CHARGE, MATERIALS, type MaterialKey
} from './physics';

// --- Helpers ---
const $ = (id: string) => document.getElementById(id)!;

function sci(n: number, digits = 2): string {
  if (n === 0) return '0';
  const exp = Math.floor(Math.log10(Math.abs(n)));
  const mantissa = n / Math.pow(10, exp);
  const sup = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  const expStr = (exp < 0 ? '⁻' : '') +
    Math.abs(exp).toString().split('').map(c => sup[+c]).join('');
  return `${mantissa.toFixed(digits)} × 10${expStr}`;
}

function setupCanvas(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  // Use the actual rendered size from CSS, not the HTML attribute
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);
  return ctx;
}

function dims(canvas: HTMLCanvasElement): [number, number] {
  const rect = canvas.getBoundingClientRect();
  return [rect.width, rect.height];
}

function drawArrow(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, headLen = 8) {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
  ctx.lineTo(x2 - headLen * Math.cos(angle - 0.4), y2 - headLen * Math.sin(angle - 0.4));
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - headLen * Math.cos(angle + 0.4), y2 - headLen * Math.sin(angle + 0.4));
  ctx.stroke();
}

// --- State ---
let current = 1, distance = 1, area = 1;
let material: MaterialKey = 'cu';

// ============================================================
// PANEL 1: Zwei parallele Leiter (animiert)
// ============================================================
function drawWires(ctx: CanvasRenderingContext2D, w: number, h: number, t: number) {
  ctx.clearRect(0, 0, w, h);

  const cx = w / 2;
  const wireLen = h * 0.65;
  const topY = (h - wireLen) / 2 + 10;
  const gap = 60 + distance * 60;
  const x1 = cx - gap / 2, x2 = cx + gap / 2;

  // Hintergrund-Beschriftung
  ctx.fillStyle = '#1e293b'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('Draht 1', x1, topY - 22);
  ctx.fillText('Draht 2', x2, topY - 22);

  // Strom-Richtungspfeile oben
  ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 1.5;
  drawArrow(ctx, x1, topY - 8, x1, topY - 16, 5);
  drawArrow(ctx, x2, topY - 8, x2, topY - 16, 5);
  ctx.fillStyle = '#fbbf24'; ctx.font = '10px sans-serif';
  ctx.fillText('I↓', x1 + 14, topY - 10);
  ctx.fillText('I↓', x2 + 14, topY - 10);

  // Drähte (positive Atomrümpfe)
  ctx.strokeStyle = '#475569'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  for (const x of [x1, x2]) {
    ctx.beginPath(); ctx.moveTo(x, topY); ctx.lineTo(x, topY + wireLen); ctx.stroke();
  }

  // Kleine + Zeichen auf den Drähten (Atomrümpfe)
  ctx.fillStyle = '#ef444480'; ctx.font = '9px sans-serif'; ctx.textAlign = 'center';
  for (const x of [x1, x2]) {
    for (let i = 0; i < wireLen; i += 14) {
      ctx.fillText('+', x, topY + i + 10);
    }
  }

  // Elektronen (animiert, fließen nach unten)
  const speed = current * 0.6;
  const spacing = 20;
  ctx.fillStyle = '#60a5fa';
  for (const x of [x1, x2]) {
    const count = Math.floor(wireLen / spacing);
    for (let i = 0; i < count; i++) {
      const y = topY + ((i * spacing + t * speed) % wireLen);
      ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Abstandsmarkierung
  const midY = topY + wireLen + 18;
  ctx.strokeStyle = '#6b7280'; ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath(); ctx.moveTo(x1, midY); ctx.lineTo(x2, midY); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#9ca3af'; ctx.font = '12px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(`d = ${distance.toFixed(1)} m`, cx, midY + 14);

  // Kraft-Pfeile (anziehend) – pulsierend
  const pulse = 0.8 + 0.2 * Math.sin(t * 3);
  const arrowY = topY + wireLen * 0.45;
  const fMag = Math.min(gap / 3, 12 + current * 10 / distance) * pulse;
  ctx.strokeStyle = '#34d399'; ctx.lineWidth = 2.5;
  drawArrow(ctx, x1 + 10, arrowY, x1 + 10 + fMag, arrowY);
  drawArrow(ctx, x2 - 10, arrowY, x2 - 10 - fMag, arrowY);

  // Kraft-Label
  ctx.fillStyle = '#34d399'; ctx.font = 'bold 12px sans-serif';
  ctx.fillText('← F (anziehend) →', cx, arrowY - 12);

  // Erklärung unten
  ctx.fillStyle = '#4b5563'; ctx.font = '10px sans-serif';
  ctx.fillText('Gleichsinniger Strom → Drähte ziehen sich an', cx, h - 6);
}

// ============================================================
// PANEL 2: Geschwindigkeitsvergleich (log-Balken)
// ============================================================
function drawSpeedBar(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.clearRect(0, 0, w, h);

  const vD = driftVelocity(current, area);
  const speeds = [
    { label: 'Lichtgeschwindigkeit c', v: C, color: '#fbbf24' },
    { label: 'Schallgeschwindigkeit', v: 343, color: '#f97316' },
    { label: 'Schnecke (~1 mm/s)', v: 0.001, color: '#a78bfa' },
    { label: 'Elektronen v_D', v: vD, color: '#60a5fa' },
  ];

  // Layout: label row + bar row per speed, stacked vertically
  const pad = { l: 20, r: 20, t: 10, b: 24 };
  const pw = w - pad.l - pad.r;
  const rowH = (h - pad.t - pad.b) / speeds.length;
  const barH = Math.min(18, rowH * 0.45);

  const logMin = Math.log10(1e-6), logMax = Math.log10(C * 1.2);
  const logRange = logMax - logMin;

  speeds.forEach((s, i) => {
    const rowTop = pad.t + i * rowH;

    // Label + value on same line above bar
    ctx.fillStyle = '#d1d5db'; ctx.font = '11px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(s.label, pad.l, rowTop + 13);
    ctx.fillStyle = s.color; ctx.font = '11px sans-serif'; ctx.textAlign = 'right';
    ctx.fillText(sci(s.v) + ' m/s', pad.l + pw, rowTop + 13);

    // Bar background
    const barY = rowTop + 18;
    ctx.fillStyle = s.color + '18';
    ctx.fillRect(pad.l, barY, pw, barH);

    // Bar fill
    const logV = Math.log10(Math.max(s.v, 1e-10));
    const barW = Math.max(4, ((logV - logMin) / logRange) * pw);
    ctx.fillStyle = s.color + '80';
    ctx.fillRect(pad.l, barY, barW, barH);

    // Bright left edge
    ctx.fillStyle = s.color;
    ctx.fillRect(pad.l, barY, Math.min(barW, 3), barH);
  });

  ctx.fillStyle = '#4b5563'; ctx.font = '10px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('← Logarithmische Skala →', w / 2, h - 6);
}

// ============================================================
// PANEL 3: Längenkontraktion – Ladungsdichte-Vergleich
// ============================================================
function drawContraction(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.clearRect(0, 0, w, h);

  const halfW = w / 2;
  const vD = driftVelocity(current, area);
  const cf = contractionFactor(vD);

  // Überschriften
  ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
  ctx.fillStyle = '#9ca3af';
  ctx.fillText('⬇ Laborsystem (Ruhesystem)', halfW * 0.5, 20);
  ctx.fillText('⬇ Elektronensystem', halfW * 1.5, 20);

  ctx.font = '10px sans-serif';
  ctx.fillStyle = '#6b7280';
  ctx.fillText('Ladungen gleich dicht → neutral', halfW * 0.5, 36);
  ctx.fillText('Protonen dichter → netto positiv!', halfW * 1.5, 36);

  // Draht-Darstellung als Gitter
  const rows = 10, cols = 5;
  const startY = 50, endY = h - 50;
  const cellH = (endY - startY) / rows;
  const cellW = 28;
  const protonR = 6, electronR = 5;

  // Visueller Kontraktionsfaktor (stark übertrieben für Sichtbarkeit)
  const visContract = 1 + Math.min(cf * 2e25, 0.35);

  // --- Linke Seite: Laborsystem ---
  const lCenterX = halfW * 0.5;
  for (let r = 0; r < rows; r++) {
    const y = startY + r * cellH + cellH / 2;
    for (let c = 0; c < cols; c++) {
      const x = lCenterX - (cols / 2) * cellW + c * cellW + cellW / 2;
      // Proton
      ctx.fillStyle = '#ef4444';
      ctx.beginPath(); ctx.arc(x - 5, y, protonR, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('+', x - 5, y + 4);
      // Elektron
      ctx.fillStyle = '#60a5fa';
      ctx.beginPath(); ctx.arc(x + 9, y, electronR, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 10px sans-serif';
      ctx.fillText('−', x + 9, y + 3);
    }
  }

  // Neutralitäts-Indikator links
  ctx.fillStyle = '#6b7280'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('⚖ Neutral (Q = 0)', halfW * 0.5, h - 20);

  // --- Trennlinie ---
  ctx.strokeStyle = '#334155'; ctx.lineWidth = 1;
  ctx.setLineDash([5, 5]);
  ctx.beginPath(); ctx.moveTo(halfW, 15); ctx.lineTo(halfW, h - 10); ctx.stroke();
  ctx.setLineDash([]);

  // --- Rechte Seite: Elektronensystem ---
  const rCenterX = halfW * 1.5;
  // Protonen: dichter gepackt (kontrahiert)
  const contractedCellH = cellH / visContract;
  const contractedStartY = startY + (endY - startY - rows * contractedCellH) / 2;

  for (let r = 0; r < rows; r++) {
    const yP = contractedStartY + r * contractedCellH + contractedCellH / 2;
    const yE = startY + r * cellH + cellH / 2;
    for (let c = 0; c < cols; c++) {
      const x = rCenterX - (cols / 2) * cellW + c * cellW + cellW / 2;
      // Proton (kontrahiert – dichter)
      ctx.fillStyle = '#ef4444';
      ctx.beginPath(); ctx.arc(x - 5, yP, protonR, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('+', x - 5, yP + 4);
      // Elektron (nicht kontrahiert – gleicher Abstand)
      ctx.fillStyle = '#60a5fa';
      ctx.beginPath(); ctx.arc(x + 9, yE, electronR, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 10px sans-serif';
      ctx.fillText('−', x + 9, yE + 3);
    }
  }

  // Zusätzliche Protonen andeuten (extra Reihe)
  if (visContract > 1.05) {
    const extraY = contractedStartY + rows * contractedCellH + contractedCellH / 2;
    if (extraY < endY) {
      for (let c = 0; c < cols; c++) {
        const x = rCenterX - (cols / 2) * cellW + c * cellW + cellW / 2;
        ctx.fillStyle = '#ef444460';
        ctx.beginPath(); ctx.arc(x - 5, extraY, protonR, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff80'; ctx.font = 'bold 10px sans-serif';
        ctx.fillText('+', x - 5, extraY + 4);
      }
    }
  }

  // Positiv-Indikator rechts
  ctx.fillStyle = '#34d399'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('⊕ Netto positiv (Q > 0)', halfW * 1.5, h - 20);

  // Legende unten
  ctx.font = '10px sans-serif'; ctx.textAlign = 'left';
  ctx.fillStyle = '#ef4444'; ctx.fillText('● = Proton (+)', 10, h - 4);
  ctx.fillStyle = '#60a5fa'; ctx.fillText('● = Elektron (−)', 130, h - 4);
  ctx.fillStyle = '#6b7280'; ctx.fillText('Kontraktion visuell übertrieben', w - 210, h - 4);
}

// ============================================================
// PANEL 4: Kraft-Integration F_x(z)
// ============================================================
function drawForcePlot(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.clearRect(0, 0, w, h);

  const pad = { l: 65, r: 40, t: 30, b: 50 };
  const pw = w - pad.l - pad.r, ph = h - pad.t - pad.b;

  // Titel
  ctx.fillStyle = '#9ca3af'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('Kraft-Komponente Fx(z) = 1/(d² + z²)^(3/2) für verschiedene Drahtabstände d', w / 2, 16);

  // Achsen
  ctx.strokeStyle = '#475569'; ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad.l, pad.t); ctx.lineTo(pad.l, pad.t + ph);
  ctx.lineTo(pad.l + pw, pad.t + ph);
  ctx.stroke();

  // Gitterlinien
  ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 0.5;
  for (let i = 1; i <= 5; i++) {
    const x = pad.l + (i / 5) * pw;
    ctx.beginPath(); ctx.moveTo(x, pad.t); ctx.lineTo(x, pad.t + ph); ctx.stroke();
  }
  for (let i = 1; i <= 4; i++) {
    const y = pad.t + (i / 4) * ph;
    ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(pad.l + pw, y); ctx.stroke();
  }

  // Kurven
  const configs = [
    { d: 0.5, color: '#fbbf24', label: 'd = 0,5 m' },
    { d: 1.0, color: '#34d399', label: 'd = 1,0 m' },
    { d: 2.0, color: '#60a5fa', label: 'd = 2,0 m' },
  ];
  const zMax = 5;
  const fMax = fxNormalized(0, 0.5);

  for (const cfg of configs) {
    // Kurve
    ctx.strokeStyle = cfg.color; ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let px = 0; px <= pw; px++) {
      const z = (px / pw) * zMax;
      const f = fxNormalized(z, cfg.d) / fMax;
      const x = pad.l + px;
      const y = pad.t + ph - f * ph;
      px === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Fläche unter Kurve
    ctx.fillStyle = cfg.color + '12';
    ctx.lineTo(pad.l + pw, pad.t + ph);
    ctx.lineTo(pad.l, pad.t + ph);
    ctx.closePath();
    ctx.fill();
  }

  // Legende
  ctx.font = '12px sans-serif';
  for (let i = 0; i < configs.length; i++) {
    const lx = pad.l + pw - 100, ly = pad.t + 15 + i * 20;
    ctx.fillStyle = configs[i].color;
    ctx.fillRect(lx, ly - 5, 16, 4);
    ctx.fillText(configs[i].label, lx + 22, ly);
  }

  // Achsenbeschriftungen
  ctx.fillStyle = '#9ca3af'; ctx.font = '12px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('Position z entlang des Drahtes (m)', pad.l + pw / 2, h - 8);

  ctx.save();
  ctx.translate(14, pad.t + ph / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText('Fx(z) normiert', 0, 0);
  ctx.restore();

  // z-Ticks
  ctx.textAlign = 'center'; ctx.fillStyle = '#6b7280'; ctx.font = '10px sans-serif';
  for (let z = 0; z <= zMax; z++) {
    const x = pad.l + (z / zMax) * pw;
    ctx.fillText(z.toString(), x, pad.t + ph + 16);
  }

  // y-Ticks
  ctx.textAlign = 'right';
  for (let i = 0; i <= 4; i++) {
    const y = pad.t + ph - (i / 4) * ph;
    ctx.fillText((i * 25) + '%', pad.l - 8, y + 4);
  }

  // Annotation: Integral-Ergebnis
  ctx.fillStyle = '#334155';
  const boxX = pad.l + pw * 0.35, boxY = pad.t + 10;
  ctx.fillRect(boxX, boxY, 180, 40);
  ctx.strokeStyle = '#475569'; ctx.lineWidth = 1;
  ctx.strokeRect(boxX, boxY, 180, 40);
  ctx.fillStyle = '#d1d5db'; ctx.font = '11px sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('∫₀^∞ dz/(d²+z²)^(3/2)', boxX + 8, boxY + 16);
  ctx.fillStyle = '#34d399'; ctx.font = 'bold 12px sans-serif';
  ctx.fillText('= 1/d²', boxX + 8, boxY + 33);
}

// ============================================================
// PANEL 5: Materialvergleich
// ============================================================
function drawMaterial(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.clearRect(0, 0, w, h);

  const pad = { l: 30, r: 30, t: 40, b: 30 };
  const pw = w - pad.l - pad.r;
  const barH = 36, gap = 16;
  const mat = MATERIALS[material];

  const vD = driftVelocity(current, area);
  const cf = contractionFactor(vD);
  const fRel = relativisticForce(current, area, distance);

  // Titel
  ctx.fillStyle = '#cbd5e1'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(`Material: ${mat.name}`, w / 2, 22);

  const rows = [
    { label: 'Elektronendichte ρ', value: sci(mat.rhoE) + ' /mm³', pct: mat.rhoE / 1.2e20, color: '#60a5fa' },
    { label: 'Driftgeschwindigkeit v_D', value: sci(vD) + ' m/s', pct: vD / 2e-4, color: '#fbbf24' },
    { label: 'Kontraktion v²/(2c²)', value: sci(cf), pct: cf / 1e-25, color: '#a78bfa' },
    { label: 'Resultierende Kraft F', value: sci(fRel) + ' N', pct: 1, color: '#34d399' },
  ];

  rows.forEach((row, i) => {
    const y = pad.t + i * (barH + gap);

    // Label
    ctx.fillStyle = '#9ca3af'; ctx.font = '11px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(row.label, pad.l, y + 12);

    // Bar background
    const barY = y + 18;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(pad.l, barY, pw, barH - 18);

    // Bar fill
    const barW = Math.max(4, Math.min(row.pct, 1) * pw);
    ctx.fillStyle = row.color + '60';
    ctx.fillRect(pad.l, barY, barW, barH - 18);
    ctx.fillStyle = row.color;
    ctx.fillRect(pad.l, barY, Math.min(barW, 3), barH - 18);

    // Value
    ctx.fillStyle = row.color; ctx.font = '11px sans-serif'; ctx.textAlign = 'right';
    ctx.fillText(row.value, pad.l + pw, y + 12);
  });

  // Pointe
  ctx.fillStyle = '#34d399'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('→ Die Kraft ist immer gleich, egal welches Material!', w / 2, h - 10);
}

// ============================================================
// UPDATE ALL VALUES
// ============================================================
function updateAll() {
  const vD = driftVelocity(current, area);
  const cf = contractionFactor(vD);
  const dn = deltaN(cf);
  const fAmp = ampereForce(current, current, distance);
  const fRel = relativisticForce(current, area, distance);

  // Slider values
  ($('valCurrent') as HTMLElement).textContent = `${current.toFixed(1)} A`;
  ($('valDistance') as HTMLElement).textContent = `${distance.toFixed(1)} m`;
  ($('valArea') as HTMLElement).textContent = `${area.toFixed(1)} mm²`;

  // Results
  ($('resAmpere') as HTMLElement).textContent = `${sci(fAmp)} N`;
  ($('resRelativ') as HTMLElement).textContent = `${sci(fRel)} N`;
  ($('resDrift') as HTMLElement).textContent = `${sci(vD)} m/s`;
  ($('resVRatio') as HTMLElement).textContent = sci(vD / C);
  ($('resGamma') as HTMLElement).textContent = sci(cf);
  ($('resDeltaN') as HTMLElement).textContent = `${sci(dn)} e`;

  // Delta percentage – dn is already in units of e (excess charges per mm³)
  // We want to express this as a fraction of total charges per mm³
  // dn ≈ 2.55e-6 means 2.55 millionths of one electron charge equivalent
  // This is the "2,5 Millionstel" from the paper
  const deltaPctEl = $('resDeltaPct') as HTMLElement;
  if (dn < 1) {
    const millionths = dn * 1e6;
    if (millionths >= 0.01) {
      deltaPctEl.textContent = `≈ ${millionths.toFixed(1)} Millionstel der Protonen pro mm³`;
    } else {
      deltaPctEl.textContent = `≈ ${sci(dn)} der Protonen pro mm³`;
    }
  } else {
    deltaPctEl.textContent = `≈ ${sci(dn)} der Protonen pro mm³`;
  }

  // Match indicator
  const ratio = fRel / fAmp;
  const matchEl = $('resMatch') as HTMLElement;
  if (Math.abs(ratio - 1) < 0.01) {
    matchEl.textContent = '✓ Beide Ergebnisse stimmen überein!';
    matchEl.style.color = '#34d399';
  } else {
    matchEl.textContent = `Verhältnis: ${ratio.toFixed(4)}`;
    matchEl.style.color = '#fbbf24';
  }

  // Final comparison
  ($('resFinalAmpere') as HTMLElement).textContent = `${sci(fAmp)} N`;
  ($('resFinalRelativ') as HTMLElement).textContent = `${sci(fRel)} N`;

  // Material results
  const matRes = $('materialResults') as HTMLElement;
  const mat = MATERIALS[material];
  matRes.innerHTML = `
    <div class="result-row"><span class="result-label">Material:</span><span class="result-value">${mat.name}</span></div>
    <div class="result-row"><span class="result-label">Elektronendichte:</span><span class="result-value">${sci(mat.rhoE)} /mm³</span></div>
    <div class="result-row"><span class="result-label">Driftgeschwindigkeit:</span><span class="result-value">${sci(vD)} m/s</span></div>
    <div class="result-row"><span class="result-label">Kontraktionsfaktor:</span><span class="result-value">${sci(cf)}</span></div>
    <div class="result-row"><span class="result-label">Kraft (relativistisch):</span><span class="result-value">${sci(fRel)} N</span></div>
    <div class="result-row"><span class="result-label">Kraft (Ampère):</span><span class="result-value">${sci(ampereForce(current, current, distance))} N</span></div>
    <div class="result-match">→ Identisch! ρ kürzt sich heraus: Q₁·Q₂ = I²l²/(2c²)</div>
  `;
}

// ============================================================
// INIT
// ============================================================
function init() {
  const cvWires = $('cvWires') as HTMLCanvasElement;
  const cvSpeed = $('cvSpeedBar') as HTMLCanvasElement;
  const cvContr = $('cvContraction') as HTMLCanvasElement;
  const cvForce = $('cvForce') as HTMLCanvasElement;
  const cvMat = $('cvMaterial') as HTMLCanvasElement;

  const ctxW = setupCanvas(cvWires);
  const ctxS = setupCanvas(cvSpeed);
  const ctxC = setupCanvas(cvContr);
  const ctxF = setupCanvas(cvForce);
  const ctxM = setupCanvas(cvMat);

  const [wW, hW] = dims(cvWires);
  const [wS, hS] = dims(cvSpeed);
  const [wC, hC] = dims(cvContr);
  const [wF, hF] = dims(cvForce);
  const [wM, hM] = dims(cvMat);

  function redrawAll() {
    drawSpeedBar(ctxS, wS, hS);
    drawContraction(ctxC, wC, hC);
    drawForcePlot(ctxF, wF, hF);
    drawMaterial(ctxM, wM, hM);
    updateAll();
  }

  // Slider events
  ($('slCurrent') as HTMLInputElement).addEventListener('input', e => {
    current = +(e.target as HTMLInputElement).value;
    redrawAll();
  });
  ($('slDistance') as HTMLInputElement).addEventListener('input', e => {
    distance = +(e.target as HTMLInputElement).value;
    redrawAll();
  });
  ($('slArea') as HTMLInputElement).addEventListener('input', e => {
    area = +(e.target as HTMLInputElement).value;
    redrawAll();
  });
  ($('selMaterial') as HTMLSelectElement).addEventListener('change', e => {
    material = (e.target as HTMLSelectElement).value as MaterialKey;
    redrawAll();
  });

  // Animation loop for wires
  let t = 0;
  function loop() {
    t += 0.016;
    drawWires(ctxW, wW, hW, t * 60);
    requestAnimationFrame(loop);
  }
  loop();

  redrawAll();
}

init();
