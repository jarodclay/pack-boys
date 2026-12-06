// Parts lists, BrickLink wanted list, LDraw model, zip packaging, PDFs.
import { jsPDF } from 'jspdf';
import { COLORS } from '../data/colors.js';
import { PARTS, footprint } from '../data/parts.js';
import { getBrand } from '../brand.js';

const csvCell = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };

export function partsCSV(model) {
  const rows = [['Part', 'Name', 'Color', 'BrickLink color id', 'LDraw color', 'Quantity', 'Bags']];
  for (const t of model.inventory) {
    const bags = [...new Set(model.parts.filter(p => p.p === t.p && p.c === t.c).map(p => p.bag))].sort((a, b) => a - b).join(' ');
    rows.push([t.p, PARTS[t.p].name, COLORS[t.c].name, COLORS[t.c].bl, COLORS[t.c].ld, t.n, bags]);
  }
  return rows.map(r => r.map(csvCell).join(',')).join('\n') + '\n';
}

export function bagsCSV(model) {
  const rows = [['Bag', 'Part', 'Name', 'Color', 'Quantity']];
  for (const bag of model.bags) {
    const m = new Map();
    for (const pi of bag.parts) { const p = model.parts[pi]; const k = p.p + '|' + p.c; m.set(k, (m.get(k) || 0) + 1); }
    for (const [k, n] of [...m].sort()) { const [p, c] = k.split('|'); rows.push([bag.n, p, PARTS[p].name, COLORS[c].name, n]); }
  }
  return rows.map(r => r.map(csvCell).join(',')).join('\n') + '\n';
}

export function bricklinkXML(model) {
  const items = model.inventory.map(t => `  <ITEM>\n    <ITEMTYPE>P</ITEMTYPE>\n    <ITEMID>${t.p}</ITEMID>\n    <COLOR>${COLORS[t.c].bl}</COLOR>\n    <MINQTY>${t.n}</MINQTY>\n  </ITEM>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<INVENTORY>\n${items.join('\n')}\n</INVENTORY>\n`;
}

// LDraw: 20 LDU per stud, 8 LDU per plate, -Y is up. Our (x, y, z) -> (x, -y, -z) keeps handedness.
export function ldraw(model) {
  const name = (model.name || 'model').replace(/[^\w\- ]+/g, '').trim() || 'model';
  const lines = [`0 ${name}`, `0 Name: ${name}.ldr`, `0 Author: ${getBrand().name} ${getBrand().product}`, '0 !LICENSE Fan-designed model', ''];
  const order = model.parts.map((p, i) => i).filter(i => model.parts[i].step !== undefined).sort((a, b) => model.parts[a].step - model.parts[b].step);
  let cur = -1;
  for (const i of order) {
    const p = model.parts[i];
    if (cur !== -1 && p.step !== cur) lines.push('0 STEP');
    cur = p.step;
    const def = PARTS[p.p];
    const [fw, fd] = footprint(def, p.r);
    const X = (p.x + fw / 2) * 20, Y = -(p.y + def.h) * 8, Z = -(p.z + fd / 2) * 20;
    const a = (p.r * Math.PI) / 2, c = Math.round(Math.cos(a)), s = Math.round(Math.sin(a));
    const fmt = v => (Math.abs(v) < 1e-9 ? 0 : +v.toFixed(2));
    lines.push(`1 ${COLORS[p.c].ld} ${fmt(X)} ${fmt(Y)} ${fmt(Z)} ${c} 0 ${s} 0 1 0 ${-s} 0 ${c} ${def.ld}`);
  }
  lines.push('0 STEP', '');
  return lines.join('\r\n');
}

// ---------------------------------------------------------------- zip (store only)
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(buf) { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

export function makeZip(files) {
  const enc = new TextEncoder();
  const chunks = [], central = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
    const crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
    lh.setUint16(10, 0, true); lh.setUint16(12, 0x21, true); lh.setUint32(14, crc, true);
    lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
    chunks.push(new Uint8Array(lh.buffer), name, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
    ch.setUint16(10, 0, true); ch.setUint16(12, 0, true); ch.setUint16(14, 0x21, true); ch.setUint32(16, crc, true);
    ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true);
    ch.setUint32(42, offset, true);
    central.push(new Uint8Array(ch.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((a, c) => a + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
  return new Blob([...chunks, ...central, new Uint8Array(end.buffer)], { type: 'application/zip' });
}

export function slug(s) { return String(s || 'set').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'set'; }

export function builderFilesZip(model, extra = []) {
  const base = slug(model.name);
  return makeZip([
    { name: `${base}.ldr`, data: ldraw(model) },
    { name: `${base}-bricklink-wanted-list.xml`, data: bricklinkXML(model) },
    { name: `${base}-parts.csv`, data: partsCSV(model) },
    { name: `${base}-bags.csv`, data: bagsCSV(model) },
    { name: `${base}-scene.json`, data: JSON.stringify(model.spec, (k, v) => (typeof v === 'function' ? undefined : v), 2) },
    { name: 'README.txt', data: `${model.name} (${model.setNumber})\n\n- ${base}.ldr opens in LDraw tools such as BrickLink Studio, LDCad or LeoCAD.\n- Upload the XML to a BrickLink wanted list (or Rebrickable) to buy the parts.\n- The CSVs list every part and which bag it belongs to.\n- ${base}-scene.json can be loaded back into ${getBrand().product}.\n` },
    ...extra,
  ]);
}

// ---------------------------------------------------------------- PDFs
export async function pagesToPDF(canvases, onProgress) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4', compress: true });
  for (let i = 0; i < canvases.length; i++) {
    if (i) doc.addPage('a4', 'landscape');
    const c = await canvases[i]();
    doc.addImage(c.toDataURL('image/jpeg', 0.86), 'JPEG', 0, 0, 842, 595, undefined, 'FAST');
    onProgress && onProgress(i + 1, canvases.length);
    if (i % 4 === 3) await new Promise(r => setTimeout(r, 0));
  }
  return doc.output('blob');
}

export function bagLabelsPDF(model) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const brand = getBrand();
  const W = 90, H = 62, mx = 12, my = 16, gx = 6, gy = 6;
  model.bags.forEach((bag, i) => {
    const k = i % 8;
    if (i && k === 0) doc.addPage();
    const x = mx + (k % 2) * (W + gx), y = my + Math.floor(k / 2) * (H + gy);
    doc.setDrawColor(150); doc.setLineDashPattern([1.5, 1.5], 0); doc.roundedRect(x, y, W, H, 4, 4); doc.setLineDashPattern([], 0);
    doc.setFillColor(model.theme.color); doc.roundedRect(x + 4, y + 4, 30, H - 8, 3, 3, 'F');
    doc.setTextColor('#FFFFFF'); doc.setFont('helvetica', 'bold'); doc.setFontSize(bag.n > 9 ? 44 : 54);
    doc.text(String(bag.n), x + 19, y + H / 2 + 7, { align: 'center' });
    doc.setTextColor('#16191D'); doc.setFontSize(9); doc.text(brand.name, x + 38, y + 11);
    doc.setFontSize(13); doc.text(doc.splitTextToSize(model.name, W - 42).slice(0, 2), x + 38, y + 19);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
    doc.text(doc.splitTextToSize(bag.title || '', W - 42).slice(0, 2), x + 38, y + 33);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10);
    doc.text(`${bag.parts.length} pieces`, x + 38, y + 47);
    doc.setFont('helvetica', 'normal');
    doc.text(`Steps ${bag.first + 1}-${bag.last + 1}  ·  Set ${model.setNumber}`, x + 38, y + 54);
  });
  return doc.output('blob');
}
