'use strict';
/* Fælles hjælpefunktioner til induktionssimulationerne */

const $ = (s, r = document) => r.querySelector(s);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/* Gør et canvas skarpt på højopløselige skærme. Kaldes hver frame. */
function setupCanvas(canvas) {
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.round(rect.width)), h = Math.max(1, Math.round(rect.height));
  const W = Math.round(w * dpr), H = Math.round(h * dpr);
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

/* ---------- Talformatering (dansk) ---------- */
function fmt(x, d = 2) {
  if (!isFinite(x)) return '–';
  if (Math.abs(x) < 0.5 * Math.pow(10, -d)) x = 0;
  return x.toLocaleString('da-DK', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: false });
}
function fmtNum(x) {
  if (Math.abs(x) < 1e-12) return '0';
  return parseFloat(x.toPrecision(3)).toLocaleString('da-DK', { maximumFractionDigits: 4, useGrouping: false });
}
const PREFIXES = [[1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n']];
function fmtSI(x, unit, sig = 3) {
  if (!isFinite(x)) return '–';
  const ax = Math.abs(x);
  if (ax < 1e-12) return '0 ' + unit;
  let p = PREFIXES[PREFIXES.length - 1];
  for (const q of PREFIXES) if (ax >= q[0] * 0.9995) { p = q; break; }
  const v = x / p[0];
  const d = clamp(sig - 1 - Math.floor(Math.log10(Math.abs(v))), 0, 3);
  return fmt(v, d) + ' ' + p[1] + unit;
}
function siPrefix(x) {
  const ax = Math.abs(x);
  for (const q of PREFIXES) if (ax >= q[0] * 0.9995) return q;
  return PREFIXES[PREFIXES.length - 1];
}
function niceCeil(x) {
  const e = Math.pow(10, Math.floor(Math.log10(x)));
  const m = x / e;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * e;
}
function smoothstep(x) { return x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x); }
function halton(i, b) { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }

/* ---------- Kontroller ---------- */
function bindRange(id, format, onChange) {
  const el = document.getElementById(id), out = document.getElementById(id + 'Out');
  const upd = () => { const v = +el.value; if (out) out.textContent = format(v); if (onChange) onChange(v); };
  el.addEventListener('input', upd); upd();
  return el;
}
function bindSelect(id, onChange) {
  const el = document.getElementById(id);
  const upd = () => onChange(el.value);
  el.addEventListener('change', upd); upd();
  return el;
}
function bindCheck(id, onChange) {
  const el = document.getElementById(id);
  const upd = () => onChange(el.checked);
  el.addEventListener('change', upd); upd();
  return el;
}

/* ---------- Tegning ---------- */
/* Tekst med sænket skrift: "U_{ind}" og hævet skrift: "s^{-1}" */
function drawRich(ctx, text, x, y, align = 'left') {
  const base = ctx.font;
  const m = base.match(/([\d.]+)px/);
  const size = m ? parseFloat(m[1]) : 12;
  const small = base.replace(/([\d.]+)px/, (size * 0.72).toFixed(1) + 'px');
  const parts = [];
  const re = /_\{([^}]*)\}|\^\{([^}]*)\}|([^_^]+|[_^])/g;
  let r;
  while ((r = re.exec(text))) {
    if (r[1] !== undefined) parts.push([r[1], 1]);
    else if (r[2] !== undefined) parts.push([r[2], -1]);
    else parts.push([r[3], 0]);
  }
  let total = 0;
  for (const p of parts) { ctx.font = p[1] ? small : base; p.push(ctx.measureText(p[0]).width); total += p[2]; }
  let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  const oldAlign = ctx.textAlign; ctx.textAlign = 'left';
  for (const p of parts) {
    ctx.font = p[1] ? small : base;
    ctx.fillText(p[0], cx, y + (p[1] === 1 ? size * 0.28 : p[1] === -1 ? -size * 0.4 : 0));
    cx += p[2];
  }
  ctx.font = base; ctx.textAlign = oldAlign;
  return total;
}

function drawArrow(ctx, x1, y1, x2, y2, color = '#000', width = 2, head = 10) {
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy);
  if (L < 1) return;
  const ux = dx / L, uy = dy / L, hl = Math.min(head, L * 0.6);
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2 - ux * hl * 0.8, y2 - uy * hl * 0.8); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - ux * hl - uy * hl * 0.5, y2 - uy * hl + ux * hl * 0.5);
  ctx.lineTo(x2 - ux * hl + uy * hl * 0.5, y2 - uy * hl - ux * hl * 0.5);
  ctx.closePath(); ctx.fill();
}

function chevron(ctx, x, y, dx, dy, s) {
  const px = -dy, py = dx;
  ctx.beginPath();
  ctx.moveTo(x - dx * s + px * s * 0.8, y - dy * s + py * s * 0.8);
  ctx.lineTo(x, y);
  ctx.lineTo(x - dx * s - px * s * 0.8, y - dy * s - py * s * 0.8);
  ctx.stroke();
}

/* Strømpile (chevrons) på forreste halvdel af en vinding (ellipse med centrum cx,cy).
   dir > 0: positiv omløbsretning = mod uret set fra den side normalen peger mod
   (forreste del af vindingen bevæger sig mod højre). phase: 0..1 animation. */
function drawCurrentChevrons(ctx, cx, cy, rx, ry, dir, phase, alpha, color = '255,225,40') {
  if (alpha <= 0.02) return;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (let j = 0; j < 3; j++) {
    const ph = (((j / 3 + phase) % 1) + 1) % 1;
    const a = Math.PI * (0.12 + 0.76 * ph);
    const px = cx + rx * Math.cos(a), py = cy + ry * Math.sin(a);
    let dx = rx * Math.sin(a), dy = -ry * Math.cos(a);
    const L = Math.hypot(dx, dy); dx /= L; dy /= L;
    if (dir < 0) { dx = -dx; dy = -dy; }
    // mørk kant under en lys pil, så pilen kan ses mod de kobberfarvede vindinger
    ctx.strokeStyle = `rgba(40,25,0,${alpha * 0.8})`; ctx.lineWidth = 5.5;
    chevron(ctx, px, py, dx, dy, 7);
    ctx.strokeStyle = `rgba(${color},${alpha})`; ctx.lineWidth = 2.8;
    chevron(ctx, px, py, dx, dy, 7);
  }
  ctx.restore();
}

/* Stangmagnet. northUp = true: nordpol øverst. */
function drawBarMagnet(ctx, x, y, w, h, northUp) {
  const top = y - h / 2;
  const colN = '#d8343f', colS = '#e9edf4';
  ctx.fillStyle = northUp ? colN : colS; ctx.fillRect(x - w / 2, top, w, h / 2);
  ctx.fillStyle = northUp ? colS : colN; ctx.fillRect(x - w / 2, y, w, h / 2);
  ctx.strokeStyle = '#333'; ctx.lineWidth = 1.5; ctx.strokeRect(x - w / 2, top, w, h);
  ctx.font = `bold ${Math.round(clamp(w * 0.6, 11, 18))}px system-ui`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = northUp ? '#fff' : '#333'; ctx.fillText(northUp ? 'N' : 'S', x, top + h / 4);
  ctx.fillStyle = northUp ? '#333' : '#fff'; ctx.fillText(northUp ? 'S' : 'N', x, top + 3 * h / 4);
}

/* Feltlinjer fra en stangmagnet modelleret som to magnetiske poler (N og S) i punkterne
   (0,zN) og (0,zS). toScreen(x,z) -> [sx,sy]. Enheder: samme som zN/zS (fx meter). */
function drawDipoleField(ctx, toScreen, zN, zS, opts = {}) {
  const r0 = opts.r0 ?? 0.003, maxR = opts.bounds ?? 0.4, n = opts.n ?? 16;
  const pol = zN > zS ? 1 : -1;
  const len = Math.abs(zN - zS);
  ctx.save();
  ctx.strokeStyle = opts.color ?? 'rgba(47,111,222,0.35)';
  ctx.fillStyle = opts.color ?? 'rgba(47,111,222,0.35)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < n; i++) {
    const a = (-150 + i * 300 / (n - 1)) * Math.PI / 180;
    let x = r0 * Math.sin(a), z = zN + r0 * pol * Math.cos(a);
    ctx.beginPath();
    let p = toScreen(x, z); ctx.moveTo(p[0], p[1]);
    let travelled = 0, arrow = null;
    for (let k = 0; k < 1500; k++) {
      const dzn = z - zN, rn = Math.hypot(x, dzn);
      const dzs = z - zS, rs = Math.hypot(x, dzs);
      if (rs < r0) break;
      const bx = x / rn ** 3 - x / rs ** 3, bz = dzn / rn ** 3 - dzs / rs ** 3;
      const b = Math.hypot(bx, bz);
      const step = clamp(0.12 * Math.min(rn, rs), len * 0.02, len * 0.15);
      x += bx / b * step; z += bz / b * step; travelled += step;
      p = toScreen(x, z); ctx.lineTo(p[0], p[1]);
      if (!arrow && travelled > len * 1.1) arrow = [p[0], p[1], bx / b, -bz / b];
      if (Math.abs(x) > maxR || Math.abs(z - (zN + zS) / 2) > maxR) break;
    }
    ctx.stroke();
    if (arrow) {
      const [ax, ay, dx, dy] = arrow, s = 6;
      ctx.beginPath();
      ctx.moveTo(ax + dx * s, ay + dy * s);
      ctx.lineTo(ax - dx * s - dy * s * 0.6, ay - dy * s + dx * s * 0.6);
      ctx.lineTo(ax - dx * s + dy * s * 0.6, ay - dy * s - dx * s * 0.6);
      ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
}

/* ---------- Simpel 3D-kamera (ortografisk) til flux og generator ---------- */
class Camera {
  constructor(yaw, pitch) { this.yaw = yaw; this.pitch = pitch; this.CX = 0; this.CY = 0; this.SC = 1; }
  project(p) {
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    const x = p[0] * cy + p[2] * sy;
    let z = -p[0] * sy + p[2] * cy;
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const y = p[1] * cp - z * sp;
    z = p[1] * sp + z * cp;
    return [this.CX + x * this.SC, this.CY - y * this.SC, z];
  }
  attachDrag(canvas, minPitch = -0.3, maxPitch = 1.45) {
    let drag = null;
    canvas.style.cursor = 'grab';
    canvas.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY, this.yaw, this.pitch]; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing'; });
    canvas.addEventListener('pointermove', e => {
      if (!drag) return;
      this.yaw = drag[2] + (e.clientX - drag[0]) * 0.008;
      this.pitch = clamp(drag[3] + (e.clientY - drag[1]) * 0.008, minPitch, maxPitch);
    });
    const end = () => { drag = null; canvas.style.cursor = 'grab'; };
    canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  }
}

/* ---------- Rullende graf (værdi som funktion af tid) ---------- */
class RollingGraph {
  constructor(canvas, opts) {
    this.canvas = canvas;
    this.o = Object.assign({ window: 5, color: '#d33', label: '', unit: '', minScale: 1e-6, fixed: null }, opts);
    this.cursor = this.o.cursor || { t: null };
    this.data = [];
    this.scale = this.o.minScale;
    this.geo = null;
    canvas.style.cursor = 'crosshair';
    canvas.addEventListener('pointermove', e => {
      if (!this.geo) return;
      const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, g = this.geo;
      this.cursor.t = (x < g.L || x > g.L + g.pw) ? null : g.t0 + (x - g.L) / g.pw * g.win;
    });
    canvas.addEventListener('pointerleave', () => { this.cursor.t = null; });
  }
  push(t, v) {
    this.data.push([t, v]);
    const tmin = t - 12;
    let i = 0; while (i < this.data.length && this.data[i][0] < tmin) i++;
    if (i > 500) this.data.splice(0, i);
  }
  clear() { this.data = []; this.scale = this.o.minScale; }
  valueAt(t) {
    const d = this.data; if (!d.length) return null;
    let lo = 0, hi = d.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (d[m][0] < t) lo = m; else hi = m; }
    return Math.abs(d[lo][0] - t) < Math.abs(d[hi][0] - t) ? d[lo] : d[hi];
  }
  draw(tNow) {
    const { ctx, w, h } = setupCanvas(this.canvas);
    const o = this.o;
    ctx.clearRect(0, 0, w, h);
    const L = 62, R = 12, T = 22, B = 22, pw = w - L - R, ph = h - T - B;
    const win = o.window, t0 = tNow - win;
    this.geo = { L, pw, t0, win };
    let m = 0;
    for (const d of this.data) if (d[0] >= t0) m = Math.max(m, Math.abs(d[1]));
    if (o.fixed) this.scale = o.fixed;
    else {
      const tgt = niceCeil(Math.max(m * 1.1, o.minScale));
      if (tgt > this.scale || tgt <= this.scale / 4.5) this.scale = tgt;
    }
    const sc = this.scale, [pf, pn] = siPrefix(sc);
    const X = t => L + (t - t0) / win * pw, Y = v => T + ph / 2 - v / sc * ph / 2;
    ctx.fillStyle = '#fff'; ctx.fillRect(L, T, pw, ph);
    ctx.font = '11px system-ui'; ctx.lineWidth = 1;
    // tidsakse
    const step = niceCeil(win / 7), dec = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
    ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillStyle = '#5b6478';
    for (let k = Math.ceil(t0 / step); k * step <= tNow + 1e-9; k++) {
      const tt = k * step, x = X(tt);
      ctx.strokeStyle = '#eef0f5'; ctx.beginPath(); ctx.moveTo(x, T); ctx.lineTo(x, T + ph); ctx.stroke();
      ctx.fillText(fmt(tt, dec) + ' s', x, T + ph + 4);
    }
    // værdiakse
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (const f of [-1, -0.5, 0, 0.5, 1]) {
      const y = Y(f * sc);
      ctx.strokeStyle = f === 0 ? '#9aa3b5' : '#e6e9f0';
      ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(L + pw, y); ctx.stroke();
      ctx.fillStyle = '#5b6478'; ctx.fillText(fmtNum(f * sc / pf), L - 6, y);
    }
    // kurve
    ctx.save(); ctx.beginPath(); ctx.rect(L, T, pw, ph); ctx.clip();
    ctx.strokeStyle = o.color; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.beginPath();
    let first = true;
    for (const d of this.data) {
      if (d[0] < t0 - win * 0.02) continue;
      const x = X(d[0]), y = Y(clamp(d[1], -sc * 1.05, sc * 1.05));
      if (first) { ctx.moveTo(x, y); first = false; } else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = '#c5cbd8'; ctx.strokeRect(L, T, pw, ph);
    // overskrift
    ctx.font = '600 12px system-ui'; ctx.fillStyle = o.color; ctx.textBaseline = 'alphabetic';
    drawRich(ctx, `${o.label} (${pn}${o.unit})`, L, T - 7, 'left');
    // markør eller nuværende værdi
    ctx.font = '12px system-ui'; ctx.fillStyle = '#1d2433';
    const ct = this.cursor.t;
    if (ct != null && ct >= t0 && ct <= tNow) {
      const d = this.valueAt(ct);
      const x = X(ct);
      ctx.strokeStyle = 'rgba(29,36,51,0.5)'; ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(x, T); ctx.lineTo(x, T + ph); ctx.stroke(); ctx.setLineDash([]);
      if (d) {
        ctx.fillStyle = o.color; ctx.beginPath(); ctx.arc(X(d[0]), Y(clamp(d[1], -sc, sc)), 4, 0, 7); ctx.fill();
        ctx.fillStyle = '#1d2433'; ctx.textAlign = 'right';
        ctx.fillText(`t = ${fmt(d[0], 3)} s:  ${fmtSI(d[1], o.unit)}`, L + pw, T - 7);
      }
    } else if (this.data.length) {
      ctx.textAlign = 'right';
      ctx.fillText(fmtSI(this.data[this.data.length - 1][1], o.unit), L + pw, T - 7);
    }
  }
}

/* Animationsløkke med begrænset tidsskridt */
function startLoop(fn) {
  let last = null, shown = false;
  function frame(now) {
    // første frame og frames med samme tidsstempel giver dt = 0 → spring fysikken over
    let dt = last === null ? 0 : (now - last) / 1000;
    last = now;
    if (!(dt > 0)) dt = 0;
    dt = Math.min(0.05, dt);
    try {
      if (dt > 0) fn(dt);
    } catch (err) {
      // vis fejlen på siden, så den kan rapporteres
      if (!shown) {
        shown = true;
        const box = document.createElement('div');
        box.style.cssText = 'position:fixed;left:12px;bottom:12px;max-width:520px;background:#fde3e5;color:#9b1f29;border:1px solid #e9a1a7;border-radius:8px;padding:8px 12px;font:13px system-ui;z-index:99';
        box.textContent = 'Fejl i simulationen: ' + err.message + ' – genindlæs siden (Ctrl+F5).';
        document.body.appendChild(box);
      }
      console.error(err);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
