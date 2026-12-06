// App shell: routing, home shelf, set view (booklet, 3D, parts, bags, files), create, settings.
import { getBrand, setBrand, logoSVG, DISCLAIMER } from './brand.js';
import { THEMES } from './engine/model.js';
import { COLORS, MOSAIC_PALETTE } from './data/colors.js';
import { PARTS } from './data/parts.js';
import { quantize } from './engine/mosaic.js';
import { LIBRARY } from './scenes/library.js';
import { allScenes, creationsList, sceneById, isCreation, saveCreation, deleteCreation, getModel, prefs, savePrefs, ls } from './app/store.js';
import { requestThumb, clearThumbs, Booklet } from './app/services.js';
import { saveFile, copyText } from './util/download.js';
import { partsCSV, bagsCSV, bricklinkXML, builderFilesZip, pagesToPDF, bagLabelsPDF, slug } from './export/exports.js';
import { designScene, aiAvailable, getApiKey, setApiKey, sanitizeSpec } from './ai/designer.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = $('#app');
const fmt = n => n.toLocaleString('en-US');
const CAT_LABEL = { landmark: 'Landmarks', movie: 'Screen Scenes', tv: 'Screen Scenes', place: 'Hometown', custom: 'Creator Lab', mosaic: 'Brick Art' };
const themeOf = spec => THEMES[spec.category] || THEMES.custom;

// ---------------------------------------------------------------- chrome
function applyBrand() {
  const b = getBrand();
  document.documentElement.style.setProperty('--brand', b.color);
  $('#logo').innerHTML = logoSVG(34, b);
  $('#product').textContent = b.product;
  $('#disclaimer').textContent = DISCLAIMER;
  document.title = `${b.product} · ${b.name}`;
}
let toastT;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2800);
}
function modal(html, onMount) {
  const root = $('#modal-root');
  root.innerHTML = `<div class="scrim"><div class="modal" role="dialog" aria-modal="true">${html}</div></div>`;
  const scrim = root.firstElementChild;
  const close = () => { root.innerHTML = ''; document.removeEventListener('keydown', onKey); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  scrim.addEventListener('click', e => { if (e.target === scrim) close(); });
  $$('[data-close]', scrim).forEach(b => b.addEventListener('click', close));
  onMount && onMount(scrim, close);
  ($('input,textarea,button.btn', scrim) || scrim).focus();
  return close;
}
function confirmBox(title, body, okLabel = 'OK') {
  return new Promise(res => {
    modal(`<header><h2>${esc(title)}</h2><button class="x" data-close aria-label="Close">×</button></header><p>${esc(body)}</p>
      <div class="row" style="justify-content:flex-end"><button class="btn ghost" data-close>Cancel</button><button class="btn primary" id="ok">${esc(okLabel)}</button></div>`,
    (el, close) => { $('#ok', el).onclick = () => { close(); res(true); }; $$('[data-close]', el).forEach(b => b.addEventListener('click', () => res(false))); });
  });
}
async function doSave(name, data) {
  try {
    const r = await saveFile(name, data);
    if (r === 'saved') toast('Saved ' + name);
  } catch (e) { toast(e.message); }
}

// ---------------------------------------------------------------- router
let cleanup = null;
function route() {
  if (cleanup) { try { cleanup(); } catch {} cleanup = null; }
  const h = location.hash.replace(/^#/, '');
  $$('.nav a').forEach(a => a.classList.toggle('on', a.dataset.nav === (h.startsWith('set-') ? 'home' : h || 'home')));
  if (h === 'create') renderCreate();
  else if (h.startsWith('set-')) renderSet(h.slice(4));
  else renderHome();
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);

// ---------------------------------------------------------------- home
let filter = 'all';
function thumbImg(spec, el, prio) {
  requestThumb(spec, url => {
    if (!url || !el.isConnected) return;
    el.innerHTML = `<img alt="" src="${url}">`;
  }, prio);
}
function card(spec) {
  const t = themeOf(spec);
  return `<a class="card" href="#set-${esc(spec.id)}" style="--th:${t.color}">
    <div class="art" data-thumb="${esc(spec.id)}"><div class="ph">Building box art…</div></div>
    <div class="meta"><div class="k"><span class="tag">${esc(CAT_LABEL[spec.category] || 'Creator Lab')}</span><span data-pc="${esc(spec.id)}"></span></div>
    <h3>${esc(spec.name)}</h3><p class="small">${esc(spec.subtitle || '')}</p></div></a>`;
}
function renderHome() {
  const mine = creationsList();
  const featured = mine[0] || LIBRARY[0];
  const ft = themeOf(featured);
  app.innerHTML = `
  <section class="hero"><div class="wrap hero-in">
    <div>
      <h1>Turn any photo into a brick model with real instructions</h1>
      <p class="lead">Upload a picture of a place, a vehicle, a film set or a TV scene. ${esc(getBrand().product)} designs the model, sorts every piece into numbered bags and prints a step-by-step booklet, parts list and buying list.</p>
      <div class="row"><a class="btn primary" href="#create">Upload a photo</a><a class="btn dark" href="#create" data-mode="describe">Describe a scene</a></div>
      <div class="facts"><div><b>Bags</b>numbered in build order</div><div><b>Booklet</b>page by page, PDF</div><div><b>Parts</b>BrickLink and LDraw files</div></div>
    </div>
    <div class="boxart"><div class="box3d"><div class="face" id="hero-art" style="background:${ft.color}"></div><div class="side" style="background:${ft.color}">${esc(featured.name)}</div></div>
      <div class="hero-cap"><span>${esc(featured.name)}</span><a href="#set-${esc(featured.id)}" style="font-weight:900">Open the set →</a></div></div>
  </div></section>
  <section class="band"><div class="wrap">
    <div class="bar"><h2>${mine.length ? 'Your sets and the starter shelf' : 'Starter shelf'}</h2>
      <div class="chips" role="tablist">${[['all', 'All'], ['mine', 'My builds'], ['landmark', 'Landmarks'], ['screen', 'Screen Scenes'], ['place', 'Hometown']].map(([k, l]) => `<button class="chip ${filter === k ? 'on' : ''}" data-f="${k}">${l}</button>`).join('')}</div></div>
    <div class="grid" id="grid"></div>
  </div></section>`;
  $$('[data-mode]').forEach(a => a.addEventListener('click', () => { createMode = a.dataset.mode; }));
  $('.hero .btn.primary').addEventListener('click', () => { createMode = 'photo'; });
  thumbImg(featured, $('#hero-art'), 10);
  const drawGrid = () => {
    const list = allScenes().filter(s => filter === 'all' || (filter === 'mine' ? isCreation(s.id) : filter === 'screen' ? ['movie', 'tv'].includes(s.category) : s.category === filter));
    const g = $('#grid');
    g.innerHTML = (filter === 'all' || filter === 'mine' ? `<a class="new-card" href="#create"><div><b>+</b>Make a new set<br><span class="small">from a photo or an idea</span></div></a>` : '') +
      (list.length ? list.map(card).join('') : (filter === 'mine' ? '' : '<div class="empty">Nothing here yet.</div>'));
    $$('[data-thumb]', g).forEach((el, i) => { const s = sceneById(el.dataset.thumb); if (s) thumbImg(s, el, -i); });
    $$('[data-pc]', g).forEach(el => {
      const s = sceneById(el.dataset.pc);
      setTimeout(() => { try { if (el.isConnected) el.textContent = fmt(getModel(s).parts.length) + ' pcs'; } catch {} }, 50);
    });
  };
  $$('.chip[data-f]').forEach(b => b.addEventListener('click', () => { filter = b.dataset.f; $$('.chip[data-f]').forEach(x => x.classList.toggle('on', x === b)); drawGrid(); }));
  drawGrid();
}

// ---------------------------------------------------------------- set view
let setTab = 'book';
function bagSVG(n, color) {
  return `<svg viewBox="0 0 76 92" aria-hidden="true"><path d="M6 10 Q38 2 70 10 L68 86 Q38 92 8 86 Z" fill="#fff" stroke="#9aa3ad" stroke-width="2.5"/>
  <path d="M6 10 Q38 2 70 10 L70 18 Q38 11 6 18 Z" fill="#e5e8ec" stroke="#9aa3ad" stroke-width="2"/>
  <text x="38" y="66" text-anchor="middle" font-family="Nunito, sans-serif" font-weight="900" font-size="${n > 9 ? 30 : 38}" fill="${color}">${n}</text></svg>`;
}
function renderSet(id) {
  const spec = sceneById(id);
  if (!spec) { app.innerHTML = `<div class="wrap band"><div class="empty"><h2>That set isn't here</h2><p>It may have been made in another browser. <a href="#home">Back to the sets</a></p></div></div>`; return; }
  let model;
  try { model = getModel(spec); } catch (e) {
    app.innerHTML = `<div class="wrap band"><div class="err">This set could not be built: ${esc(e.message)}</div></div>`; return;
  }
  const t = model.theme;
  const mine = isCreation(id);
  const book = new Booklet(model);
  let viewer = null;
  app.innerHTML = `
  <section class="sethead" style="--th:${t.color}"><div class="wrap sethead-in">
    <div class="art" id="set-art"></div>
    <div>
      <a class="back" href="#home">← All sets</a>
      <div class="num"><span class="tag" style="background:${t.accent};color:#111">${esc(CAT_LABEL[model.category] || 'Creator Lab')}</span><span>Set ${esc(model.setNumber)}</span><span>Ages ${esc(model.age)}</span></div>
      <h1>${esc(model.name)}</h1>
      <p class="sub">${esc(model.subtitle)}</p>
      <div class="stats">
        <div class="stat"><b>${fmt(model.parts.length)}</b><span>pieces</span></div>
        <div class="stat"><b>${model.bags.length}</b><span>bags</span></div>
        <div class="stat"><b>${model.steps.length}</b><span>steps</span></div>
        <div class="stat"><b>${model.inventory.length}</b><span>part types</span></div>
      </div>
      <div class="row"><button class="btn yellow" data-go="book">Start building</button><button class="btn ghost" id="pdf-top">Save instructions (PDF)</button>${mine ? `<button class="btn ghost" id="refine">Change it with Claude</button><button class="btn ghost" id="del">Delete</button>` : ''}</div>
    </div>
  </div></section>
  <nav class="tabs"><div class="wrap tabs-in" role="tablist">
    ${[['book', 'Instructions'], ['3d', '3D model'], ['parts', 'Parts list'], ['bags', 'Bags'], ['files', 'Files']].map(([k, l]) => `<button class="tab" role="tab" data-tab="${k}">${l}</button>`).join('')}
  </div></nav>
  <div class="wrap panel" id="panel"></div>`;
  requestThumb(spec, url => { const el = $('#set-art'); if (url && el) el.innerHTML = `<img alt="Box art for ${esc(model.name)}" src="${url}">`; }, 20);

  const panel = $('#panel');
  let keyHandler = null;
  const show = tab => {
    setTab = tab;
    $$('.tab').forEach(b => { b.classList.toggle('on', b.dataset.tab === tab); b.setAttribute('aria-selected', b.dataset.tab === tab); });
    if (viewer) { viewer.dispose(); viewer = null; }
    if (keyHandler) { document.removeEventListener('keydown', keyHandler); keyHandler = null; }
    if (tab === 'book') keyHandler = bookTab(panel, model, book);
    else if (tab === '3d') viewer = viewerTab(panel, model);
    else if (tab === 'parts') partsTab(panel, model, book);
    else if (tab === 'bags') bagsTab(panel, model, book);
    else filesTab(panel, model, book);
    if (keyHandler) document.addEventListener('keydown', keyHandler);
  };
  $$('.tab').forEach(b => b.addEventListener('click', () => show(b.dataset.tab)));
  $$('[data-go]').forEach(b => b.addEventListener('click', () => { show(b.dataset.go); $('.tabs').scrollIntoView({ behavior: 'smooth' }); }));
  $('#pdf-top').addEventListener('click', e => savePDF(model, book, e.currentTarget));
  if (mine) {
    $('#del').addEventListener('click', async () => {
      if (await confirmBox('Delete this set?', `"${model.name}" will be removed from this browser.`, 'Delete')) { deleteCreation(id); location.hash = '#home'; }
    });
    $('#refine').addEventListener('click', () => refineDialog(spec));
  }
  show(setTab === 'book' || setTab === '3d' || setTab === 'parts' || setTab === 'bags' || setTab === 'files' ? setTab : 'book');
  cleanup = () => { if (viewer) viewer.dispose(); if (keyHandler) document.removeEventListener('keydown', keyHandler); book.dispose(); };
}

async function savePDF(model, book, btn) {
  const label = btn.textContent;
  btn.disabled = true;
  try {
    await book.ready;
    const thunks = book.pages.map((_, i) => () => book.canvas(i));
    const blob = await pagesToPDF(thunks, (i, n) => { btn.textContent = `Making PDF… ${Math.round((i / n) * 100)}%`; });
    btn.textContent = label;
    await doSave(`${slug(model.name)}-instructions.pdf`, blob);
  } catch (e) { toast('The PDF could not be made: ' + e.message); }
  btn.textContent = label; btn.disabled = false;
}

function bookTab(panel, model, book) {
  const pages = () => book.pages;
  let i = 0;
  panel.innerHTML = `<div class="book">
    <div class="jump" id="jump"></div>
    <div class="stage"><div class="sheet" id="sheet"><div class="spin">Preparing your booklet…</div></div>
      <button class="pnav prev" id="prev" aria-label="Previous page">‹</button><button class="pnav next" id="next" aria-label="Next page">›</button></div>
    <div class="bookbar">
      <span class="pageno" id="pageno"></span>
      <input type="range" id="slider" min="1" value="1" aria-label="Page">
      <label class="toggle"><input type="checkbox" id="hl" ${book.highlight ? 'checked' : ''}> Outline new parts</label>
      <label class="toggle"><input type="checkbox" id="pair" ${prefs.pairing ? 'checked' : ''}> Two small steps per page</label>
      <button class="btn primary sm" id="pdf">Save PDF</button>
    </div></div>`;
  const sheet = $('#sheet');
  const jumps = () => {
    const P = pages();
    const items = [['Cover', 0]];
    P.forEach((p, k) => { if (p.type === 'bag') items.push([`Bag ${p.bag}`, k]); });
    const done = P.findIndex(p => p.type === 'done'); if (done >= 0) items.push(['Finished', done]);
    const inv = P.findIndex(p => p.type === 'inventory'); if (inv >= 0) items.push(['Parts index', inv]);
    $('#jump').innerHTML = items.map(([l, k]) => `<button class="chip" data-p="${k}">${l}</button>`).join('');
    $$('#jump .chip').forEach(b => b.addEventListener('click', () => go(+b.dataset.p)));
    $('#slider').max = P.length;
  };
  let token = 0;
  const go = async k => {
    const P = pages();
    i = Math.max(0, Math.min(P.length - 1, k));
    $('#pageno').textContent = `Page ${i + 1} of ${P.length}`;
    $('#slider').value = i + 1;
    $('#prev').disabled = i === 0; $('#next').disabled = i === P.length - 1;
    const chips = $$('#jump .chip'); let cur = null;
    chips.forEach(b => { if (+b.dataset.p <= i) cur = b; });
    chips.forEach(b => b.classList.toggle('on', b === cur));
    const my = ++token;
    if (!sheet.querySelector('img')) sheet.innerHTML = '<div class="spin">Drawing page…</div>';
    try {
      const url = await book.pageURL(i);
      if (my !== token || !sheet.isConnected) return;
      sheet.innerHTML = `<img alt="Instruction page ${i + 1}" src="${url}">`;
      if (i + 1 < P.length) book.pageURL(i + 1).catch(() => {});
    } catch (e) {
      if (my === token) sheet.innerHTML = `<div class="spin">This page could not be drawn: ${esc(e.message)}</div>`;
    }
  };
  $('#prev').onclick = () => go(i - 1);
  $('#next').onclick = () => go(i + 1);
  $('#slider').oninput = e => go(+e.target.value - 1);
  $('#hl').onchange = e => { prefs.highlight = e.target.checked; savePrefs(); book.setHighlight(e.target.checked); go(i); };
  $('#pair').onchange = e => { prefs.pairing = e.target.checked; savePrefs(); book.setPairing(e.target.checked); jumps(); go(0); };
  $('#pdf').onclick = e => savePDF(model, book, e.currentTarget);
  jumps();
  go(0);
  return e => {
    if (e.target.closest('input,textarea,select')) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); go(i + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(i - 1); }
  };
}

function viewerTab(panel, model) {
  panel.innerHTML = `<div class="viewer" id="viewer"><div class="vhint">Drag to turn · scroll or pinch to zoom · right-drag to move</div></div>
    <div class="vbar"><button class="btn dark sm" id="play">▶ Play the build</button>
      <input type="range" id="vstep" min="0" max="${model.steps.length - 1}" value="${model.steps.length - 1}" aria-label="Build step">
      <span class="pageno" id="vlabel"></span>
      <label class="toggle"><input type="checkbox" id="vlines" checked> Outlines</label>
      <button class="btn ghost sm" id="vreset">Reset view</button></div>`;
  let viewer = null, timer = null;
  const main = model.steps.filter(s => s.kind !== 'sub');
  const label = si => { const s = model.steps[si]; $('#vlabel').textContent = si >= model.steps.length - 1 ? 'Finished model' : `Step ${si + 1} of ${model.steps.length} · Bag ${s.bag}`; };
  const stop = () => { clearInterval(timer); timer = null; $('#play').textContent = '▶ Play the build'; };
  import('./render/viewer.js').then(({ Viewer }) => {
    if (!$('#viewer')) return;
    viewer = new Viewer($('#viewer'));
    viewer.setModel(model);
    label(model.steps.length - 1);
    $('#vstep').oninput = e => { stop(); viewer.showStep(+e.target.value, true); label(+e.target.value); };
    $('#vlines').onchange = e => viewer.setLines(e.target.checked);
    $('#vreset').onclick = () => viewer.resetCamera();
    $('#play').onclick = () => {
      if (timer) return stop();
      let k = 0;
      $('#play').textContent = '❚❚ Pause';
      timer = setInterval(() => {
        if (k >= main.length) { stop(); viewer.showStep(model.steps.length - 1); label(model.steps.length - 1); return; }
        const si = main[k++].i;
        viewer.showStep(si, true); $('#vstep').value = si; label(si);
      }, Math.max(120, Math.min(600, 24000 / main.length)));
    };
  }).catch(e => { $('#viewer').innerHTML = `<div class="spin">3D view unavailable: ${esc(e.message)}</div>`; });
  return { dispose() { stop(); viewer && viewer.dispose(); } };
}

function partsTab(panel, model, book) {
  panel.innerHTML = `<div class="tools">
      <select class="field" id="pbag" aria-label="Bag"><option value="0">All bags</option>${model.bags.map(b => `<option value="${b.n}">Bag ${b.n}</option>`).join('')}</select>
      <input class="field" id="pq" type="search" placeholder="Search parts or colours" aria-label="Search parts">
      <span class="muted" id="ptotal"></span>
      <span style="flex:1"></span>
      <button class="btn ghost sm" id="xml">Copy BrickLink list</button>
      <button class="btn ghost sm" id="csv">Save parts CSV</button>
    </div><div class="pgrid" id="pgrid"></div>`;
  const draw = () => {
    const bag = +$('#pbag').value, q = $('#pq').value.trim().toLowerCase();
    const m = new Map();
    for (const p of model.parts) {
      if (bag && p.bag !== bag) continue;
      const k = p.p + '|' + p.c; m.set(k, (m.get(k) || 0) + 1);
    }
    let rows = [...m].map(([k, n]) => { const [p, c] = k.split('|'); return { p, c, n }; })
      .filter(r => !q || (PARTS[r.p].name + ' ' + r.p + ' ' + COLORS[r.c].name).toLowerCase().includes(q))
      .sort((a, b) => a.c.localeCompare(b.c) || b.n - a.n);
    const total = rows.reduce((a, r) => a + r.n, 0);
    $('#ptotal').textContent = `${fmt(total)} pieces · ${rows.length} kinds`;
    $('#pgrid').innerHTML = rows.map(r => `<div class="pc"><div class="ic" data-ic="${r.p}|${r.c}"></div><div class="n">${r.n}x</div><div class="nm">${esc(PARTS[r.p].name)}</div><div class="cl"><span class="sw" style="background:${COLORS[r.c].hex}"></span>${esc(COLORS[r.c].name)} · ${r.p}</div></div>`).join('') || '<div class="empty">No parts match.</div>';
    lazyIcons($('#pgrid'), book, 30);
  };
  $('#pbag').onchange = draw; $('#pq').oninput = draw;
  $('#xml').onclick = async () => { toast((await copyText(bricklinkXML(model))) ? 'BrickLink wanted list copied. Paste it into BrickLink > Wanted > Upload.' : 'Copy failed. The list is also in the builder files.'); };
  $('#csv').onclick = () => doSave(`${slug(model.name)}-parts.csv`, partsCSV(model));
  draw();
}

function lazyIcons(root, book, scale) {
  const io = new IntersectionObserver(entries => {
    for (const en of entries) {
      if (!en.isIntersecting) continue;
      io.unobserve(en.target);
      const [p, c] = en.target.dataset.ic.split('|');
      book.icon(p, c, scale).then(url => { if (en.target.isConnected) en.target.innerHTML = `<img alt="" src="${url}">`; }).catch(() => {});
    }
  }, { rootMargin: '200px' });
  $$('[data-ic]', root).forEach(el => io.observe(el));
}

function bagsTab(panel, model, book) {
  const key = 'brickstudio.sorted.' + model.id;
  const sorted = new Set(ls.get(key, []));
  panel.innerHTML = `<div class="tools"><p class="muted" style="flex:1 1 300px">Sort the pieces into ${model.bags.length} bags before you start. Bag 1 holds everything for the first steps, then open each bag when the booklet tells you.</p>
    <button class="btn ghost sm" id="labels">Save bag labels (PDF)</button><button class="btn ghost sm" id="bcsv">Save bag lists (CSV)</button></div>
    <div class="bgrid">${model.bags.map(b => {
      const m = new Map();
      for (const pi of b.parts) { const p = model.parts[pi]; const k = p.p + '|' + p.c; m.set(k, (m.get(k) || 0) + 1); }
      const top = [...m].sort((a, c) => c[1] - a[1]).slice(0, 12);
      return `<div class="bag ${sorted.has(b.n) ? 'done' : ''}" data-bag="${b.n}"><div class="bagicon">${bagSVG(b.n, model.theme.color)}</div>
        <div><h3>Bag ${b.n}</h3><p class="small">${esc(b.title || '')}</p>
        <p style="font-weight:800;margin-top:6px">${fmt(b.parts.length)} pieces · ${m.size} kinds · steps ${b.first + 1}–${b.last + 1}</p>
        <div class="mini">${top.map(([k]) => `<span data-ic="${k}" title="${esc(PARTS[k.split('|')[0]].name)}"></span>`).join('')}</div>
        <label class="toggle"><input type="checkbox" ${sorted.has(b.n) ? 'checked' : ''} data-sorted="${b.n}"> Sorted into its bag</label></div></div>`;
    }).join('')}</div>`;
  $$('[data-sorted]', panel).forEach(cb => cb.addEventListener('change', () => {
    const n = +cb.dataset.sorted; cb.checked ? sorted.add(n) : sorted.delete(n);
    ls.set(key, [...sorted]); cb.closest('.bag').classList.toggle('done', cb.checked);
  }));
  $('#labels').onclick = () => doSave(`${slug(model.name)}-bag-labels.pdf`, bagLabelsPDF(model));
  $('#bcsv').onclick = () => doSave(`${slug(model.name)}-bags.csv`, bagsCSV(model));
  lazyIcons(panel, book, 18);
}

function filesTab(panel, model, book) {
  const json = JSON.stringify(model.spec, (k, v) => (typeof v === 'function' || k === 'id' || k === 'created' || k === 'updated' ? undefined : v), 2);
  const custom = model.spec.elements?.some(e => e.type === 'custom');
  panel.innerHTML = `<div class="files">
    <div class="file"><div><h3>Instruction booklet</h3><p>${book.pages.length} pages, A4 landscape: cover, bag pages, every step, the finished model and the parts index.</p></div><button class="btn primary" id="f-pdf">Save PDF</button></div>
    <div class="file"><div><h3>Builder files (zip)</h3><p>LDraw model for BrickLink Studio, LDCad or LeoCAD, a BrickLink wanted list, parts and bag spreadsheets, and the scene file.</p></div><button class="btn dark" id="f-zip">Save zip</button></div>
    <div class="file"><div><h3>BrickLink wanted list</h3><p>Copy it, then paste into BrickLink › Wanted › Upload to buy every piece.</p></div><button class="btn ghost" id="f-xml">Copy list</button></div>
    <div class="file"><div><h3>Bag labels</h3><p>Eight labels per sheet with bag number, piece count and the steps each bag covers.</p></div><button class="btn ghost" id="f-labels">Save PDF</button></div>
    <div class="file"><div><h3>Scene file</h3><p>${custom ? 'This built-in set uses hand-built parts that are not in the scene file, so a re-import will differ.' : 'The design as JSON. Import it on the Create page to rebuild or share it.'}</p></div><div class="row"><button class="btn ghost" id="f-copy">Copy</button><button class="btn ghost" id="f-json">Save .json</button></div></div>
  </div>`;
  $('#f-pdf').onclick = e => savePDF(model, book, e.currentTarget);
  $('#f-zip').onclick = () => doSave(`${slug(model.name)}-builder-files.zip`, builderFilesZip(model));
  $('#f-xml').onclick = async () => toast((await copyText(bricklinkXML(model))) ? 'BrickLink wanted list copied' : 'Copy failed');
  $('#f-labels').onclick = () => doSave(`${slug(model.name)}-bag-labels.pdf`, bagLabelsPDF(model));
  $('#f-copy').onclick = async () => toast((await copyText(json)) ? 'Scene copied' : 'Copy failed');
  $('#f-json').onclick = () => doSave(`${slug(model.name)}-scene.json`, json);
}

// ---------------------------------------------------------------- create
let createMode = 'photo';
let photo = null; // Blob
let abortCtl = null;
const IDEAS = ['A lighthouse on a rocky island at sunset', 'A treehouse with a rope bridge and a pond', 'A ramen shop on a rainy Tokyo street', 'A 1950s roadside diner with a neon sign', 'A castle on a hill above a village', 'A beach hut, palm trees and a pier'];

async function loadImageBlob(file, maxSide = 1568) {
  const bmp = await createImageBitmap(file);
  const s = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise(r => c.toBlob(r, 'image/jpeg', 0.9));
}

function renderCreate() {
  app.innerHTML = `<section class="band"><div class="wrap">
    <h1>Make a new set</h1>
    <div class="seg" role="tablist">${[['photo', 'From a photo'], ['describe', 'Describe a scene'], ['mosaic', 'Photo mosaic'], ['import', 'Import a scene file']].map(([k, l]) => `<button data-m="${k}" class="${createMode === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="create"><div id="cform"></div>
      <aside class="panelcard how"><h3>What you get</h3><ol>
        <li><span class="dot">1</span><div><b>A buildable model</b><p class="small">Real bricks, plates, tiles, slopes, windows and doors, locked together course by course.</p></div></li>
        <li><span class="dot">2</span><div><b>Numbered bags</b><p class="small">Pieces sorted so bag 1 starts the build, then bag 2, and so on.</p></div></li>
        <li><span class="dot">3</span><div><b>A step-by-step booklet</b><p class="small">Parts needed per step, sub-builds, bag pages and a full parts index, as a PDF.</p></div></li>
        <li><span class="dot">4</span><div><b>Buying lists</b><p class="small">BrickLink wanted list, spreadsheets and an LDraw file for Studio.</p></div></li>
      </ol><p class="small" id="ai-note"></p></aside></div>
  </div></section>`;
  $$('.seg button').forEach(b => b.addEventListener('click', () => { createMode = b.dataset.m; $$('.seg button').forEach(x => x.classList.toggle('on', x === b)); drawForm(); }));
  drawForm();
  aiAvailable().then(a => {
    const n = $('#ai-note'); if (!n) return;
    n.textContent = a ? (a.mode === 'claude' ? 'Designs are made by Claude using your Claude account.' : 'Designs are made by Claude with the API key saved in Settings.') : 'Photo and description designs need Claude: open this page in Claude, or add an Anthropic API key in Settings. Photo mosaics and scene files work anywhere.';
  });
  cleanup = () => { if (abortCtl) abortCtl.abort(); };
}

const sizeSelect = (id, def = 32) => `<label class="lbl">Base size<select class="field" id="${id}">${[[24, 'Small · 24 × 24 studs'], [32, 'Medium · 32 × 32 studs'], [40, 'Large · 40 × 40 studs'], [48, 'Display · 48 × 48 studs']].map(([v, l]) => `<option value="${v}" ${v === def ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`;
const catSelect = id => `<label class="lbl">Theme<select class="field" id="${id}"><option value="auto">Let Claude decide</option><option value="landmark">Landmark</option><option value="movie">Film scene</option><option value="tv">TV scene</option><option value="place">Hometown place</option><option value="custom">My own idea</option></select></label>`;

function dropZone(id, label) {
  return `<div class="drop" id="${id}" tabindex="0" role="button" aria-label="${esc(label)}"><div id="${id}-in"><b style="font-size:30px;color:var(--red)">＋</b><br>${esc(label)}<br><span class="small">JPEG, PNG or WebP · drag it here or click to choose</span></div><input type="file" accept="image/*" hidden></div>`;
}
function wireDrop(id, onFile) {
  const z = $('#' + id), inp = $('input', z);
  z.addEventListener('click', () => inp.click());
  z.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inp.click(); } });
  inp.addEventListener('change', () => inp.files[0] && onFile(inp.files[0]));
  z.addEventListener('dragover', e => { e.preventDefault(); z.classList.add('over'); });
  z.addEventListener('dragleave', () => z.classList.remove('over'));
  z.addEventListener('drop', e => { e.preventDefault(); z.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f && f.type.startsWith('image/')) onFile(f); });
}

function drawForm() {
  const f = $('#cform');
  if (createMode === 'photo') {
    f.innerHTML = `<div class="panelcard">
      ${dropZone('pdrop', 'Upload a photo of the place or scene')}
      <label class="lbl">Anything Claude should know? (optional)<textarea class="field" id="pnote" placeholder="e.g. Include the garden in front, make the roof red, leave out the cars"></textarea></label>
      <div class="two">${catSelect('pcat')}${sizeSelect('psize')}</div>
      <div class="row"><button class="btn primary" id="go" disabled>Design my set</button><span class="small">Takes a minute or two.</span></div>
      <div id="prog"></div></div>`;
    const show = () => { if (photo) $('#pdrop-in').innerHTML = `<img alt="Your photo" src="${URL.createObjectURL(photo)}"><span class="small">Click to choose a different photo</span>`; $('#go').disabled = !photo; };
    wireDrop('pdrop', async file => { try { photo = await loadImageBlob(file); show(); } catch { toast('That image could not be read.'); } });
    show();
    $('#go').onclick = () => runDesign({ prompt: $('#pnote').value.trim(), image: photo, size: +$('#psize').value, category: $('#pcat').value });
  } else if (createMode === 'describe') {
    f.innerHTML = `<div class="panelcard">
      <label class="lbl">Describe the scene<textarea class="field" id="dtext" placeholder="Name the place, film or show scene, and the details you love: buildings, colours, trees, vehicles, water…"></textarea></label>
      <div class="ideas">${IDEAS.map(i => `<button class="chip" data-idea="${esc(i)}">${esc(i)}</button>`).join('')}</div>
      <div class="two">${catSelect('dcat')}${sizeSelect('dsize')}</div>
      <div class="row"><button class="btn primary" id="go">Design my set</button><span class="small">Takes a minute or two.</span></div>
      <div id="prog"></div></div>`;
    $$('[data-idea]').forEach(b => b.addEventListener('click', () => { $('#dtext').value = b.dataset.idea; $('#dtext').focus(); }));
    $('#go').onclick = () => {
      const p = $('#dtext').value.trim();
      if (!p) { toast('Describe the scene first'); $('#dtext').focus(); return; }
      runDesign({ prompt: p, size: +$('#dsize').value, category: $('#dcat').value });
    };
  } else if (createMode === 'mosaic') {
    f.innerHTML = `<div class="panelcard">
      ${dropZone('mdrop', 'Upload a photo to turn into brick art')}
      <div class="three">
        <label class="lbl">Size<select class="field" id="msize"><option value="16">16 × 16</option><option value="32" selected>32 × 32</option><option value="48">48 × 48</option></select></label>
        <label class="lbl">Tiles<select class="field" id="mstyle"><option value="round">Round 1 × 1</option><option value="square">Square 1 × 1</option></select></label>
        <label class="lbl">Colours<select class="field" id="mpal"><option value="full">Full colour</option><option value="mono">Black and white</option><option value="sepia">Sepia</option></select></label>
      </div>
      <label class="lbl">Name<input class="field" id="mname" placeholder="My mosaic"></label>
      <div class="row"><button class="btn primary" id="go" disabled>Create mosaic set</button></div></div>`;
    let src = null, grid = null;
    const PALS = { full: MOSAIC_PALETTE, mono: ['white', 'lbg', 'dbg', 'black'], sepia: ['white', 'lightyellow', 'tan', 'darktan', 'mednougat', 'brown', 'darkbrown', 'black'] };
    const preview = async () => {
      if (!src) return;
      const N = +$('#msize').value;
      const c = document.createElement('canvas'); c.width = N; c.height = N;
      const ctx = c.getContext('2d');
      const s = Math.min(src.width, src.height);
      ctx.drawImage(src, (src.width - s) / 2, (src.height - s) / 2, s, s, 0, 0, N, N);
      grid = quantize(ctx.getImageData(0, 0, N, N).data, N, { palette: PALS[$('#mpal').value] });
      const out = document.createElement('canvas'); const px = Math.max(4, Math.floor(260 / N)); out.width = out.height = N * px;
      const o = out.getContext('2d'); o.fillStyle = '#111'; o.fillRect(0, 0, out.width, out.height);
      grid.forEach((k, i) => {
        o.fillStyle = COLORS[k].hex; const x = (i % N) * px, y = Math.floor(i / N) * px;
        if ($('#mstyle').value === 'round') { o.beginPath(); o.arc(x + px / 2, y + px / 2, px * 0.45, 0, Math.PI * 2); o.fill(); } else o.fillRect(x + 0.5, y + 0.5, px - 1, px - 1);
      });
      const inEl = $('#mdrop-in'); inEl.innerHTML = ''; inEl.appendChild(out);
      inEl.insertAdjacentHTML('beforeend', '<span class="small">Click to choose a different photo</span>');
      $('#go').disabled = false;
    };
    wireDrop('mdrop', async file => { try { src = await createImageBitmap(file); preview(); } catch { toast('That image could not be read.'); } });
    ['msize', 'mstyle', 'mpal'].forEach(id => $('#' + id).addEventListener('change', preview));
    $('#go').onclick = () => {
      if (!grid) return;
      const N = +$('#msize').value;
      const name = $('#mname').value.trim() || 'Photo Mosaic';
      const { spec, stored } = saveCreation({ name, subtitle: `A ${N} × ${N} brick mosaic`, description: 'A framed brick art panel built from 1 × 1 tiles on 16 × 16 plates. Build it section by section, row by row.', category: 'mosaic', mosaic: { size: N, grid, style: $('#mstyle').value, backing: 'black' } });
      if (!stored) toast('Saved for this visit only: browser storage is full or off.');
      setTab = 'book'; location.hash = '#set-' + spec.id;
    };
  } else {
    f.innerHTML = `<div class="panelcard">
      <label class="lbl">Paste a scene file (JSON)<textarea class="field" id="ijson" style="min-height:220px" placeholder='{ "name": "…", "size": [32, 32], "elements": [ … ] }'></textarea></label>
      <div class="row"><button class="btn primary" id="go">Build it</button></div><div id="prog"></div></div>`;
    $('#go').onclick = () => {
      try {
        const spec = sanitizeSpec(JSON.parse($('#ijson').value));
        finishDesign(spec);
      } catch (e) { $('#prog').innerHTML = `<div class="err">${esc(e.message)}</div>`; }
    };
  }
}

function finishDesign(spec) {
  const m = getModel({ ...spec, id: 'preview-' + Date.now() });
  if (m.parts.length < 20) throw new Error('The design came out too small to build. Try adding more detail.');
  const { spec: saved, stored } = saveCreation(spec);
  if (!stored) toast('Saved for this visit only: browser storage is full or off.');
  setTab = 'book'; location.hash = '#set-' + saved.id;
}

async function runDesign(args, { refine = null, onDone } = {}) {
  const prog = $('#prog');
  const go = $('#go');
  if (go) go.disabled = true;
  abortCtl = new AbortController();
  prog.innerHTML = `<div class="progress"><b id="pstat">Claude is studying the scene…</b><div class="meter busy"><i></i></div><div class="stream" id="pstream" hidden></div><div class="row"><button class="btn ghost sm" id="pcancel">Cancel</button></div></div>`;
  $('#pcancel').onclick = () => abortCtl && abortCtl.abort();
  try {
    const spec = await designScene({
      ...args, refine, signal: abortCtl.signal,
      onProgress: text => {
        const st = $('#pstream'), ps = $('#pstat'); if (!st) return;
        if (text && text !== 'Thinking...') { st.hidden = false; st.textContent = text.slice(-600); ps.textContent = `Designing the model… ${(text.length / 1024).toFixed(1)} KB of plans received`; }
      },
    });
    $('#pstat') && ($('#pstat').textContent = 'Fitting the bricks, planning steps and bags…');
    await new Promise(r => setTimeout(r, 30));
    if (onDone) onDone(spec); else finishDesign(spec);
  } catch (e) {
    if (!prog.isConnected) return;
    const msg = e?.name === 'AbortError' || e?.code === 'aborted' ? 'Cancelled.'
      : e?.code === 'not_granted' ? 'Claude was not allowed to help on this page.'
        : e?.code === 'rate_limited' ? 'Claude is busy right now. Wait a minute and try again.'
          : (e?.message || 'Something went wrong.');
    prog.innerHTML = `<div class="err">${esc(msg)}</div>`;
    if (go) go.disabled = false;
  } finally { abortCtl = null; }
}

function refineDialog(spec) {
  modal(`<header><h2>Change this set</h2><button class="x" data-close aria-label="Close">×</button></header>
    <label class="lbl">What should Claude change?<textarea class="field" id="rtext" placeholder="e.g. Add a second floor with a balcony, make the roof blue, add a pond with ducks"></textarea></label>
    <div class="row"><button class="btn primary" id="go">Rebuild the set</button></div><div id="prog"></div>`, (el, close) => {
    $('#go', el).onclick = () => {
      const p = $('#rtext', el).value.trim();
      if (!p) return;
      const base = { ...spec }; delete base.id; delete base.created; delete base.updated;
      runDesign({ prompt: p, size: spec.size?.[0] || 32, category: spec.category }, {
        refine: base,
        onDone: s => { saveCreation({ ...s, id: spec.id, created: spec.created }); close(); clearThumbs(); route(); toast('Set rebuilt'); },
      });
    };
  });
}

// ---------------------------------------------------------------- settings
function openSettings() {
  const b = getBrand();
  modal(`<header><h2>Settings</h2><button class="x" data-close aria-label="Close">×</button></header>
    <div class="two"><label class="lbl">Brand name<input class="field" id="sname" maxlength="18" value="${esc(b.name)}"></label>
    <label class="lbl">Product line<input class="field" id="sprod" maxlength="24" value="${esc(b.product)}"></label></div>
    <label class="lbl">Brand colour<input class="field" id="scol" type="color" value="${esc(b.color)}" style="height:48px;padding:4px"></label>
    <label class="lbl">Anthropic API key (optional)<input class="field" id="skey" type="password" autocomplete="off" placeholder="Only needed outside Claude" value="${esc(getApiKey())}">
      <span class="small">Inside Claude, designs use your Claude account and no key is needed. A key entered here stays in this browser and is sent only to the Anthropic API.</span></label>
    <div class="row" style="justify-content:flex-end"><button class="btn ghost" data-close>Cancel</button><button class="btn primary" id="ssave">Save</button></div>`, (el, close) => {
    $('#ssave', el).onclick = () => {
      setBrand({ name: $('#sname', el).value.trim() || 'PACK BOYS', product: $('#sprod', el).value.trim() || 'Brick Studio', color: $('#scol', el).value, ink: b.ink });
      setApiKey($('#skey', el).value.trim());
      clearThumbs(); applyBrand(); close(); route(); toast('Settings saved');
    };
  });
}
$('#open-settings').addEventListener('click', openSettings);

applyBrand();
route();
