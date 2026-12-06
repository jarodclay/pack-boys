// Instruction booklet: page list + canvas page composer (A4 landscape at 150 dpi).
import { tally } from '../engine/steps.js';
import { COLORS } from '../data/colors.js';
import { PARTS } from '../data/parts.js';
import { getBrand, DISCLAIMER } from '../brand.js';

export const PW = 1754, PHT = 1240;
export const FONT = 'Nunito, "Arial Rounded MT Bold", "Helvetica Neue", Arial, sans-serif';
const INK = '#16191D';
const CALLOUT_FILL = '#E6EFF8', CALLOUT_STROKE = '#A9C0D6';
const SUB_FILL = '#D3E5F6', SUB_STROKE = '#86ABCF', SUB_PAGE = '#EDF5FC';

export function buildPageList(model, opts = {}) {
  const pages = [{ type: 'cover' }, { type: 'intro' }];
  const steps = model.steps;
  const firstOfBag = new Set(model.bags.map(b => b.first));
  const small = s => s && s.parts.length <= 3 && s.kind !== 'attach';
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    if (firstOfBag.has(i)) pages.push({ type: 'bag', bag: s.bag });
    const n = steps[i + 1];
    if (opts.pairing !== false && small(s) && small(n) && !firstOfBag.has(i + 1) && n.kind === s.kind && n.sub === s.sub) {
      pages.push({ type: 'steps', steps: [i, i + 1] });
      i++;
    } else pages.push({ type: 'steps', steps: [i] });
  }
  pages.push({ type: 'done' });
  const inv = model.inventory;
  const per = 42;
  for (let i = 0; i < inv.length; i += per) pages.push({ type: 'inventory', from: i, to: Math.min(inv.length, i + per) });
  pages.push({ type: 'back' });
  pages.forEach((p, i) => (p.n = i + 1));
  return pages;
}

// ----------------------------------------------------------------- drawing helpers
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function text(ctx, s, x, y, size, weight = 800, color = INK, align = 'left', base = 'alphabetic') {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = base;
  ctx.fillText(s, x, y);
  return ctx.measureText(s).width;
}
function wrap(ctx, s, x, y, maxW, size, lh, weight = 600, color = INK) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  const words = String(s).split(/\s+/);
  let line = '', yy = y;
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (ctx.measureText(t).width > maxW && line) { ctx.fillText(line, x, yy); line = w; yy += lh; }
    else line = t;
  }
  if (line) ctx.fillText(line, x, yy);
  return yy + lh;
}

export function drawLogo(ctx, x, y, h, brand = getBrand(), onDark = false) {
  const s = h / 56;
  ctx.save();
  ctx.translate(x, y); ctx.scale(s, s);
  ctx.lineWidth = 3; ctx.strokeStyle = brand.ink; ctx.fillStyle = brand.color;
  rr(ctx, 9, 3, 13, 12, 3); ctx.fill(); ctx.stroke();
  rr(ctx, 30, 3, 13, 12, 3); ctx.fill(); ctx.stroke();
  rr(ctx, 2, 10, 48, 42, 9); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(0,0,0,.12)'; ctx.fillRect(4, 12, 44, 7);
  ctx.restore();
  return h * 1.12 + text(ctx, brand.name, x + h * 1.1, y + h * 0.74, h * 0.62, 900, onDark ? '#FFFFFF' : brand.ink);
}

export function drawBag(ctx, x, y, w, n, opts = {}) {
  const h = w * 1.18;
  ctx.save();
  ctx.translate(x, y);
  // body
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#F7FAFD'); g.addColorStop(1, '#DCE6EF');
  ctx.fillStyle = g; ctx.strokeStyle = '#7F95A8'; ctx.lineWidth = Math.max(2, w / 70);
  rr(ctx, 0, h * 0.1, w, h * 0.9, w * 0.08); ctx.fill(); ctx.stroke();
  // crimped seal
  ctx.fillStyle = '#C9D6E2';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.13);
  const teeth = 18;
  for (let i = 0; i <= teeth; i++) ctx.lineTo((i / teeth) * w, i % 2 ? 0 : h * 0.035);
  ctx.lineTo(w, h * 0.13); ctx.closePath(); ctx.fill(); ctx.stroke();
  // shine
  ctx.fillStyle = 'rgba(255,255,255,.65)';
  rr(ctx, w * 0.1, h * 0.2, w * 0.08, h * 0.6, w * 0.04); ctx.fill();
  // number
  text(ctx, String(n), w / 2, h * 0.68, w * (String(n).length > 1 ? 0.48 : 0.6), 900, opts.color || INK, 'center');
  ctx.restore();
  return h;
}

function drawRotate(ctx, x, y, r) {
  ctx.save();
  ctx.strokeStyle = '#1F5BB8'; ctx.fillStyle = '#1F5BB8'; ctx.lineWidth = r * 0.16; ctx.lineCap = 'round';
  for (const s of [0, Math.PI]) {
    ctx.beginPath(); ctx.arc(x, y, r, s + 0.25, s + Math.PI - 0.45); ctx.stroke();
    const a = s + Math.PI - 0.45, ax = x + Math.cos(a) * r, ay = y + Math.sin(a) * r;
    ctx.beginPath();
    ctx.moveTo(ax + Math.cos(a + 1.9) * r * 0.42, ay + Math.sin(a + 1.9) * r * 0.42);
    ctx.lineTo(ax + Math.cos(a - 0.3) * r * 0.42, ay + Math.sin(a - 0.3) * r * 0.42);
    ctx.lineTo(ax + Math.cos(a + 0.8) * r * 0.5, ay + Math.sin(a + 0.8) * r * 0.5);
    ctx.closePath(); ctx.fill();
  }
  text(ctx, '180°', x, y + r * 0.2, r * 0.5, 900, '#1F5BB8', 'center');
  ctx.restore();
}

function pageNumber(ctx, n, color = '#3A4048') {
  const right = n % 2 === 1;
  text(ctx, String(n), right ? PW - 60 : 60, PHT - 44, 30, 800, color, right ? 'right' : 'left');
}

function blit(ctx, src, x, y, w, h) {
  ctx.drawImage(src, 0, 0, src.width, src.height, x, y, w, h);
}

// Lay out callout items in rows; returns {w, h, place:[{x,y}]}
function layoutItems(items, maxW, gap = 18) {
  let x = 0, y = 0, rowH = 0, W = 0;
  const place = [];
  for (const it of items) {
    if (x > 0 && x + it.w > maxW) { x = 0; y += rowH + gap; rowH = 0; }
    place.push({ x, y });
    x += it.w + gap; rowH = Math.max(rowH, it.h); W = Math.max(W, x - gap);
  }
  return { w: W, h: y + rowH, place };
}

function calloutItems(R, list, scale) {
  return list.map(t => {
    const icon = R.partIcon(t.p, t.c, scale);
    return { icon, n: t.n, w: Math.max(icon.width, 56), h: icon.height + 34 };
  });
}

function drawCallout(ctx, R, list, x, y, maxW, opts = {}) {
  let scale = opts.scale || 30;
  let items, lay;
  for (let tries = 0; tries < 5; tries++) {
    items = calloutItems(R, list, scale);
    lay = layoutItems(items, maxW - 40);
    if (lay.h <= (opts.maxH || 420) || scale < 16) break;
    scale *= 0.8;
  }
  const pad = 20;
  const bw = lay.w + pad * 2, bh = lay.h + pad * 2;
  ctx.save();
  ctx.fillStyle = opts.fill || CALLOUT_FILL; ctx.strokeStyle = opts.stroke || CALLOUT_STROKE; ctx.lineWidth = 3;
  rr(ctx, x, y, bw, bh, 16); ctx.fill(); ctx.stroke();
  items.forEach((it, i) => {
    const px = x + pad + lay.place[i].x, py = y + pad + lay.place[i].y;
    ctx.drawImage(it.icon, px + (it.w - it.icon.width) / 2, py);
    text(ctx, it.n + 'x', px + 2, py + it.icon.height + 28, 26, 800, INK);
  });
  ctx.restore();
  return { w: bw, h: bh };
}

// ----------------------------------------------------------------- page renderers
export async function renderPage(page, env) {
  const c = document.createElement('canvas');
  c.width = PW; c.height = PHT;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, PW, PHT);
  const fn = { cover: pCover, intro: pIntro, bag: pBag, steps: pSteps, done: pDone, inventory: pInventory, back: pBack }[page.type];
  await fn(ctx, page, env);
  return c;
}

function themeBg(ctx, model, x = 0, y = 0, w = PW, h = PHT) {
  const t = model.theme;
  ctx.fillStyle = t.color; ctx.fillRect(x, y, w, h);
  const g = ctx.createRadialGradient(x + w * 0.62, y + h * 0.52, 40, x + w * 0.62, y + h * 0.52, w * 0.62);
  g.addColorStop(0, 'rgba(255,255,255,.28)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
}

async function pCover(ctx, page, { R, model }) {
  const brand = getBrand();
  const t = model.theme;
  themeBg(ctx, model);
  // accent band
  ctx.save();
  ctx.fillStyle = t.accent;
  ctx.beginPath(); ctx.moveTo(0, PHT - 210); ctx.lineTo(PW * 0.48, PHT - 210); ctx.lineTo(PW * 0.43, PHT); ctx.lineTo(0, PHT); ctx.closePath(); ctx.fill();
  ctx.restore();
  // floor glow + model
  const mw = 1180, mh = 960;
  const mx = PW - mw - 40, my = 150;
  const sh = ctx.createRadialGradient(mx + mw / 2, my + mh * 0.86, 10, mx + mw / 2, my + mh * 0.86, mw * 0.5);
  sh.addColorStop(0, 'rgba(0,0,0,.38)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save(); ctx.translate(mx + mw / 2, my + mh * 0.86); ctx.scale(1, 0.22); ctx.translate(-(mx + mw / 2), -(my + mh * 0.86));
  ctx.fillStyle = sh; ctx.fillRect(mx, my + mh * 0.5, mw, mh * 0.75); ctx.restore();
  blit(ctx, R.renderFull(mw, mh, { pad: 0.03 }), mx, my, mw, mh);
  // brand + theme
  drawLogo(ctx, 64, 56, 72, brand, true);
  ctx.font = `900 30px ${FONT}`;
  const tw = ctx.measureText(t.name.toUpperCase()).width;
  ctx.fillStyle = t.accent; rr(ctx, PW - tw - 64 - 48, 66, tw + 48, 54, 27); ctx.fill();
  text(ctx, t.name.toUpperCase(), PW - 64 - 24, 104, 30, 900, t.color, 'right');
  // title block
  let y = 300;
  ctx.font = `900 92px ${FONT}`;
  const words = model.name.split(' ');
  let line = '';
  const lines = [];
  for (const w of words) { const tt = line ? line + ' ' + w : w; if (ctx.measureText(tt).width > 640 && line) { lines.push(line); line = w; } else line = tt; }
  if (line) lines.push(line);
  const fs = lines.length > 3 ? 70 : 92;
  for (const l of lines.slice(0, 4)) { text(ctx, l, 64, y, fs, 900, '#FFFFFF'); y += fs * 1.02; }
  if (model.subtitle) wrap(ctx, model.subtitle, 66, y + 18, 600, 32, 40, 700, 'rgba(255,255,255,.82)');
  // set number, pieces, age
  text(ctx, model.setNumber, 64, PHT - 104, 86, 900, t.color);
  text(ctx, `${model.parts.length.toLocaleString()} pcs`, 64, PHT - 50, 34, 800, t.color);
  ctx.fillStyle = '#FFFFFF'; rr(ctx, 360, PHT - 182, 132, 132, 18); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 5; rr(ctx, 360, PHT - 182, 132, 132, 18); ctx.stroke();
  text(ctx, model.age, 426, PHT - 96, 54, 900, INK, 'center');
}

async function pIntro(ctx, page, { R, model }) {
  const brand = getBrand();
  text(ctx, 'Before you build', 70, 120, 64, 900);
  wrap(ctx, model.description || 'A fan-designed model. Open one numbered bag at a time and follow the steps in order.', 72, 180, 760, 28, 40, 600, '#3A4048');
  // back view render
  const rw = 820, rh = 700;
  ctx.fillStyle = '#F2F5F8'; rr(ctx, 60, 330, rw + 20, rh + 20, 24); ctx.fill();
  blit(ctx, R.renderFull(rw, rh, { view: 'back', pad: 0.05 }), 70, 340, rw, rh);
  // bags
  const x = 960;
  text(ctx, 'In this set', x, 120, 40, 900);
  let y = 160;
  const cols = model.bags.length > 8 ? 2 : 1;
  const colW = cols === 2 ? 380 : 720;
  model.bags.forEach((bag, i) => {
    const cx = x + (cols === 2 ? (i % 2) * colW : 0);
    const cy = y + Math.floor(i / cols) * 96;
    drawBag(ctx, cx, cy, 62, bag.n);
    text(ctx, bag.title || `Bag ${bag.n}`, cx + 84, cy + 34, 24, 800);
    text(ctx, `${bag.parts.length} pieces · steps ${bag.first + 1}–${bag.last + 1}`, cx + 84, cy + 66, 21, 600, '#5A626C');
  });
  y += Math.ceil(model.bags.length / cols) * 96 + 30;
  const colorsUsed = new Set(model.parts.map(p => p.c)).size;
  const tips = [
    `${model.parts.length.toLocaleString()} pieces in ${colorsUsed} colours, ${model.inventory.length} different elements.`,
    'Sort your pieces into the numbered bags first. The Bags tab has a checklist and printable labels.',
    'Each step shows only the new pieces in the blue box. Find them, then match the picture.',
    'When you see the turn arrow, spin the model around to the back.',
  ];
  for (const tip of tips) {
    if (y > PHT - 200) break;
    ctx.fillStyle = brand.color; ctx.beginPath(); ctx.arc(x + 10, y + 10, 9, 0, Math.PI * 2); ctx.fill();
    y = wrap(ctx, tip, x + 34, y + 18, 700, 24, 34, 600, '#2C3238') + 10;
  }
  wrap(ctx, DISCLAIMER, 72, PHT - 90, 1500, 17, 24, 600, '#8A929B');
  pageNumber(ctx, page.n);
}

async function pBag(ctx, page, { R, model }) {
  const bag = model.bags.find(b => b.n === page.bag);
  drawBag(ctx, 110, 210, 470, bag.n);
  text(ctx, `Bag ${bag.n}`, 680, 250, 76, 900);
  wrap(ctx, bag.title || '', 682, 310, 980, 36, 44, 700, '#3A4048');
  text(ctx, `${bag.parts.length} pieces · steps ${bag.first + 1}–${bag.last + 1}`, 682, 400, 28, 700, '#5A626C');
  // mini inventory
  const list = tally(model.parts, bag.parts).sort((a, b) => a.c.localeCompare(b.c) || a.p.localeCompare(b.p));
  const x0 = 680, y0 = 450, cellW = 128, cellH = 112, cols = 8, maxRows = 6;
  list.slice(0, cols * maxRows).forEach((t, i) => {
    const cx = x0 + (i % cols) * cellW, cy = y0 + Math.floor(i / cols) * cellH;
    const icon = R.partIcon(t.p, t.c, 22);
    const s = Math.min(1, 96 / icon.width, 70 / icon.height);
    ctx.drawImage(icon, cx + (cellW - icon.width * s) / 2 - 10, cy + (72 - icon.height * s) / 2, icon.width * s, icon.height * s);
    text(ctx, t.n + 'x', cx + 6, cy + 98, 22, 800);
  });
  if (list.length > cols * maxRows) text(ctx, `+ ${list.length - cols * maxRows} more elements`, x0, y0 + maxRows * cellH + 20, 24, 700, '#5A626C');
  pageNumber(ctx, page.n);
}

async function pSteps(ctx, page, env) {
  const { model } = env;
  const first = model.steps[page.steps[0]];
  if (first.kind === 'sub') {
    ctx.fillStyle = SUB_PAGE; ctx.fillRect(0, 0, PW, PHT);
    ctx.strokeStyle = SUB_STROKE; ctx.lineWidth = 6; rr(ctx, 26, 26, PW - 52, PHT - 52, 28); ctx.stroke();
    const sub = model.subs[first.sub];
    if (sub.mult > 1) {
      ctx.fillStyle = '#FFFFFF'; rr(ctx, PW - 240, PHT - 150, 170, 90, 18); ctx.fill(); ctx.strokeStyle = SUB_STROKE; ctx.lineWidth = 4; ctx.stroke();
      text(ctx, sub.mult + 'x', PW - 155, PHT - 86, 56, 900, INK, 'center');
    }
  }
  const n = page.steps.length;
  const top = 50, bottom = PHT - 80;
  const areaW = (PW - 100) / n;
  page.steps.forEach((si, k) => drawStepArea(ctx, env, si, { x: 50 + k * areaW, y: top, w: areaW - (n > 1 ? 20 : 0), h: bottom - top }));
  if (n > 1) { ctx.strokeStyle = '#D5DCE3'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(PW / 2, 90); ctx.lineTo(PW / 2, PHT - 120); ctx.stroke(); }
  // bag badge
  if (first.bag) { drawBag(ctx, PW - 112, 40, 58, first.bag); }
  pageNumber(ctx, page.n);
}

function drawStepArea(ctx, env, si, A) {
  const { R, model, opts = {} } = env;
  const s = model.steps[si];
  const numSize = A.w < 1000 ? 76 : 92;
  const numW = text(ctx, String(si + 1), A.x + 14, A.y + numSize * 0.92, numSize, 900);
  let calloutH = 0;
  const cx = A.x + numW + 40;
  const maxCW = Math.min(A.w - numW - 180, A.w * 0.72);
  const sub = s.sub !== undefined ? model.subs[s.sub] : null;
  if (s.kind === 'attach' && sub && !sub.compact) {
    const iw = 240, ih = 190;
    ctx.fillStyle = CALLOUT_FILL; ctx.strokeStyle = CALLOUT_STROKE; ctx.lineWidth = 3;
    rr(ctx, cx, A.y + 10, iw + 40, ih + 66, 16); ctx.fill(); ctx.stroke();
    blit(ctx, R.renderSet('sub' + sub.id, sub.parts, iw, ih), cx + 20, A.y + 24, iw, ih);
    text(ctx, sub.mult + 'x', cx + 22, A.y + ih + 58, 28, 800);
    calloutH = ih + 76;
  } else if (s.kind !== 'attach' || !sub?.compact) {
    const list = tally(model.parts, s.parts).sort((a, b) => (PARTS[b.p].w * PARTS[b.p].d) - (PARTS[a.p].w * PARTS[a.p].d));
    const r = drawCallout(ctx, R, list, cx, A.y + 10, maxCW, { maxH: A.h * 0.34 });
    calloutH = r.h + 10;
  }
  let ry = A.y + Math.max(numSize + 10, calloutH + 20);
  let rx = A.x, rw = A.w, rh = A.y + A.h - ry;
  // compact sub-assembly panel
  if (s.kind === 'attach' && sub?.compact) {
    const pw = Math.min(560, A.w * 0.36);
    const px = A.x + A.w - pw, py = A.y + 10;
    const nSub = sub.substeps.length;
    const ph = Math.min(A.h - 40, 120 + nSub * 300);
    ctx.fillStyle = SUB_FILL; ctx.strokeStyle = SUB_STROKE; ctx.lineWidth = 4;
    rr(ctx, px, py, pw, ph, 22); ctx.fill(); ctx.stroke();
    const slotH = (ph - 30) / nSub;
    let acc = [];
    sub.substeps.forEach((ss, k) => {
      acc = acc.concat(ss);
      const sy = py + 16 + k * slotH;
      text(ctx, String(k + 1), px + 22, sy + 46, 44, 900);
      const list = tally(model.parts, ss);
      const cr = drawCallout(ctx, R, list, px + 74, sy + 6, pw - 100, { scale: 22, maxH: slotH * 0.42, fill: '#FFFFFF' });
      const iw = pw - 60, ih = Math.max(60, slotH - cr.h - 28);
      blit(ctx, R.renderSet('subacc' + sub.id + '_' + k, acc, iw, ih), px + 30, sy + cr.h + 14, iw, ih);
    });
    if (sub.mult > 1) {
      ctx.fillStyle = '#FFFFFF'; rr(ctx, px + pw - 120, py + ph - 76, 100, 60, 14); ctx.fill(); ctx.stroke();
      text(ctx, sub.mult + 'x', px + pw - 70, py + ph - 32, 38, 900, INK, 'center');
    }
    rw = A.w - pw - 30;
    ry = Math.max(ry, A.y + numSize + 30);
    rh = A.y + A.h - ry;
  }
  const img = R.renderStep(si, Math.round(rw), Math.round(rh), { highlight: opts.highlight });
  blit(ctx, img, rx, ry, rw, rh);
  const prev = si > 0 ? model.steps[si - 1] : null;
  if (s.kind !== 'sub' && prev && prev.kind !== 'sub' && (prev.view || 'front') !== (s.view || 'front')) {
    drawRotate(ctx, rx + rw - 120, ry + 70, 56);
  }
}

async function pDone(ctx, page, { R, model }) {
  themeBg(ctx, model, 0, 0, PW, PHT);
  text(ctx, 'Build complete!', 70, 130, 76, 900, '#FFFFFF');
  text(ctx, `${model.name} · ${model.parts.length.toLocaleString()} pieces`, 72, 190, 32, 700, 'rgba(255,255,255,.85)');
  blit(ctx, R.renderFull(1000, 920, { pad: 0.04 }), 40, 250, 1000, 920);
  ctx.fillStyle = 'rgba(255,255,255,.14)'; rr(ctx, 1080, 300, 620, 560, 30); ctx.fill();
  blit(ctx, R.renderFull(600, 540, { view: 'back', pad: 0.06 }), 1090, 310, 600, 540);
  text(ctx, 'From the back', 1110, 910, 28, 800, 'rgba(255,255,255,.85)');
  pageNumber(ctx, page.n, 'rgba(255,255,255,.8)');
}

async function pInventory(ctx, page, { R, model }) {
  text(ctx, 'Parts list', 70, 110, 56, 900);
  text(ctx, `${model.parts.length.toLocaleString()} pieces · ${model.inventory.length} elements`, 72, 156, 26, 700, '#5A626C');
  const cols = 7, cellW = (PW - 140) / cols, cellH = 150, x0 = 70, y0 = 190;
  model.inventory.slice(page.from, page.to).forEach((t, i) => {
    const cx = x0 + (i % cols) * cellW, cy = y0 + Math.floor(i / cols) * cellH;
    ctx.fillStyle = '#F3F6F9'; rr(ctx, cx + 4, cy + 4, cellW - 8, cellH - 8, 14); ctx.fill();
    const icon = R.partIcon(t.p, t.c, 26);
    const s = Math.min(1, (cellW - 40) / icon.width, 78 / icon.height);
    ctx.drawImage(icon, cx + (cellW - icon.width * s) / 2, cy + 14 + (78 - icon.height * s) / 2, icon.width * s, icon.height * s);
    text(ctx, t.n + 'x', cx + 18, cy + 40, 26, 900);
    text(ctx, `${t.p} · ${COLORS[t.c].name}`, cx + cellW / 2, cy + 118, 17, 700, '#3A4048', 'center');
    ctx.font = `600 15px ${FONT}`;
    let nm = PARTS[t.p].name;
    while (ctx.measureText(nm).width > cellW - 24 && nm.length > 4) nm = nm.slice(0, -2);
    text(ctx, nm === PARTS[t.p].name ? nm : nm + '…', cx + cellW / 2, cy + 138, 15, 600, '#6A727B', 'center');
  });
  pageNumber(ctx, page.n);
}

async function pBack(ctx, page, { R, model }) {
  const brand = getBrand();
  themeBg(ctx, model);
  blit(ctx, R.renderFull(860, 700, { pad: 0.05 }), (PW - 860) / 2, 190, 860, 700);
  drawLogo(ctx, PW / 2 - 200, 70, 64, brand, true);
  text(ctx, model.name, PW / 2, 960, 48, 900, '#FFFFFF', 'center');
  text(ctx, `${model.setNumber} · ${model.parts.length.toLocaleString()} pcs · ${model.age}`, PW / 2, 1010, 28, 700, 'rgba(255,255,255,.8)', 'center');
  text(ctx, `Designed with ${brand.name} ${brand.product}`, PW / 2, 1110, 22, 700, 'rgba(255,255,255,.65)', 'center');
  wrap(ctx, DISCLAIMER, 360, 1150, PW - 720, 16, 22, 600, 'rgba(255,255,255,.55)');
}
