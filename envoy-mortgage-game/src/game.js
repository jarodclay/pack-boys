/* ===== Envoy Mortgage Showdown: game engine =====
   Everything runs in the browser, offline. Game state is saved to localStorage after
   every action, so an accidental refresh never loses the scores. */
(function () {
'use strict';

const BANK = window.ENVOY_BANK;
const VALUES = [[200, 400, 600, 800, 1000], [400, 800, 1200, 1600, 2000]];
const ROUND_LABEL = ['Round One', 'Round Two', 'Final Round'];
const TEAM_COLORS = ['#2ec5ef', '#ff8c42', '#c77dff', '#52e08a'];
const LETTERS = 'ABCD';
const DEF_TITLE = 'Envoy Mortgage Showdown';
const DEF_COLORS = { board: '#10386b', accent: '#ffffff' };   // Envoy: deep navy, white, near-black
const GOLD_COLORS = { board: '#0c2d6b', accent: '#f5c242' };  // classic quiz-show gold
const KEY = 'envoyShowdown.v1.';
const W = 1920, H = 1080;
const IS_HOST = location.hash === '#host'; // this window is the host (answers) screen

/* ---------------- helpers ---------------- */
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => (n < 0 ? '-' : '') + '$' + Math.abs(Math.round(n)).toLocaleString('en-US');
const rand = n => Math.floor(Math.random() * n);
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const parsePlayers = s => String(s || '').split(/[\n,;]+/).map(x => x.trim()).filter(Boolean);
const digits = s => parseInt(String(s == null ? '' : s).replace(/[^0-9]/g, ''), 10);
const store = {
  get(k, d) { try { const v = localStorage.getItem(KEY + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) { console.warn('save failed', e); } },
  del(k) { try { localStorage.removeItem(KEY + k); } catch (e) { /* ignore */ } }
};

/* ---------------- state ---------------- */
function defaultPrefs() {
  return {
    title: DEF_TITLE, subtitle: 'Lunch & Learn', teamCount: 3,
    teams: [0, 1, 2, 3].map(i => ({ name: 'Team ' + LETTERS[i], players: '' })),
    cats: [[], []], finalIdx: -1, timer: 10, roundMin: 8, voice: 'clues', voiceName: '', voiceRate: 1, voiceStyle: 'host', finalTimer: 30, sound: true, dd: [1, 2],
    board: DEF_COLORS.board, accent: DEF_COLORS.accent, tab: 0, prepared: null
  };
}
let prefs = Object.assign(defaultPrefs(), store.get('prefs', {}));
if (!Array.isArray(prefs.teams) || prefs.teams.length < 4) prefs.teams = defaultPrefs().teams.map((t, i) => (prefs.teams && prefs.teams[i]) || t);
if (!Array.isArray(prefs.cats) || prefs.cats.length !== 2) prefs.cats = [[], []];
// one-time updates for copies opened with an earlier version
if (!(prefs.ver >= 2) && prefs.board === GOLD_COLORS.board && prefs.accent === GOLD_COLORS.accent) Object.assign(prefs, DEF_COLORS); // Envoy colors
if (!(prefs.ver >= 3) && prefs.timer === 15) prefs.timer = 10;                                                                       // 10-second clues
prefs.ver = 3;
let used = store.get('used', null) || { topics: {}, q: {}, finals: {} };
let logo = store.get('logo', null);
/* Question edits made on the setup screen ("Edit questions"). They are saved in this browser and
   laid over the built-in bank, keyed by category name so they survive a new copy of the file.
   r1|Category|j and r2|Category|j: {c: clue, a: response, n: host note}; final|Category: {cat, c, a, n} */
const ORIG = JSON.parse(JSON.stringify({ r1: BANK.r1, r2: BANK.r2, final: BANK.final }));
let edits = store.get('edits', {}) || {};
const edKey = (r, name, j) => (r === 2 ? 'final|' + name : 'r' + (r + 1) + '|' + name + '|' + j);
function origQ(k) {
  const p = k.split('|');
  if (p[0] === 'final') { const i = ORIG.final.findIndex(x => x[0] === p[1]); return i < 0 ? null : { i, cat: ORIG.final[i][0], c: ORIG.final[i][1], a: ORIG.final[i][2], n: ORIG.final[i][3] || '' }; }
  const ti = ORIG[p[0]].findIndex(x => x[0] === p[1]), j = +p[2];
  if (ti < 0 || !ORIG[p[0]][ti][1][j]) return null;
  const q = ORIG[p[0]][ti][1][j];
  return { ti, j, c: q[0], a: q[1], n: q[2] || '' };
}
function applyEdit(k) {
  const o = origQ(k); if (!o) return;
  const e = edits[k] || {}, pick = (f, req) => (e[f] != null && (!req || e[f].trim()) ? e[f] : o[f]);
  if (k.startsWith('final|')) BANK.final[o.i] = [pick('cat', true), pick('c', true), pick('a', true), pick('n')];
  else BANK[k.split('|')[0]][o.ti][1][o.j] = [pick('c', true), pick('a', true), pick('n')];
}
Object.keys(edits).forEach(applyEdit);
let S = null;            // the game in progress (null while on the setup screen)
let live = { active: false, toast: null, timer: null }; // status shared with the host screen
let busy = false;        // true during the tile zoom animation
let pendingFill = false; // play the board-fill animation on the next board render
let confirmFn = null;
const shown = {};        // scores currently displayed (for count-up animation)

const savePrefs = () => store.set('prefs', prefs);
function setLive(patch) { if (IS_HOST) return; Object.assign(live, patch); store.set('live', live); }
const persist = () => { if (S) store.set('game', S); };

/* ---------------- DOM ---------------- */
const stage = $('#stage'), screen = $('#screen'), overlay = $('#overlay');

function fit() {
  const k = Math.min(window.innerWidth / W, window.innerHeight / H);
  stage.style.transform = `translate(-50%, -50%) scale(${k})`;
}
window.addEventListener('resize', fit);

function applyTheme() {
  stage.style.setProperty('--board', prefs.board || DEF_COLORS.board);
  stage.style.setProperty('--accent', prefs.accent || DEF_COLORS.accent);
  stage.classList.toggle('logo-plate', !!(logo && prefs.logoPlate));
}
// A logo with a transparent background and dark artwork (like a navy logo) gets a white plate
// so it stays visible on the dark screen. Opaque images and light logos are shown as they are.
function checkLogo(src, done) {
  const img = new Image();
  img.onload = () => {
    const k = Math.min(1, 200 / Math.max(img.width, img.height)), cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(img.width * k)); cv.height = Math.max(1, Math.round(img.height * k));
    const g = cv.getContext('2d'); g.drawImage(img, 0, 0, cv.width, cv.height);
    const px = g.getImageData(0, 0, cv.width, cv.height).data;
    let opaque = 0, n = 0, lum = 0, w = 0;
    for (let i = 0; i < px.length; i += 4) {
      const a = px[i + 3] / 255; n++;
      if (a > 0.9) opaque++;
      if (a > 0.15) { w += a; lum += a * (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255; }
    }
    prefs.logoPlate = opaque / n < 0.9 && w > 0 && lum / w < 0.55; savePrefs(); if (done) done();
  };
  img.onerror = () => done && done();
  img.src = src;
}

let toastT = 0;
function toast(msg, ms) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), ms || 2600);
  setLive({ toast: { msg, id: Date.now() + Math.random() } });
}

/* =====================================================================
   SOUND: all sounds are synthesized live (no audio files needed)
   ===================================================================== */
const Snd = (() => {
  let ctx = null, master = null, thinkGain = null, noiseBuf = null, lastBoom = 0;
  const on = () => prefs.sound !== false;
  function ac() {
    if (!ctx) {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
      ctx = new C(); master = ctx.createGain(); master.gain.value = 0.6;
      const comp = ctx.createDynamicsCompressor(); master.connect(comp); comp.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  const N = m => 440 * Math.pow(2, (m - 69) / 12);
  const now = () => { const c = ac(); return c ? c.currentTime + 0.02 : 0; };
  function tone(freq, t, dur, o) {
    o = o || {}; const c = ac(); if (!c || !on()) return;
    const osc = c.createOscillator(), g = c.createGain();
    osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(freq, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    const v = o.vol == null ? 0.2 : o.vol, a = o.attack || 0.006;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = osc;
    if (o.lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; osc.connect(f); node = f; }
    node.connect(g); g.connect(o.dest || master);
    osc.start(t); osc.stop(t + dur + 0.05);
  }
  function noise(t, dur, o) {
    o = o || {}; const c = ac(); if (!c || !on()) return;
    if (!noiseBuf) {
      noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const src = c.createBufferSource(); src.buffer = noiseBuf;
    const f = c.createBiquadFilter(); f.type = o.type || 'lowpass'; f.Q.value = o.q || 0.7;
    f.frequency.setValueAtTime(o.freq || 1000, t); if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    const g = c.createGain(), v = o.vol || 0.3;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + (o.attack || 0.006)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(o.dest || master);
    src.start(t, Math.random()); src.stop(t + dur + 0.05);
  }
  const api = {
    unlock() { ac(); },
    mute(m) { if (master) master.gain.value = m ? 0 : 0.6; if (m) api.stopThink(); },
    select() { const t = now(); tone(N(84), t, 0.09, { type: 'triangle', vol: 0.18 }); tone(N(91), t + 0.06, 0.16, { type: 'triangle', vol: 0.16 }); },
    blip(i) { const t = now(); tone(N(76 + ((i || 0) % 6) * 2), t, 0.13, { type: 'triangle', vol: 0.12 }); },
    fill() { const t = now(), sc = [72, 74, 76, 79, 81, 84, 86, 88, 91, 93]; for (let i = 0; i < 30; i++) tone(N(sc[rand(sc.length)]), t + i * 0.038, 0.12, { vol: 0.07 }); },
    correct() { const t = now(); tone(N(84), t, 0.16, { type: 'triangle', vol: 0.22 }); tone(N(88), t + 0.1, 0.16, { type: 'triangle', vol: 0.22 }); tone(N(91), t + 0.2, 0.45, { type: 'triangle', vol: 0.24 }); tone(N(96), t + 0.2, 0.45, { vol: 0.1 }); },
    wrong() { const t = now(); tone(130, t, 0.55, { type: 'sawtooth', vol: 0.18, lp: 900 }); tone(138, t, 0.55, { type: 'square', vol: 0.1, lp: 700 }); },
    reveal() { const t = now(); tone(N(79), t, 0.25, { vol: 0.12 }); tone(N(86), t + 0.08, 0.32, { vol: 0.1 }); },
    timesUp() { const t = now(); [0, 0.22, 0.44].forEach((d, i) => tone(i < 2 ? 660 : 440, t + d, i < 2 ? 0.16 : 0.4, { type: 'square', vol: 0.12, lp: 2000 })); },
    tick() { const t = now(); tone(1500, t, 0.04, { type: 'square', vol: 0.07, lp: 3000 }); },
    dd() {
      const t = now();
      noise(t, 0.75, { type: 'bandpass', freq: 250, to: 5000, q: 1.2, vol: 0.35, attack: 0.35 });
      [60, 64, 67, 72, 76].forEach(m => tone(N(m), t + 0.7, 1.2, { type: 'sawtooth', vol: 0.07, lp: 2600, attack: 0.02 }));
      tone(N(84), t + 0.7, 1.2, { type: 'triangle', vol: 0.13 });
    },
    jingle() {
      const t = now();
      [72, 76, 79, 84].forEach((m, i) => tone(N(m), t + i * 0.12, 0.32, { type: 'triangle', vol: 0.16 }));
      [72, 76, 79, 84].forEach(m => tone(N(m), t + 0.5, 1, { vol: 0.06 }));
    },
    fanfare() {
      const t = now();
      [[67, 0, 0.13], [67, 0.15, 0.13], [67, 0.3, 0.13], [72, 0.45, 0.5], [76, 0.98, 0.16], [79, 1.16, 1.2]].forEach(([m, d, l]) => {
        tone(N(m), t + d, l, { type: 'sawtooth', vol: 0.09, lp: 2400, attack: 0.02 });
        tone(N(m + 12), t + d, l, { type: 'triangle', vol: 0.05 });
      });
      [60, 64, 67, 72].forEach(m => tone(N(m), t + 1.16, 1.4, { type: 'sawtooth', vol: 0.05, lp: 1800, attack: 0.05 }));
    },
    whistle() { const t = now(); tone(600 + Math.random() * 300, t, 0.55, { to: 1700, vol: 0.025 }); },
    boom() {
      const p = performance.now(); if (p - lastBoom < 110) return; lastBoom = p;
      const t = now(); noise(t, 0.9, { freq: 1000, to: 110, vol: 0.32 });
      for (let i = 0; i < 5; i++) noise(t + 0.15 + Math.random() * 0.5, 0.05, { type: 'highpass', freq: 3500, vol: 0.08 });
    },
    // Original "thinking" music for the Final Round clock: ticking clock over a soft arpeggio.
    think(sec) {
      const c = ac(); if (!c || !on()) return;
      api.stopThink();
      thinkGain = c.createGain(); thinkGain.gain.value = 1; thinkGain.connect(master);
      const t0 = c.currentTime + 0.05, beat = 0.5, beats = Math.round(sec / beat);
      const chords = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
      for (let b = 0; b < beats; b++) {
        const t = t0 + b * beat, ch = chords[Math.floor(b / 4) % 4], late = b >= beats - 10;
        tone(b % 2 ? 1250 : 1650, t, 0.035, { type: 'square', vol: late ? 0.06 : 0.03, lp: 4000, dest: thinkGain });
        if (b % 2 === 0) tone(N(ch[0] - 12), t, beat * 1.9, { vol: 0.11, dest: thinkGain });
        const pat = [0, 1, 2, 1, 2, 1, 0, 1];
        [0, 0.5].forEach((off, k) => tone(N(ch[pat[((b % 4) * 2 + k) % 8]] + 12), t + off * beat, beat * 0.6, { type: 'triangle', vol: 0.05, dest: thinkGain }));
      }
    },
    stopThink() {
      if (!thinkGain || !ctx) return;
      const g = thinkGain; thinkGain = null;
      try { g.gain.setTargetAtTime(0, ctx.currentTime, 0.03); setTimeout(() => g.disconnect(), 300); } catch (e) { /* ignore */ }
    }
  };
  return api;
})();

/* =====================================================================
   FIREWORKS & CONFETTI
   ===================================================================== */
const FX = (() => {
  let fc = null, cc = null, parts = [], rockets = [], conf = [], raf = 0, running = false, until = 0, nextLaunch = 0;
  const pal = () => [prefs.accent || DEF_COLORS.accent, '#ffffff', '#ff5a5f', '#2ec5ef', '#c77dff', '#52e08a', '#ffd166', '#ff8c42'];
  function init() { if (!fc) { fc = $('#fx').getContext('2d'); cc = $('#confetti').getContext('2d'); } }
  function launch() {
    const ty = 120 + Math.random() * 380;
    rockets.push({ x: 220 + Math.random() * (W - 440), y: H + 10, vx: (Math.random() - 0.5) * 2.2, vy: -Math.sqrt(2 * 0.17 * (H - ty)), color: pal()[rand(8)] });
    Snd.whistle();
  }
  function burst(x, y, color) {
    const n = 90 + rand(60), c2 = pal()[rand(8)], ring = Math.random() < 0.25;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = ring ? 5.5 + Math.random() * 0.6 : 0.8 + Math.random() * 6.6;
      parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, decay: 0.007 + Math.random() * 0.011, color: i % 3 ? color : c2, size: 2 + Math.random() * 2.4 });
    }
    Snd.boom();
  }
  function addConfetti(n) {
    const p = pal();
    for (let i = 0; i < n; i++) {
      conf.push({ x: Math.random() * W, y: -20 - Math.random() * 700, vx: (Math.random() - 0.5) * 2.5, vy: 2.5 + Math.random() * 3.5,
        r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.25, w: 10 + Math.random() * 10, h: 6 + Math.random() * 8, c: p[rand(p.length)], sway: Math.random() * 6.28 });
    }
  }
  function frame() {
    const t = performance.now();
    fc.globalCompositeOperation = 'destination-out'; fc.fillStyle = 'rgba(0,0,0,0.22)'; fc.fillRect(0, 0, W, H);
    fc.globalCompositeOperation = 'lighter';
    if (running && t < until && t > nextLaunch) { launch(); if (Math.random() < 0.35) launch(); nextLaunch = t + 320 + Math.random() * 650; }
    rockets = rockets.filter(r => {
      r.x += r.vx; r.y += r.vy; r.vy += 0.17;
      fc.fillStyle = '#fff4d6'; fc.beginPath(); fc.arc(r.x, r.y, 3.2, 0, 6.3); fc.fill();
      if (r.vy >= -0.5) { burst(r.x, r.y, r.color); return false; }
      return true;
    });
    parts = parts.filter(p => {
      p.x += p.vx; p.y += p.vy; p.vx *= 0.985; p.vy = p.vy * 0.985 + 0.055; p.life -= p.decay;
      if (p.life <= 0) return false;
      fc.globalAlpha = Math.min(1, p.life * 1.4); fc.fillStyle = p.color;
      fc.beginPath(); fc.arc(p.x, p.y, p.size * (0.5 + p.life * 0.6), 0, 6.3); fc.fill();
      return true;
    });
    fc.globalAlpha = 1; fc.globalCompositeOperation = 'source-over';
    cc.clearRect(0, 0, W, H);
    conf = conf.filter(c => {
      c.sway += 0.05; c.x += c.vx + Math.sin(c.sway) * 1.2; c.y += c.vy; c.r += c.vr;
      if (c.y > H + 30) return false;
      cc.save(); cc.translate(c.x, c.y); cc.rotate(c.r); cc.fillStyle = c.c;
      cc.fillRect(-c.w / 2, -c.h / 2 * Math.abs(Math.cos(c.sway)), c.w, c.h * Math.abs(Math.cos(c.sway)) + 1); cc.restore();
      return true;
    });
    if (rockets.length || parts.length || conf.length || (running && t < until)) raf = requestAnimationFrame(frame);
    else { raf = 0; fc.clearRect(0, 0, W, H); }
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
  return {
    show(ms) { init(); running = true; until = performance.now() + (ms || 15000); nextLaunch = 0; addConfetti(260); setTimeout(() => running && addConfetti(200), 3500); kick(); },
    confetti(n) { init(); addConfetti(n || 150); kick(); },
    stop() { running = false; parts = []; rockets = []; conf = []; if (raf) cancelAnimationFrame(raf); raf = 0; if (fc) { fc.clearRect(0, 0, W, H); cc.clearRect(0, 0, W, H); } }
  };
})();

/* =====================================================================
   TIMER (setInterval so it keeps running when the window is in the background)
   ===================================================================== */
const Timer = { id: 0, end: 0, dur: 0, onEnd: null, last: null };
function startTimer(sec, onEnd, tick) {
  stopTimer(); if (!sec) return;
  Timer.dur = sec * 1000; Timer.end = performance.now() + Timer.dur; Timer.onEnd = onEnd; Timer.last = null;
  setLive({ timer: { end: Date.now() + Timer.dur, dur: Timer.dur } });
  const step = () => {
    const left = Math.max(0, Timer.end - performance.now()), k = left / Timer.dur, secs = Math.ceil(left / 1000);
    $$('.timer').forEach(el => {
      el.classList.add('on'); el.classList.remove('done'); el.classList.toggle('low', secs <= 5);
      const b = $('.bar', el); if (b) b.style.transform = `scaleX(${k})`;
      const s = $('.secs', el); if (s) s.textContent = secs + 's';
    });
    if (secs !== Timer.last) { if (tick !== false && Timer.last != null && secs <= 5 && secs > 0) Snd.tick(); Timer.last = secs; }
    if (left <= 0) {
      clearInterval(Timer.id); Timer.id = 0; setLive({ timer: null });
      $$('.timer').forEach(el => { el.classList.add('done'); const s = $('.secs', el); if (s) s.textContent = "Time's up"; });
      const f = Timer.onEnd; Timer.onEnd = null; if (f) f();
    }
  };
  step(); Timer.id = setInterval(step, 50);
}
function stopTimer() { if (Timer.id) clearInterval(Timer.id); Timer.id = 0; Timer.onEnd = null; if (live.timer) setLive({ timer: null }); }

/* =====================================================================
   ROUND CLOCK: a countdown for each of the two main rounds, for the host
   S.clock = { round, left (ms), startedAt (when running, else null), done }
   ===================================================================== */
function clockLeft() {
  const k = S && S.clock; if (!k) return null;
  return Math.max(0, k.startedAt ? k.left - (Date.now() - k.startedAt) : k.left);
}
const clockLive = () => !!(S && S.clock && S.clock.round === S.round && S.round <= 1);
function startRoundClock() {
  const min = +prefs.roundMin || 0;
  if (!S || S.round > 1 || !min || (S.clock && S.clock.round === S.round)) return;
  S.clock = { round: S.round, left: min * 60000, startedAt: Date.now(), done: false };
}
function clockPause() {
  if (!clockLive() || S.clock.done) return;
  const k = S.clock;
  if (k.startedAt) { k.left = clockLeft(); k.startedAt = null; toast('Round clock paused. Press P to start it again.'); }
  else { k.startedAt = Date.now(); toast('Round clock running'); }
  render(); if ($('.menu-grid', overlay)) showMenu();
}
function clockAdd(ms) {
  if (!clockLive()) return;
  const k = S.clock; k.left = clockLeft() + ms; if (k.startedAt || k.done) k.startedAt = Date.now(); k.done = false;
  toast('Added 1 minute to the round clock'); render(); if ($('.menu-grid', overlay)) showMenu();
}
const fmtClock = ms => { const t = Math.ceil(ms / 1000); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
function clockHTML() {
  if (!clockLive()) return '';
  const k = S.clock, left = clockLeft();
  return `<div class="rclock ctrl ${k.done ? 'done' : left < 60000 ? 'low' : ''} ${!k.startedAt && !k.done ? 'paused' : ''}" title="Round clock (P pauses it)">${k.done ? "Time's up" : '⏱ ' + fmtClock(left)}</div>`;
}
function paintClocks(root) {
  if (!S || !S.clock) return;
  const k = S.clock, left = clockLeft();
  $$('.rclock', root).forEach(el => {
    el.textContent = k.done ? "Time's up" : '⏱ ' + fmtClock(left);
    el.classList.toggle('done', !!k.done); el.classList.toggle('low', !k.done && left < 60000); el.classList.toggle('paused', !k.startedAt && !k.done);
  });
}
function clockTick() {
  if (!clockLive()) return;
  paintClocks(document);
  if (!S.clock.done && clockLeft() <= 0) {
    S.clock.done = true; S.clock.left = 0; S.clock.startedAt = null;
    Snd.timesUp();
    toast(`Time's up for ${ROUND_LABEL[S.round]}! Finish this clue, then click End ${ROUND_LABEL[S.round]}.`, 6000);
    if (!busy) render(); else persist();
  }
}

/* =====================================================================
   VOICE: reads clues aloud with the browser's built-in speech (no files, no setup)
   ===================================================================== */
const Voice = (() => {
  const ok = typeof window.speechSynthesis !== 'undefined' && typeof window.SpeechSynthesisUtterance !== 'undefined';
  let voices = [], token = 0;
  const load = () => { if (ok) voices = speechSynthesis.getVoices().filter(v => /^en([-_]|$)/i.test(v.lang)); return voices; };
  if (ok) { load(); try { speechSynthesis.addEventListener('voiceschanged', load); } catch (e) { speechSynthesis.onvoiceschanged = load; } }
  // natural-sounding voices first (Edge "Natural"/"Online", Google), then US English, then any English
  const base = v => (/natural/i.test(v.name) ? 0 : /online/i.test(v.name) ? 1 : /google us english/i.test(v.name) ? 2 : /en[-_]us/i.test(v.lang) ? 3 : 4);
  // "Game-show host" style prefers a male announcer-type voice (generic, not any real person)
  const MALE = /\b(guy|davis|andrew|brian|christopher|eric|roger|steffan|tony|jason|david|mark|george|daniel|alex|fred|tom|aaron|evan|nathan|ryan|william|thomas|james|male)\b/i;
  const hostStyle = () => (prefs.voiceStyle || 'host') === 'host';
  const rank = v => base(v) + (hostStyle() ? (!MALE.test(v.name) ? 10 : /\b(guy|christopher|davis)\b/i.test(v.name) ? -0.5 : 0) : 0);
  const sorted = () => load().slice().sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  function pick() { const want = prefs.voiceName && load().find(v => v.name === prefs.voiceName); return want || sorted()[0] || null; }
  const clean = t => String(t || '').replace(/_{2,}/g, ' blank ').replace(/\s+/g, ' ').trim();
  // speak text; done() runs once when speech ends, fails, or takes too long (never after stop())
  function say(text, done) {
    const my = ++token, words = clean(text).split(' ').length, rate = +prefs.voiceRate || 1;
    let fired = false, guard = 0;
    const fin = () => { if (fired) return; fired = true; clearTimeout(guard); if (my === token && done) done(); };
    if (!ok || !clean(text)) return fin();
    try { speechSynthesis.cancel(); } catch (e) { /* ignore */ }
    const u = new SpeechSynthesisUtterance(clean(text)), v = pick();
    try { if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'en-US'; } catch (e) { u.lang = 'en-US'; }
    // host style: a little lower and a little more measured
    u.rate = rate * (hostStyle() ? 0.94 : 1); u.pitch = hostStyle() ? 0.88 : 1; u.onend = fin; u.onerror = fin;
    guard = setTimeout(fin, (words / 2.5 / rate) * 1000 + 3000);
    setTimeout(() => { if (my === token) { try { speechSynthesis.speak(u); } catch (e) { fin(); } } }, 80);
  }
  function stop() { token++; if (ok) { try { speechSynthesis.cancel(); } catch (e) { /* ignore */ } } }
  return { ok, say, stop, sorted, pick };
})();
let reading = false; // true while the voice is reading a clue (the clue timer waits for it)
const voiceOn = () => Voice.ok && prefs.voice !== 'off' && prefs.sound !== false;
// read the open clue aloud, then start the clue timer
function readClue(force) {
  const c = S && S.cur; if (!c || S.phase !== 'clue') return;
  if (!(force ? Voice.ok && prefs.sound !== false : voiceOn())) { if (!force) startClueTimer(); else toast(prefs.sound === false ? 'Sound is off. Press M to turn it on.' : 'This browser can’t read aloud'); return; }
  reading = true;
  Voice.say(curClue().clue, () => { reading = false; if (S && S.cur === c && S.phase === 'clue' && !c.revealed && c.result == null && !c.timeUp && !Timer.id) startClueTimer(); });
}
function beginClue() { readClue(false); }
function sayAnswer(text) { if (voiceOn() && prefs.voice === 'all') Voice.say(text); }
function readAgain() {
  if (!S) return;
  if (S.phase === 'clue') return readClue(true);
  if (S.phase === 'finalClue' && Voice.ok && prefs.sound !== false) Voice.say(S.final.clue);
}

/* =====================================================================
   SETUP: choosing categories & building a board
   ===================================================================== */
const topicId = (r, i) => 'r' + (r + 1) + '-' + i;
const bankRound = r => BANK['r' + (r + 1)];
const ready = () => prefs.cats[0].length === 6 && prefs.cats[1].length === 6 && prefs.finalIdx >= 0 && prefs.finalIdx < BANK.final.length;
const sig = () => JSON.stringify([prefs.cats, prefs.finalIdx, prefs.dd]);

function weightedRow() { const w = [0, 1, 3, 4, 3]; let x = Math.random() * 11; for (let i = 0; i < 5; i++) { x -= w[i]; if (x < 0) return i; } return 4; }

function buildBoard() {
  const rounds = [0, 1].map(r => {
    const cats = prefs.cats[r].map(ti => {
      const [name, qs] = bankRound(r)[ti];
      const clues = VALUES[r].map((value, k) => {
        const opts = [2 * k, 2 * k + 1].map(j => ({ j, qid: topicId(r, ti) + '-' + j }));
        const fresh = opts.filter(o => !used.q[o.qid]), pool = fresh.length ? fresh : opts, pk = pool[rand(pool.length)];
        const q = qs[pk.j];
        return { qid: pk.qid, clue: q[0], ans: q[1], note: q[2] || '', value, used: false, dd: false };
      });
      return { tid: topicId(r, ti), name, clues };
    });
    shuffle(cats.map((_, i) => i)).slice(0, clamp(prefs.dd[r] | 0, 0, cats.length)).forEach(c => { cats[c].clues[weightedRow()].dd = true; });
    return { cats };
  });
  const f = BANK.final[prefs.finalIdx];
  prefs.prepared = { rounds, final: { idx: prefs.finalIdx, cat: f[0], clue: f[1], ans: f[2], note: f[3] || '' }, sig: sig() };
  savePrefs();
}
function ensurePrepared() {
  if (!ready()) { prefs.prepared = null; return; }
  if (!prefs.prepared || prefs.prepared.sig !== sig()) buildBoard();
}
function randomizeRound(r) {
  const idx = shuffle([...Array(bankRound(r).length).keys()]);
  idx.sort((a, b) => (used.topics[topicId(r, a)] ? 1 : 0) - (used.topics[topicId(r, b)] ? 1 : 0));
  prefs.cats[r] = idx.slice(0, 6);
}
function randomFinal() {
  const idx = shuffle([...Array(BANK.final.length).keys()]);
  idx.sort((a, b) => (used.finals[a] ? 1 : 0) - (used.finals[b] ? 1 : 0));
  prefs.finalIdx = idx[0];
}
function toggleCat(r, i) {
  const list = prefs.cats[r], at = list.indexOf(i);
  if (at >= 0) list.splice(at, 1);
  else if (list.length >= 6) return toast('A board has 6 categories. Click one to remove it first.');
  else list.push(i);
  savePrefs(); render();
}

function startGame() {
  ensurePrepared();
  if (!prefs.prepared) return toast('Pick 6 categories for each round and a Final Round clue first.');
  const P = JSON.parse(JSON.stringify(prefs.prepared)), n = prefs.teamCount;
  S = {
    v: 1, phase: 'intro', round: 0,
    title: (prefs.title || '').trim() || DEF_TITLE, subtitle: (prefs.subtitle || '').trim(),
    teams: prefs.teams.slice(0, n).map((t, i) => ({ name: (t.name || '').trim() || 'Team ' + LETTERS[i], players: parsePlayers(t.players), score: 0, color: TEAM_COLORS[i] })),
    control: rand(n), boards: P.rounds,
    final: Object.assign(P.final, { wagers: Array(n).fill(null), drafts: Array(n).fill(''), results: Array(n).fill(null), started: false, clockDone: false, answerShown: false }),
    cur: null, history: [], hide: false
  };
  const label = (S.subtitle || 'Game') + ' (' + new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ')';
  P.rounds.forEach(b => b.cats.forEach(c => { used.topics[c.tid] = label; c.clues.forEach(q => { used.q[q.qid] = 1; }); }));
  used.finals[P.final.idx] = label;
  store.set('used', used);
  // pre-pick fresh, unused categories so setup is ready for the next office's game
  randomizeRound(0); randomizeRound(1); randomFinal(); prefs.tab = 0;
  prefs.prepared = null; savePrefs();
  Object.keys(shown).forEach(k => delete shown[k]);
  Snd.unlock();
  go('intro');
}
function resumeGame() {
  const g = store.get('game', null); if (!g) return render();
  S = g; Object.keys(shown).forEach(k => delete shown[k]);
  Snd.unlock();
  if (S.phase === 'finalClue' && S.final.started && !S.final.clockDone) S.final.clockDone = true;
  if (S.clock && S.clock.resume) { S.clock.startedAt = Date.now(); delete S.clock.resume; }
  render(); toast('Game resumed');
}
function newGame() {
  FX.stop(); stopTimer(); Snd.stopThink();
  S = null; store.del('game');
  randomizeRound(0); randomizeRound(1); randomFinal(); prefs.prepared = null; prefs.tab = 0; savePrefs();
  render(); toast('Fresh, unused categories picked for the next game. Update the office and team names.', 4000);
}

/* =====================================================================
   GAME FLOW
   ===================================================================== */
const curClue = () => S.boards[S.cur.round].cats[S.cur.c].clues[S.cur.r];
const curKey = () => S.cur ? S.cur.round + '-' + S.cur.c + '-' + S.cur.r : '';
const roundDone = () => S.boards[S.round].cats.every(c => c.clues.every(q => q.used));
const ddMax = t => Math.max(S.teams[t].score, Math.max.apply(null, VALUES[S.round]));
const lowestTeam = () => S.teams.reduce((best, t, i) => (t.score < S.teams[best].score ? i : best), 0);

function go(phase, opt) {
  opt = opt || {};
  closeModal(); Voice.stop(); reading = false;
  if (phase === 'board') startRoundClock();
  if (phase !== 'clue') stopTimer();
  if (S.phase === 'finalClue' && phase !== 'finalClue') Snd.stopThink();
  if (S.phase === 'winner' && phase !== 'winner') FX.stop();
  S.phase = phase; pendingFill = !!opt.fill;
  render();
  if (phase === 'intro' || phase === 'roundIntro' || phase === 'finalIntro' || phase === 'roundEnd') Snd.jingle();
  if (phase === 'dd') Snd.dd();
  if (phase === 'winner') { Snd.fanfare(); FX.show(16000); }
}

function pick(c, r) {
  if (!S || S.phase !== 'board' || busy) return;
  const q = S.boards[S.round].cats[c] && S.boards[S.round].cats[c].clues[r];
  if (!q || q.used) return;
  S.cur = { round: S.round, c, r, tried: [], result: null, revealed: false, dd: q.dd, ddTeam: q.dd ? S.control : null, wager: null, wagerDraft: '', ddSeen: false, timeUp: false };
  Snd.select();
  const el = $(`.val-cell[data-c="${c}"][data-r="${r}"]`, screen);
  zoomFrom(el, () => { if (q.dd) go('dd'); else { go('clue'); beginClue(); } });
}

function stageRect(el) {
  const s = stage.getBoundingClientRect(), r = el.getBoundingClientRect(), k = s.width / W;
  return { x: (r.left - s.left) / k, y: (r.top - s.top) / k, w: r.width / k, h: r.height / k };
}
function zoomFrom(el, done) {
  if (!el) return done();
  busy = true;
  const r = stageRect(el), z = document.createElement('div');
  z.className = 'zoom';
  Object.assign(z.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
  stage.appendChild(z);
  requestAnimationFrame(() => requestAnimationFrame(() => { z.classList.add('go'); Object.assign(z.style, { left: '0px', top: '0px', width: W + 'px', height: H + 'px' }); }));
  setTimeout(() => { busy = false; done(); setTimeout(() => z.remove(), 80); }, 520);
}

function startClueTimer() {
  const c = S && S.cur; if (!c || S.phase !== 'clue' || c.revealed) return;
  const sec = prefs.timer | 0; if (!sec) return;
  c.timeUp = false;
  startTimer(sec, () => { if (S && S.cur === c) { c.timeUp = true; persist(); Snd.timesUp(); } });
}

function right(t) {
  const c = S && S.cur; if (!c || S.phase !== 'clue' || c.result != null || t == null || t >= S.teams.length || c.tried.includes(t)) return;
  if (c.dd && t !== c.ddTeam) return;
  const d = c.dd ? c.wager : curClue().value;
  S.history.push({ t, d, kind: 'right', key: curKey(), prevControl: S.control });
  S.teams[t].score += d; c.result = t; c.tried.push(t); c.revealed = true; S.control = t;
  Voice.stop(); reading = false; stopTimer(); Snd.correct(); if (c.dd) FX.confetti(160);
  render(); sayAnswer(curClue().ans);
}
function wrong(t) {
  const c = S && S.cur; if (!c || S.phase !== 'clue' || c.result != null || t == null || t >= S.teams.length || c.tried.includes(t)) return;
  if (c.dd && t !== c.ddTeam) return;
  const d = -(c.dd ? c.wager : curClue().value);
  S.history.push({ t, d, kind: 'wrong', key: curKey() });
  S.teams[t].score += d; c.tried.push(t);
  Snd.wrong();
  if (reading) { Voice.stop(); reading = false; }
  if (c.dd || c.tried.length >= S.teams.length) { c.revealed = true; stopTimer(); render(); sayAnswer(curClue().ans); return; }
  if (!Timer.id && !c.timeUp) startClueTimer(); // a team buzzed in while the clue was being read
  render();
}
function reveal() {
  const c = S && S.cur; if (!c || S.phase !== 'clue' || c.revealed) return;
  c.revealed = true; Voice.stop(); reading = false; stopTimer(); Snd.reveal(); render(); sayAnswer(curClue().ans);
}
function backToBoard() {
  const c = S && S.cur; if (!c || S.phase !== 'clue') return;
  stopTimer();
  S.boards[c.round].cats[c.c].clues[c.r].used = true;
  S.cur = null;
  if (roundDone()) go('roundEnd'); else go('board');
}
function undo() {
  if (!S) return;
  const h = S.history.pop(); if (!h) return toast('Nothing to undo');
  S.teams[h.t].score -= h.d;
  const c = S.cur;
  if (c && h.key && h.key === curKey()) {
    c.tried = c.tried.filter(x => x !== h.t);
    if (h.kind === 'right') { c.result = null; S.control = h.prevControl; }
  }
  if (h.kind === 'final' && S.final.results) S.final.results[h.t] = null;
  toast(`Undone: ${h.d > 0 ? '+' : ''}${money(h.d)} for ${S.teams[h.t].name}`);
  render();
}
function adjust(t, d) {
  if (!S || t == null || !d) return;
  S.teams[t].score += d; S.history.push({ t, d, kind: 'manual' });
  render(); if ($('.score-rows', overlay)) showScores();
}

function ddGo(el) {
  const c = S.cur; if (!c || S.phase !== 'dd') return;
  const inp = $('#ddWager'), sent = el && el.remote && el.remote.wager;
  let w = digits(sent != null && sent !== '' ? sent : inp && inp.value !== '' ? inp.value : c.wagerDraft);
  const max = ddMax(c.ddTeam);
  if (isNaN(w)) return toast('Type in the team’s wager first');
  if (w > max) { toast(`${S.teams[c.ddTeam].name} can wager up to ${money(max)}`); c.wagerDraft = String(max); render(); return; }
  if (w < 5) w = 5;
  c.wager = w; Snd.select(); go('clue'); beginClue();
}

/* House rule: everyone plays the Final. A team at $0 or less is brought up to $500, or to $100 less
   than the lowest team that has money if that is smaller. Never below $100 and never above that team
   (if it has $50, both have $50). If no team has money, everyone gets $500. */
function finalBankroll() {
  const pos = S.teams.map(t => t.score).filter(v => v > 0);
  if (!pos.length) return 500;
  const low = Math.min.apply(null, pos);
  const amt = Math.min(500, low - 100);
  return amt >= 100 ? amt : Math.min(100, low);
}
function boostForFinal() {
  if (S.final.boosted) return;
  const amt = finalBankroll();
  S.final.boosted = []; S.final.boostAmt = amt;
  S.teams.forEach((t, i) => {
    if (t.score > 0) return;
    S.history.push({ t: i, d: amt - t.score, kind: 'boost' });
    t.score = amt; S.final.boosted.push(i);
  });
}

function cont() {
  if (!S) return;
  switch (S.phase) {
    case 'intro': go('board', { fill: true }); break;
    case 'roundEnd':
      if (S.round === 0) { S.round = 1; S.control = lowestTeam(); go('roundIntro'); }
      else { S.round = 2; boostForFinal(); go('finalIntro'); }
      break;
    case 'roundIntro': go('board', { fill: true }); break;
    case 'finalIntro': go('finalWager'); break;
  }
}
function endRoundNow() {
  if (!S || S.round > 1) return;
  stopTimer(); if (S.cur) S.boards[S.cur.round].cats[S.cur.c].clues[S.cur.r].used = true; S.cur = null; go('roundEnd');
}
function skipToFinal() {
  if (!S) return;
  stopTimer(); S.cur = null; S.round = 2; boostForFinal(); go('finalIntro');
}

function finalLock(el) {
  const sent = (el && el.remote && el.remote.wagers) || [], wagers = [];
  for (let i = 0; i < S.teams.length; i++) {
    const max = Math.max(0, S.teams[i].score);
    if (max === 0) { wagers.push(0); continue; }
    const inp = $(`.wager[data-t="${i}"]`);
    const raw = sent[i] != null && sent[i] !== '' ? sent[i] : inp && inp.value !== '' ? inp.value : (S.final.drafts || [])[i];
    const w = digits(raw);
    if (isNaN(w)) return toast(`Enter a wager for ${S.teams[i].name} ($0 is allowed)`);
    if (w > max) return toast(`${S.teams[i].name} can wager at most ${money(max)}`);
    wagers.push(w);
  }
  S.final.wagers = wagers; go('finalClue'); if (voiceOn()) Voice.say(S.final.clue);
}
function finalClock() {
  if (!S || S.phase !== 'finalClue' || S.final.started) return;
  S.final.started = true; persist();
  const sec = prefs.finalTimer || 30;
  Snd.think(sec);
  startTimer(sec, () => { S.final.clockDone = true; Snd.stopThink(); Snd.timesUp(); render(); }, false);
  render();
}
function finalJudge(t, ok) {
  const F = S.final; if (S.phase !== 'finalReveal' || t == null || F.results[t] != null) return;
  const w = F.wagers[t] || 0, d = ok ? w : -w;
  F.results[t] = ok; S.teams[t].score += d;
  S.history.push({ t, d, kind: 'final' });
  if (ok) { Snd.correct(); FX.confetti(80); } else Snd.wrong();
  render();
}

/* =====================================================================
   RENDERING
   ===================================================================== */
function render() {
  applyTheme();
  const p = S ? S.phase : 'setup';
  stage.classList.toggle('hide-ctrls', !!(S && S.hide));
  stage.classList.toggle('in-game', !!S);
  $('#tb-sound').textContent = prefs.sound !== false ? '\u{1F50A}' : '\u{1F507}';
  ({
    setup: renderSetup, intro: renderIntro, board: renderBoard, clue: renderClue, dd: renderDD,
    roundEnd: renderRoundEnd, roundIntro: renderRoundIntro, finalIntro: renderFinalIntro,
    finalWager: renderFinalWager, finalClue: renderFinalClue, finalReveal: renderFinalReveal, winner: renderWinner
  }[p] || renderSetup)();
  persist();
  setLive({ active: !!S });
}

const shownScore = i => (shown[i] == null ? S.teams[i].score : shown[i]);
function animateScores() {
  S.teams.forEach((t, i) => {
    const from = shownScore(i), to = t.score;
    shown[i] = to;
    if (from === to) return;
    const card = $(`[data-score="${i}"]`, screen); const box = card && card.closest('.team, .rrow');
    if (box) { box.classList.remove('flash-good', 'flash-bad'); void box.offsetWidth; box.classList.add(to > from ? 'flash-good' : 'flash-bad'); }
    const t0 = performance.now(), dur = 750;
    const step = now => {
      const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3), v = Math.round(from + (to - from) * e);
      const el = $(`[data-score="${i}"]`, screen);
      if (el && S && S.teams[i] && S.teams[i].score === to) { el.textContent = money(v); el.classList.toggle('neg', v < 0); }
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

function logoImg(cls) { return logo ? `<img class="${cls}" src="${logo}" alt="">` : ''; }
function topbar() {
  const up = clockLive() && S.clock.done ? `<button class="btn primary ctrl end-round-btn" data-act="endRoundGo">End ${ROUND_LABEL[S.round]} ▶</button>` : '';
  return `<div class="topbar">${logoImg('logo')}<div class="gtitle">${esc(S.title)}</div><div class="round-pill">${ROUND_LABEL[S.round]}</div>${S.subtitle ? `<div class="sub">${esc(S.subtitle)}</div>` : ''}<span class="tb-grow"></span>${clockHTML()}${up}</div>`;
}
function teamCards(mode) {
  return `<div class="scorebar n${S.teams.length}">` + S.teams.map((t, i) => {
    const cls = ['team']; let extra = '';
    if (mode === 'board' && S.control === i) cls.push('control');
    if (mode === 'clue') {
      const c = S.cur, tried = c.tried.includes(i), allowed = !c.dd || i === c.ddTeam;
      if (c.result === i) cls.push('winner');
      else if (tried || !allowed) cls.push('tried');
      const dis = c.result != null || tried || !allowed ? 'disabled' : '';
      extra = `<div class="tbtns ctrl"><button class="btn-ok" data-act="right" data-t="${i}" ${dis} title="Correct (key ${i + 1})">✓</button><button class="btn-no" data-act="wrong" data-t="${i}" ${dis} title="Wrong (Shift+${i + 1})">✗</button></div>`;
    } else extra = `<div class="tplayers">${esc(t.players.join(' · '))}</div>`;
    const s = shownScore(i);
    return `<div class="${cls.join(' ')}" style="--tc:${t.color}" ${mode === 'board' ? `data-act="control" data-t="${i}"` : ''}>
      ${mode === 'board' && S.control === i ? '<div class="ctl-tag">PICKS NEXT</div>' : ''}
      <div class="tname">${esc(t.name)}</div><div class="tscore ${s < 0 ? 'neg' : ''}" data-score="${i}">${money(s)}</div>${extra}</div>`;
  }).join('') + '</div>';
}

/* ----- board ----- */
function renderBoard() {
  const b = S.boards[S.round], fill = pendingFill; pendingFill = false;
  let cells = '';
  b.cats.forEach((c, ci) => { cells += `<div class="cell cat-cell ${c.name.length > 24 ? 'long' : ''}" style="grid-column:${ci + 1};grid-row:1">${esc(c.name)}</div>`; });
  b.cats.forEach((c, ci) => c.clues.forEach((q, ri) => {
    cells += q.used
      ? `<div class="cell val-cell used" style="grid-column:${ci + 1};grid-row:${ri + 2}"></div>`
      : `<div class="cell val-cell" style="grid-column:${ci + 1};grid-row:${ri + 2}" data-act="pick" data-c="${ci}" data-r="${ri}"><span class="dollar">$</span>${q.value.toLocaleString('en-US')}</div>`;
  }));
  screen.innerHTML = `<div class="board-screen">${topbar()}<div class="board ${fill ? 'filling' : ''}">${cells}</div>${teamCards('board')}
    <div class="hint ctrl">Click a dollar amount to open a clue · Click a team card to change who picks next · ☰ menu: scores, undo &amp; options</div></div>`;
  if (fill) runFill();
  animateScores();
}
function runFill() {
  const board = $('.board', screen), vals = shuffle($$('.val-cell', board)), cats = $$('.cat-cell', board);
  Snd.fill();
  vals.forEach((el, i) => setTimeout(() => el.classList.add('in'), 80 + i * 36));
  const t = 80 + vals.length * 36 + 200;
  cats.forEach((el, i) => setTimeout(() => { el.classList.add('in'); Snd.blip(i); }, t + i * 240));
  setTimeout(() => board.classList.remove('filling'), t + cats.length * 240 + 400);
}

/* ----- clue ----- */
function clueFont(len, big) { const s = len < 70 ? 84 : len < 110 ? 74 : len < 150 ? 66 : len < 200 ? 58 : 52; return big ? s : s; }
function renderClue() {
  const c = S.cur, q = curClue(), cat = S.boards[c.round].cats[c.c];
  const head = c.dd ? `<span class="dd-banner">Daily Double</span> · ${esc(S.teams[c.ddTeam].name)} wagered ${money(c.wager)}` : money(q.value);
  screen.innerHTML = `<div class="clue-screen">
    <div class="clue-head"><div class="ccat">${esc(cat.name)}</div>${clockHTML()}<div class="cval">${head}</div></div>
    <div class="timer ${c.timeUp ? 'done' : ''}"><div class="bar"></div><div class="secs"></div></div>
    <div class="clue-body"><div class="clue-text" style="font-size:${clueFont(q.clue.length)}px">${esc(q.clue)}</div>
      <div class="answer ${c.revealed ? 'show' : ''}"><div class="resp">${esc(q.ans)}</div>${q.note ? `<div class="note">${esc(q.note)}</div>` : ''}</div></div>
    <div class="clue-foot">${teamCards('clue')}
      <div class="actions ctrl">${c.revealed ? '' : '<button class="btn" data-act="reveal">Show answer <kbd>Space</kbd></button>'}
        <button class="btn ${c.revealed ? 'primary' : ''}" data-act="next">Back to board <kbd>Enter</kbd></button>
        <button class="btn" data-act="undo">Undo <kbd>Ctrl+Z</kbd></button></div>
      <div class="hint ctrl">Keys: <b>1–${S.teams.length}</b> = team got it right · <b>Shift+1–${S.teams.length}</b> = wrong (subtracts) · <b>Space</b> = show answer, no points · <b>T</b> = restart timer · <b>V</b> = read it again · <b>H</b> = hide these controls</div></div>
  </div>`;
  animateScores();
}

/* ----- daily double ----- */
function renderDD() {
  const c = S.cur, cat = S.boards[c.round].cats[c.c], first = !c.ddSeen; c.ddSeen = true;
  const max = ddMax(c.ddTeam), base = Math.max.apply(null, VALUES[S.round]);
  const quick = [...new Set([base / 2, base, max].filter(v => v <= max))];
  screen.innerHTML = `<div class="splash dd-screen ${first ? '' : 'settled'}"><div class="rays"></div>
    <div class="big-title">Daily<br>Double</div>
    <div class="dd-panel ctrl">
      <div class="dd-cat">Category: <span>${esc(cat.name)}</span></div>
      <div class="dd-row">${S.teams.map((t, i) => `<button class="tpick ${i === c.ddTeam ? 'on' : ''}" style="--tc:${t.color}" data-act="ddTeam" data-t="${i}">${esc(t.name)}<small>${money(t.score)}</small></button>`).join('')}</div>
      <div class="dd-row"><span class="lbl">Wager</span><input id="ddWager" class="wager-input" type="text" inputmode="numeric" autocomplete="off" value="${esc(c.wagerDraft)}" placeholder="$"><span class="lbl">up to ${money(max)}</span></div>
      <div class="dd-row">${quick.map(v => `<button class="btn small" data-act="ddQuick" data-v="${v}">${v === max ? 'All in: ' : ''}${money(v)}</button>`).join('')}</div>
      <div class="dd-row"><button class="btn primary big" data-act="ddGo">Show the clue ▶</button></div>
    </div></div>`;
}

/* ----- splashes ----- */
function standingsHTML() {
  return `<div class="standings">${S.teams.map((t, i) => ({ t, i })).sort((a, b) => b.t.score - a.t.score).map((o, k) =>
    `<div class="st" style="--tc:${o.t.color}"><div class="r">${['1st', '2nd', '3rd', '4th'][k]}</div><div class="n">${esc(o.t.name)}</div><div class="s ${o.t.score < 0 ? 'neg' : ''}">${money(o.t.score)}</div></div>`).join('')}</div>`;
}
function renderIntro() {
  screen.innerHTML = `<div class="splash intro"><div class="rays"></div>${logoImg('intro-logo')}
    <div class="big-title ${S.title.length > 22 ? 'mid' : ''}">${esc(S.title)}</div>
    ${S.subtitle ? `<div class="subtitle">${esc(S.subtitle)}</div>` : ''}
    <div class="intro-teams">${S.teams.map((t, i) => `<div class="it" style="--tc:${t.color};animation-delay:${0.6 + i * 0.15}s"><b>${esc(t.name)}</b><span>${esc(t.players.join(' · ')) || '&nbsp;'}</span></div>`).join('')}</div>
    <div class="house-rules"><span>Slap the table to buzz in</span><span>Answer in the form of a question</span><span>Wrong answers lose points</span></div>
    <button class="btn primary big ctrl" data-act="continue">Let's play! ▶</button></div>`;
}
function renderRoundEnd() {
  const next = S.round === 0 ? 'Round Two' : 'the Final Round';
  screen.innerHTML = `<div class="splash"><div class="rays"></div><div class="kicker">End of ${ROUND_LABEL[S.round]}</div>
    <div class="big-title mid">The scores so far</div>${standingsHTML()}
    <button class="btn primary big ctrl" data-act="continue">On to ${next} ▶</button></div>`;
}
function renderRoundIntro() {
  const t = S.teams[S.control];
  screen.innerHTML = `<div class="splash"><div class="rays"></div><div class="kicker">Get ready for</div>
    <div class="big-title">Round<br>Two</div>
    <div class="round-note">Every value is <b>doubled</b> · <b>${prefs.dd[1] || 2}</b> Daily Doubles are hidden on the board</div>
    <div class="round-note" style="animation-delay:.55s"><span style="color:${t.color}">${esc(t.name)}</span> has the lowest score, so they pick first</div>
    <button class="btn primary big ctrl" data-act="continue">Reveal the board ▶</button></div>`;
}
function renderFinalIntro() {
  screen.innerHTML = `<div class="splash final-screen"><div class="rays"></div><div class="kicker">It's time for the</div>
    <div class="big-title">Final Round</div>
    <div class="round-note">Today's category is</div>
    <div class="final-cat">${esc(S.final.cat)}</div>
    ${boostNote()}
    <div class="round-note" style="animation-delay:.9s">Each team: secretly write down a wager, from $0 up to your current score</div>
    <button class="btn primary big ctrl" data-act="continue">Enter the wagers ▶</button></div>`;
}
function boostNote() {
  const b = S.final.boosted || [];
  if (!b.length) return '';
  const names = b.map(i => `<b style="color:${S.teams[i].color}">${esc(S.teams[i].name)}</b>`);
  const list = names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0];
  return `<div class="round-note boost-note" style="animation-delay:.7s">Everyone plays! ${list} ${b.length > 1 ? 'start' : 'starts'} the Final with ${money(S.final.boostAmt)}.</div>`;
}
function wagerRows() {
  return S.teams.map((t, i) => {
    const max = Math.max(0, t.score);
    return `<div class="wrow" style="--tc:${t.color}"><div class="n">${esc(t.name)}</div><div class="s">${money(t.score)}</div>
      <div class="m">${max > 0 ? 'Can wager $0 to ' + money(max) : 'Score is $0 or less, so no wager'}${(S.final.boosted || []).includes(i) ? ' (everyone-plays bonus)' : ''}</div>
      <div>${max > 0 ? `<input class="wager wager-input" data-t="${i}" type="text" inputmode="numeric" autocomplete="off" value="${esc((S.final.drafts || [])[i] || '')}" placeholder="$">` : '<b>$0</b>'}</div></div>`;
  }).join('');
}
function renderFinalWager() {
  screen.innerHTML = `<div class="splash final-screen"><div class="rays"></div><div class="kicker">Final Round · ${esc(S.final.cat)}</div>
    <div class="big-title mid">Lock in your wagers</div>
    <div class="round-note">Host: type each team's wager. They stay hidden until the reveal.</div>
    <div class="wager-table ctrl">${wagerRows()}</div>
    <button class="btn primary big ctrl" data-act="finalLock">Lock wagers &amp; show the clue ▶</button></div>`;
}
function renderFinalClue() {
  const F = S.final;
  const btn = !F.started ? `<button class="btn primary big" data-act="finalClock">Start the ${prefs.finalTimer || 30}-second clock <kbd>Space</kbd></button>`
    : F.clockDone ? `<button class="btn primary big" data-act="finalReveal">Reveal the responses ▶</button>` : '';
  screen.innerHTML = `<div class="clue-screen final-clue-screen">
    <div class="clue-head"><div class="ccat">Final Round · ${esc(F.cat)}</div><div class="cval"></div></div>
    <div class="timer ${F.clockDone ? 'done' : ''}"><div class="bar"></div><div class="secs"></div></div>
    <div class="clue-body"><div class="clue-text" style="font-size:${clueFont(F.clue.length)}px">${esc(F.clue)}</div></div>
    <div class="clue-foot"><div class="q-rule">Write your response in the form of a question</div><div class="actions ctrl" style="margin-bottom:40px">${btn}</div></div></div>`;
}
function renderFinalReveal() {
  const F = S.final;
  const order = S.teams.map((t, i) => i).sort((a, b) => (S.teams[a].score - (F.results[a] == null ? 0 : (F.results[a] ? F.wagers[a] : -F.wagers[a]))) - (S.teams[b].score - (F.results[b] == null ? 0 : (F.results[b] ? F.wagers[b] : -F.wagers[b]))));
  const allDone = F.results.every(r => r != null);
  const rows = order.map(i => {
    const t = S.teams[i], r = F.results[i], s = shownScore(i);
    return `<div class="rrow" style="--tc:${t.color}"><div class="n">${esc(t.name)}</div>
      <div class="tscore ${s < 0 ? 'neg' : ''}" data-score="${i}">${money(s)}</div>
      <div class="w ${r == null ? 'hidden' : ''}">${r == null ? 'Wager: ????' : 'Wager: ' + money(F.wagers[i])}</div>
      <div>${r == null ? `<span class="tbtns ctrl" style="margin:0"><button class="btn-ok" data-act="finalJudge" data-t="${i}" data-ok="1" title="Correct (key ${i + 1})">✓</button><button class="btn-no" data-act="finalJudge" data-t="${i}" data-ok="0" title="Wrong (Shift+${i + 1})">✗</button></span>`
        : `<span class="res ${r ? 'ok' : 'no'}">${r ? 'Correct' : 'Incorrect'}</span>`}</div></div>`;
  }).join('');
  screen.innerHTML = `<div class="splash final-screen" style="justify-content:flex-start;padding-top:60px"><div class="rays"></div>
    <div class="kicker">Final Round · ${esc(F.cat)}</div>
    <div class="clue-text" style="font-size:40px;max-width:1600px;margin-top:14px">${esc(F.clue)}</div>
    <div class="answer final-answer ${F.answerShown ? 'show' : ''}"><div class="resp">${esc(F.ans)}</div>${F.note ? `<div class="note">${esc(F.note)}</div>` : ''}</div>
    <div class="reveal-rows">${rows}</div>
    <div class="actions ctrl" style="margin-top:28px">${F.answerShown ? '' : '<button class="btn" data-act="finalAnswer">Show correct response</button>'}
      ${allDone ? '<button class="btn primary big" data-act="crown" style="margin-top:0">Crown the champion \u{1F3C6}</button>' : '<span class="hint" style="margin:0">Ask each team for their response, then mark it ✓ or ✗ (keys 1–4 / Shift+1–4)</span>'}</div></div>`;
  animateScores();
}

/* ----- winner ----- */
function renderWinner() {
  const max = Math.max.apply(null, S.teams.map(t => t.score));
  const winners = S.teams.filter(t => t.score === max);
  const others = S.teams.filter(t => t.score !== max).sort((a, b) => b.score - a.score);
  const named = n => (/^(team|the)\b/i.test(n) ? n : 'Team ' + n);
  screen.innerHTML = `<div class="splash winner-screen"><div class="rays"></div>${logoImg('win-logo')}
    <div class="congrats">Congratulations!</div>
    ${winners.map((w, wi) => `<div class="wteam" style="--tc:${w.color}">${esc(named(w.name))}</div>
      ${w.players.length ? `<div class="wplayers">${w.players.map((p, k) => `<span style="animation-delay:${1.1 + wi * 0.4 + k * 0.12}s">${esc(p)}</span>`).join('')}</div>` : ''}`).join('<div class="wand">&amp;</div>')}
    <div class="wscore">${winners.length > 1 ? 'Tied at ' : 'Winning with '}${money(max)}</div>
    ${others.length ? `<div class="standings">${others.map(t => `<div class="st" style="--tc:${t.color}"><div class="n">${esc(t.name)}</div><div class="s ${t.score < 0 ? 'neg' : ''}">${money(t.score)}</div></div>`).join('')}</div>` : ''}
    <div class="win-actions ctrl"><button class="btn" data-act="replayFx">\u{1F386} Celebrate again</button><button class="btn" data-act="printKey">Answer key</button><button class="btn primary" data-act="newGame">Set up the next game ▶</button></div></div>`;
}

/* ----- setup ----- */
function renderSetup() {
  ensurePrepared();
  const saved = store.get('game', null), tab = prefs.tab, R = tab < 2 ? tab : null;
  const n = prefs.teamCount, usedCount = Object.keys(used.topics).length;
  const teamsHTML = prefs.teams.slice(0, n).map((t, i) => `<div class="team-edit" style="--tc:${TEAM_COLORS[i]}"><div class="swatch"></div>
      <input type="text" data-field="tname" data-t="${i}" value="${esc(t.name)}" placeholder="Team ${LETTERS[i]} name" maxlength="28">
      <textarea rows="2" data-field="tplayers" data-t="${i}" placeholder="Player names: one per line, or separated by commas">${esc(t.players)}</textarea></div>`).join('');
  let boardHTML;
  if (R != null) {
    const list = prefs.cats[R];
    boardHTML = `<div class="chips">${bankRound(R).map((tp, i) => {
      const at = list.indexOf(i), u = used.topics[topicId(R, i)];
      return `<div class="chip ${at >= 0 ? 'sel' : ''} ${u ? 'used' : ''}" data-act="toggleCat" data-r="${R}" data-i="${i}">${esc(tp[0])}${at >= 0 ? `<span class="num">${at + 1}</span>` : ''}${u ? `<span class="usedtag">Used: ${esc(u)}</span>` : ''}</div>`;
    }).join('')}</div>
    <div class="board-actions"><button class="btn" data-act="randomRound" data-r="${R}">\u{1F3B2} Pick 6 at random</button><button class="btn" data-act="clearRound" data-r="${R}">Clear</button>
      <button class="btn" data-act="redeal" ${ready() ? '' : 'disabled'}>↻ Re-deal clues &amp; Daily Doubles</button><button class="btn" data-act="editQ" data-r="${R}">✎ Edit questions</button>
      <span class="note">Board columns follow the numbers. Random picks skip categories used in earlier games.</span></div>`;
  } else {
    boardHTML = `<div class="chips">${BANK.final.map((f, i) => { const u = used.finals[i];
      return `<div class="chip final-chip ${prefs.finalIdx === i ? 'sel' : ''} ${u ? 'used' : ''}" data-act="pickFinal" data-i="${i}" title="${esc(f[1] + '  ANSWER: ' + f[2])}"><div>${esc(f[0])}<small>Hover to preview the clue</small></div>${prefs.finalIdx === i ? '<span class="num">✓</span>' : ''}${u ? `<span class="usedtag">Used: ${esc(u)}</span>` : ''}</div>`; }).join('')}</div>
    <div class="board-actions"><button class="btn" data-act="randomFinal">\u{1F3B2} Pick at random</button><button class="btn" data-act="editQ" data-r="2">✎ Edit questions</button><span class="note">Hover over a category to preview its clue and answer (best done before the TV is on).</span></div>`;
  }
  const cnt = r => `<span class="cnt ${prefs.cats[r].length === 6 ? 'ok' : ''}">${prefs.cats[r].length}/6</span>`;
  const sv = saved && saved.phase !== 'winner' ? saved : null;
  screen.innerHTML = `<div class="setup ${sv ? 'has-resume' : ''}">
    <header>${logoImg('setup-logo')}<div class="setup-title"><div class="kicker">Host setup</div><div class="h">${esc(prefs.title || DEF_TITLE)}</div></div></header>
    ${sv ? `<div class="resume"><span>⏸ Game in progress: <b>${esc(sv.subtitle || sv.title)}</b>, ${ROUND_LABEL[Math.min(sv.round, 2)]}. ${sv.teams.map(t => esc(t.name) + ' ' + money(t.score)).join(' · ')}</span><span class="sp"></span>
      <button class="btn primary" data-act="resume">Resume game</button><button class="btn danger" data-act="discard">Discard</button></div>` : ''}
    <div class="left-col">
      <div class="panel"><h3>The game</h3>
        <div class="field"><label>Game title (shown on the TV)</label><input type="text" data-field="title" value="${esc(prefs.title)}" maxlength="40"></div>
        <div class="field" style="margin-bottom:0"><label>Office / event name</label><input type="text" data-field="subtitle" value="${esc(prefs.subtitle)}" placeholder="e.g. Downtown Office Lunch & Learn" maxlength="60"></div></div>
      <div class="panel teams-panel"><h3>Teams <span class="grow"></span><span class="seg">${[2, 3, 4].map(k => `<button class="${k === n ? 'on' : ''}" data-act="teamCount" data-v="${k}">${k} teams</button>`).join('')}</span></h3>${teamsHTML}</div>
    </div>
    <div class="right-col"><div class="panel">
      <div class="tabs"><div class="tab ${tab === 0 ? 'on' : ''}" data-act="tab" data-v="0">Round One ${cnt(0)}</div><div class="tab ${tab === 1 ? 'on' : ''}" data-act="tab" data-v="1">Round Two ${cnt(1)}</div>
        <div class="tab ${tab === 2 ? 'on' : ''}" data-act="tab" data-v="2">Final Round <span class="cnt ${prefs.finalIdx >= 0 ? 'ok' : ''}">${prefs.finalIdx >= 0 ? '✓' : '0/1'}</span></div>
        <span class="grow"></span>${usedCount ? `<button class="small-link" data-act="resetUsed">Clear "used" history (${usedCount} categories)</button>` : ''}</div>
      ${boardHTML}</div></div>
    <div class="setup-foot">
      <div class="opt"><span class="lab">Timers</span><button class="btn small" data-act="settings" title="Clue timer, round clock and the voice">${settingsSummary()}</button></div>
      <div class="opt"><span class="lab">Colors</span><input type="color" data-field="board" value="${esc(prefs.board)}" title="Board color"><input type="color" data-field="accent" value="${esc(prefs.accent)}" title="Accent color"><button class="small-link" data-act="colors" data-v="envoy" title="Envoy navy and white">Envoy</button><button class="small-link" data-act="colors" data-v="gold" title="Classic quiz-show navy and gold">Gold</button></div>
      <div class="opt"><span class="lab">Logo</span><button class="btn small" data-act="logo">${logo ? 'Change' : 'Upload'}</button>${logo ? '<button class="small-link" data-act="logoRemove">remove</button>' : ''}</div>
      <span class="grow"></span>
      <button class="btn" data-act="printKey" ${ready() ? '' : 'disabled'} title="Print the clues and answers for this exact board">Answer key</button>
      <button class="btn" data-act="console" title="Open a second window with answers and controls for your laptop screen">Host screen</button>
      <button class="btn" data-act="printBank" title="Print or review all 610 clues">All questions</button>
      <button class="btn primary start-btn" data-act="start" ${ready() ? '' : 'disabled'}>Start game ▶</button>
    </div></div>`;
}
function setupField(el, f) {
  const t = el.dataset.t != null ? +el.dataset.t : null;
  if (f === 'title') { prefs.title = el.value; const h = $('.setup-title .h'); if (h) h.textContent = el.value || DEF_TITLE; }
  else if (f === 'subtitle') prefs.subtitle = el.value;
  else if (f === 'tname') prefs.teams[t].name = el.value;
  else if (f === 'tplayers') prefs.teams[t].players = el.value;
  else if (f === 'board' || f === 'accent') { prefs[f] = el.value; applyTheme(); }
  savePrefs();
}

/* =====================================================================
   MODALS
   ===================================================================== */
function modal(html, wide, cls) { overlay.innerHTML = `<div class="modal-back" data-act="closeBack"><div class="modal ${cls || ''}" ${wide ? 'style="min-width:1300px"' : ''}>${html}</div></div>`; }
function closeModal() { const wasEditor = !!$('.modal.editor', overlay); overlay.innerHTML = ''; confirmFn = null; if (wasEditor && !S) render(); }
function askConfirm(msg, fn, yes) {
  modal(`<h2>Are you sure?</h2><p>${msg}</p><div class="actions" style="justify-content:flex-end"><button class="btn" data-act="close">Cancel</button><button class="btn primary" data-act="yes">${yes || 'Yes'}</button></div>`);
  confirmFn = fn;
}
function showMenu() {
  if (!S) return showHelp();
  const inRound = S.round <= 1;
  modal(`<h2>Host menu</h2>
    <div class="menu-grid">
      <button class="btn" data-act="scores">± Adjust scores</button>
      <button class="btn" data-act="undo">↶ Undo last score change</button>
      <button class="btn" data-act="hide">${S.hide ? '\u{1F441} Show' : '\u{1F648} Hide'} on-screen controls (H)</button>
      <button class="btn" data-act="console">\u{1F5A5} Open host screen (answers)</button>
      <button class="btn" data-act="printKey">\u{1F5A8} Print answer key</button>
      <button class="btn" data-act="help">⌨ Keyboard shortcuts</button>
    </div>
    <div class="menu-sec">Who picks next?</div>
    <div class="dd-row" style="justify-content:flex-start">${S.teams.map((t, i) => `<button class="tpick ${S.control === i ? 'on' : ''}" style="--tc:${t.color}" data-act="control" data-t="${i}">${esc(t.name)}</button>`).join('')}</div>
    ${clockLive() ? `<div class="menu-sec">Round clock: ${S.clock.done ? "time's up" : fmtClock(clockLeft()) + ' left'}</div>
    <div class="menu-grid">${S.clock.done ? '<span></span>' : `<button class="btn" data-act="clockPause">${S.clock.startedAt ? '⏸ Pause the clock (P)' : '▶ Start the clock (P)'}</button>`}<button class="btn" data-act="clockAdd">+ Add 1 minute</button></div>` : ''}
    <div class="menu-sec">Voice</div>
    <div class="menu-grid"><button class="btn" data-act="voiceToggle">${voiceOn() ? '🔇 Stop reading clues aloud' : '🗣 Read clues aloud'}</button><button class="btn" data-act="settings">⏱ Timers &amp; voice settings</button></div>
    <div class="menu-sec">Running short on time?</div>
    <div class="menu-grid">
      ${inRound ? `<button class="btn" data-act="endRound">⏭ End ${ROUND_LABEL[S.round]} now</button>` : '<span></span>'}
      ${S.round < 2 ? '<button class="btn" data-act="skipFinal">⏩ Skip to the Final Round</button>' : '<span></span>'}
      <button class="btn danger" data-act="quit">✖ Quit to setup (game is saved)</button>
      <button class="btn primary" data-act="close">Close</button>
    </div>`);
}
function settingsSummary() {
  return [(prefs.timer | 0) ? (prefs.timer | 0) + 's clues' : 'No clue timer', (+prefs.roundMin) ? prefs.roundMin + ' min rounds' : 'No round clock', voiceOn() ? 'Voice on' : 'Voice off'].join(' · ');
}
function showSettings() {
  const seg = (act, cur, opts) => `<span class="seg">${opts.map(([v, l]) => `<button class="${String(cur) === String(v) ? 'on' : ''}" data-act="${act}" data-v="${v}">${l}</button>`).join('')}</span>`;
  const voices = Voice.sorted(), auto = Voice.pick();
  const vsel = Voice.ok
    ? `<select class="vsel" data-set="voiceName"><option value="">Best available${auto && !prefs.voiceName ? ' (' + esc(auto.name) + ')' : ''}</option>${voices.map(v => `<option value="${esc(v.name)}" ${v.name === prefs.voiceName ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select><button class="btn small" data-act="voiceTest">▶ Test</button>`
    : '<span class="muted-note">This browser can’t read aloud. Use Chrome or Edge.</span>';
  modal(`<h2>Timers &amp; voice</h2><div class="set-grid">
    <div class="set-lab">Clue timer</div><div>${seg('timer', prefs.timer | 0, [[0, 'Off'], [5, '5s'], [10, '10s'], [15, '15s'], [20, '20s'], [30, '30s']])}<div class="set-note">How long teams have to buzz in. With the voice on, it starts when the clue has been read.</div></div>
    <div class="set-lab">Round clock</div><div>${seg('roundMin', +prefs.roundMin || 0, [[0, 'Off'], [5, '5 min'], [6, '6 min'], [8, '8 min'], [10, '10 min'], [12, '12 min'], [15, '15 min']])}<div class="set-note">Counts down each round at the top of the board and on the Host screen. When it runs out, click End Round to move on. P pauses it.</div></div>
    <div class="set-lab">Read aloud</div><div>${seg('voice', prefs.voice || 'clues', [['off', 'Off'], ['clues', 'Clues'], ['all', 'Clues &amp; answers']])}<div class="set-note">Press V during a clue to hear it again.</div></div>
    <div class="set-lab">Voice</div><div class="vrow">${vsel}</div>
    <div class="set-lab">Style</div><div>${seg('voiceStyle', prefs.voiceStyle || 'host', [['host', 'Game-show host'], ['standard', 'Standard']])}<div class="set-note">Game-show host picks a deeper male voice (when the computer has one) with a calm, measured pace.</div></div>
    <div class="set-lab">Speed</div><div>${seg('voiceRate', +prefs.voiceRate || 1, [[0.85, 'Slower'], [1, 'Normal'], [1.15, 'Faster']])}</div>
  </div><div class="actions" style="justify-content:flex-end;margin-top:26px"><button class="btn primary" data-act="close">Done</button></div>`, false, 'settings');
}
function showScores() {
  if (!S) return;
  const step = S.round === 1 ? 400 : 200;
  modal(`<h2>Adjust scores</h2><div class="score-rows">${S.teams.map((t, i) => `<div class="score-row" style="--tc:${t.color}"><div class="n">${esc(t.name)}</div><div class="s ${t.score < 0 ? 'neg' : ''}">${money(t.score)}</div>
      <button class="btn small" data-act="adj" data-t="${i}" data-d="${-5 * step}">−${money(5 * step)}</button><button class="btn small" data-act="adj" data-t="${i}" data-d="${-step}">−${money(step)}</button>
      <button class="btn small" data-act="adj" data-t="${i}" data-d="${step}">+${money(step)}</button><button class="btn small" data-act="adj" data-t="${i}" data-d="${5 * step}">+${money(5 * step)}</button>
      <input type="text" inputmode="numeric" id="set-${i}" placeholder="Set to…"><button class="btn small" data-act="setScore" data-t="${i}">Set</button></div>`).join('')}</div>
    <div class="actions" style="justify-content:space-between;margin-top:24px"><button class="btn" data-act="undo">↶ Undo last change</button><button class="btn primary" data-act="close">Done</button></div>`, true);
}
function showHelp() {
  modal(`<h2>Keyboard shortcuts</h2><div class="keys-table">
    <div><kbd>1</kbd><kbd>2</kbd><kbd>3</kbd><kbd>4</kbd></div><div>That team answered correctly (adds the points)</div>
    <div><kbd>Shift</kbd>+<kbd>1</kbd>…<kbd>4</kbd> or <kbd>Q</kbd><kbd>W</kbd><kbd>E</kbd><kbd>R</kbd></div><div>That team answered wrong (subtracts the points)</div>
    <div><kbd>Space</kbd></div><div>Show the answer, no points awarded / start the Final clock</div>
    <div><kbd>Enter</kbd></div><div>Show the answer, then back to the board / continue</div>
    <div><kbd>Esc</kbd></div><div>Back to the board / close a window</div>
    <div><kbd>Ctrl</kbd>+<kbd>Z</kbd></div><div>Undo the last score change</div>
    <div><kbd>T</kbd></div><div>Restart the clue timer</div>
    <div><kbd>V</kbd></div><div>Read the clue aloud again</div>
    <div><kbd>P</kbd></div><div>Pause or restart the round clock</div>
    <div><kbd>H</kbd></div><div>Hide or show host controls on the TV</div>
    <div><kbd>F</kbd> / <kbd>M</kbd></div><div>Full screen / mute sounds</div>
  </div><p style="font-size:20px;opacity:.8;margin-top:22px">Responses must be phrased as a question ("What is escrow?"). If not, press Shift+number to mark it wrong.<br>Tip: click "Host screen" to open a second window that shows every answer. Drag it to your laptop screen and put this window on the TV.</p>
  <div class="actions" style="justify-content:flex-end"><button class="btn primary" data-act="close">Got it</button></div>`);
}

/* =====================================================================
   HOST (MODERATOR) SCREEN
   The same file opened with "#host" at the end of the address shows the answers and
   scoring buttons, for the laptop screen. The two windows talk through localStorage,
   so either one can be refreshed without breaking the link.
   ===================================================================== */
function openConsole() {
  closeModal();
  let w = null;
  try { w = window.open(location.href.split('#')[0] + '#host', 'envoyHostScreen', 'width=1100,height=860'); } catch (e) { w = null; }
  if (!w) return toast('Pop-ups are blocked. Allow pop-ups for this page, or open this same file in a new window and add #host to the end of the address.', 6000);
  try { w.focus(); } catch (e) { /* ignore */ }
  toast('Host screen opened. Drag it to your laptop screen.');
}

// main window: run a button press or key press sent from the host screen
function onHostCommand(e) {
  if (e.key !== KEY + 'cmd' || !e.newValue) return;
  let c; try { c = JSON.parse(e.newValue); } catch (err) { return; }
  if (!c || !c.act) return;
  const d = c.data || {};
  if (c.act === 'key') {
    onKey({ key: d.key || '', code: d.code || '', shiftKey: !!d.shift, ctrlKey: !!d.ctrl, metaKey: false, altKey: false, target: document.body, preventDefault() {} });
    return;
  }
  if (!S) return toast('Start or resume the game in this window first');
  act(c.act, { dataset: d, remote: d });
}

function hostClock() {
  if (!clockLive() || !['board', 'clue', 'dd'].includes(S.phase)) return '';
  const k = S.clock;
  return `<div class="hclock ${k.done ? 'up' : ''}"><span>Round clock</span><b class="rclock"></b>
    ${k.done ? `<button class="p" data-act="endRoundGo">End ${ROUND_LABEL[S.round]} ▶</button>` : `<button data-act="clockPause">${k.startedAt ? 'Pause' : 'Start'}</button><button data-act="endRoundAsk">End round now</button>`}<button data-act="clockAdd">+1 min</button></div>`;
}
function consoleScores() {
  return `<div class="scores">${S.teams.map((t, i) => `<div class="sc ${S.control === i ? 'ctl' : ''}" style="border-color:${t.color}"><div class="n" style="color:${t.color}" data-act="control" data-t="${i}">${esc(t.name)}${S.control === i ? ' ← picks' : ''}</div><div class="s ${t.score < 0 ? 'neg' : ''}">${money(t.score)}</div>
    <div class="adj"><button data-act="adj" data-t="${i}" data-d="-100">−100</button><button data-act="adj" data-t="${i}" data-d="100">+100</button></div></div>`).join('')}</div>`;
}
function consoleBody() {
  const p = S.phase;
  if (p === 'board') {
    const b = S.boards[S.round];
    let g = b.cats.map(c => `<div class="h">${esc(c.name)}</div>`).join('');
    for (let r = 0; r < 5; r++) b.cats.forEach((c, ci) => { const q = c.clues[r]; g += q.used ? '<div class="u">.</div>' : `<div class="${q.dd ? 'dd' : ''}" data-act="pick" data-c="${ci}" data-r="${r}">$${q.value}</div>`; });
    return `<p class="muted">Click a value here or on the TV to open the clue. "DD" marks a hidden Daily Double.</p><div class="mb">${g}</div>
      <div class="row"><button data-act="undo">Undo last score change</button><button data-act="hide">${S.hide ? 'Show' : 'Hide'} controls on TV</button></div>`;
  }
  if (p === 'clue') {
    const c = S.cur, q = curClue(), cat = S.boards[c.round].cats[c.c];
    const btn = (i, ok) => { const dis = c.result != null || c.tried.includes(i) || (c.dd && i !== c.ddTeam); return `<button class="${ok ? 'ok' : 'no'}" data-act="${ok ? 'right' : 'wrong'}" data-t="${i}" ${dis ? 'disabled' : ''}>${ok ? '✓' : '✗'} ${esc(S.teams[i].name)}</button>`; };
    return `<div class="q"><div class="cat">${esc(cat.name)} · ${c.dd ? 'DAILY DOUBLE: ' + esc(S.teams[c.ddTeam].name) + ' wagered ' + money(c.wager) : money(q.value)}</div>
      <div class="timer"><div class="bar"></div></div><div class="clue">${esc(q.clue)}</div><div class="ans">${esc(q.ans)}</div>${q.note ? `<div class="note">${esc(q.note)}</div>` : ''}<div class="muted" style="margin-top:8px">Only accept it if it's phrased as a question.</div></div>
      <div class="row">${S.teams.map((t, i) => btn(i, true)).join('')}</div><div class="row">${S.teams.map((t, i) => btn(i, false)).join('')}</div>
      <div class="row">${c.revealed ? '<span class="muted">Answer is showing on the TV.</span>' : '<button data-act="reveal">Show answer on TV (no points)</button>'}<button class="p" data-act="next">Back to board</button><button data-act="undo">Undo</button><button data-act="timerRestart">Restart timer</button></div>`;
  }
  if (p === 'dd') {
    const c = S.cur, q = curClue(), cat = S.boards[c.round].cats[c.c], max = ddMax(c.ddTeam);
    return `<div class="q"><div class="cat">DAILY DOUBLE · ${esc(cat.name)}</div><div class="clue">${esc(q.clue)}</div><div class="ans">${esc(q.ans)}</div></div>
      <div class="row">Team: ${S.teams.map((t, i) => `<button class="${i === c.ddTeam ? 'p' : ''}" data-act="ddTeam" data-t="${i}">${esc(t.name)}</button>`).join('')}</div>
      <div class="row">Wager: <input id="ddWager" type="text" inputmode="numeric" value="${esc(c.wagerDraft)}"> up to ${money(max)} <button data-act="ddQuick" data-v="${max}">All in</button><button class="p" data-act="ddGo">Show the clue</button></div>`;
  }
  if (p === 'finalWager') {
    return `<div class="q"><div class="cat">FINAL ROUND · ${esc(S.final.cat)}</div><div class="clue">${esc(S.final.clue)}</div><div class="ans">${esc(S.final.ans)}</div></div>
      <h1 style="margin-top:14px">Wagers</h1>${S.teams.map((t, i) => { const max = Math.max(0, t.score); return `<div class="trow"><b style="color:${t.color}">${esc(t.name)}</b><span>${money(t.score)}</span><span>${max > 0 ? `<input class="wager" data-t="${i}" type="text" inputmode="numeric" value="${esc((S.final.drafts || [])[i] || '')}"> max ${money(max)}` : '$0 (not eligible)'}</span></div>`; }).join('')}
      <div class="row"><button class="p" data-act="finalLock">Lock wagers &amp; show the clue</button></div>`;
  }
  if (p === 'finalClue' || p === 'finalReveal') {
    const F = S.final;
    let ctl = '';
    if (p === 'finalClue') ctl = !F.started ? '<button class="p" data-act="finalClock">Start the clock</button>' : F.clockDone ? '<button class="p" data-act="finalReveal">Reveal the responses</button>' : '<span class="muted">Clock running…</span>';
    else ctl = S.teams.map((t, i) => `<div class="trow"><b style="color:${t.color}">${esc(t.name)}</b><span>wager ${money(F.wagers[i] || 0)}</span><span>${F.results[i] == null ? `<button class="ok" data-act="finalJudge" data-t="${i}" data-ok="1">✓ Correct</button> <button class="no" data-act="finalJudge" data-t="${i}" data-ok="0">✗ Wrong</button>` : (F.results[i] ? 'Correct' : 'Incorrect')}</span></div>`).join('')
      + `<div class="row">${F.answerShown ? '' : '<button data-act="finalAnswer">Show correct response on TV</button>'}${F.results.every(r => r != null) ? '<button class="p" data-act="crown">Crown the champion</button>' : ''}<button data-act="undo">Undo</button></div>`;
    return `<div class="q"><div class="cat">FINAL ROUND · ${esc(F.cat)}</div><div class="timer"><div class="bar"></div></div><div class="clue">${esc(F.clue)}</div><div class="ans">${esc(F.ans)}</div>${F.note ? `<div class="note">${esc(F.note)}</div>` : ''}</div><div class="row" style="display:block">${ctl}</div>`;
  }
  if (p === 'winner') return `<h1>Game over!</h1><div class="row"><button data-act="replayFx">Celebrate again</button><button class="p" data-act="newGame">Set up the next game</button></div>`;
  const label = { intro: 'Title screen', roundEnd: 'End of round', roundIntro: 'Round Two intro', finalIntro: 'Final Round: category ' + S.final.cat }[p] || '';
  return `<p>${esc(label)}</p><div class="row"><button class="p" data-act="continue">Continue</button></div>`;
}

const HOST_CSS = `
*{box-sizing:border-box}html,body{overflow:auto!important;height:auto!important;min-height:100%;background:#0a1226!important}body{margin:0;color:#fff;font:16px/1.4 Montserrat,'Segoe UI',Arial,sans-serif;user-select:text}#stage{display:none!important}
#mc{padding:16px 20px}.top{display:flex;justify-content:space-between;gap:14px;align-items:baseline;flex-wrap:wrap;border-bottom:1px solid #253a6b;padding-bottom:8px;margin-bottom:12px}
.muted{opacity:.6}.scores{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px}.sc{border:2px solid;border-radius:10px;padding:6px 12px;min-width:150px;cursor:pointer;background:#0f1b3a}
.sc.ctl{box-shadow:0 0 0 3px #f5c242}.sc .n{font-weight:700;text-transform:uppercase;font-size:14px}.sc .s{font-size:26px;font-weight:800}.neg{color:#ff6b74}
.sc .adj{display:flex;gap:4px;margin-top:4px}.sc .adj button{flex:1;padding:2px 0;font-size:13px}
button{font:inherit;cursor:pointer;border-radius:8px;border:1px solid #3a5694;background:#16274f;color:#fff;padding:8px 14px}button:hover{background:#21386e}
button.p{background:#f5c242;color:#111;border-color:#f5c242;font-weight:700}button.ok{background:#2fbf6f;border-color:#2fbf6f;font-weight:800}button.no{background:#e04852;border-color:#e04852;font-weight:800}
button:disabled{opacity:.3;cursor:not-allowed}.row{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0;align-items:center}
.q{background:#101e42;border:1px solid #2a4580;border-radius:12px;padding:14px 16px}.cat{font-weight:700;text-transform:uppercase;color:#f5c242}
.clue{font-size:20px;margin:6px 0 10px}.ans{font-size:30px;font-weight:800;background:#f5c242;color:#111;border-radius:10px;padding:8px 14px;display:inline-block}
.note{margin-top:8px;opacity:.85;font-style:italic}.mb{display:grid;grid-template-columns:repeat(6,1fr);gap:5px}.mb div{background:#16306b;border-radius:6px;padding:8px 4px;text-align:center;font-weight:700;cursor:pointer;min-height:42px;position:relative}
.mb .h{background:#0c1d44;font-size:12px;text-transform:uppercase;cursor:default;display:flex;align-items:center;justify-content:center}.mb .u{background:#08132e;color:transparent;cursor:default}
.mb .dd::after{content:'DD';position:absolute;top:2px;right:4px;font-size:10px;color:#f5c242}
.trow{display:grid;grid-template-columns:200px 120px 1fr;gap:10px;align-items:center;margin:6px 0}input{font:inherit;font-size:20px;padding:6px 10px;border-radius:8px;border:2px solid #3a5694;background:#071232;color:#fff;width:160px}
.timer{height:8px;background:#000;border-radius:4px;overflow:hidden;margin:8px 0;position:relative;display:none}.timer.on,.timer.done{display:block}.timer .bar{position:absolute;inset:0;background:#f5c242;transform-origin:left}.timer.low .bar{background:#e04852}.timer.done .bar{transform:scaleX(0)!important}
h1{margin:0 0 6px;font-size:24px}

.hclock{display:flex;align-items:center;gap:10px;margin:0 0 12px;padding:8px 12px;border-radius:10px;background:#101e42;border:1px solid #2a4580}.hclock .rclock{font-size:28px;font-weight:800;min-width:150px}.hclock .rclock.low{color:#ffb347}.hclock .rclock.paused{opacity:.55}.hclock.up{background:#5a1418;border-color:#e04852}.hclock.up .rclock{color:#fff}
#hostToast{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);background:#f5c242;color:#111;font-weight:700;padding:10px 18px;border-radius:10px;box-shadow:0 6px 24px #0008;opacity:0;transition:opacity .25s;pointer-events:none;max-width:90vw}#hostToast.show{opacity:1}
.tu{display:inline-block;margin-left:10px;color:#ff6b74;font-weight:800;text-transform:uppercase}.wait{max-width:640px}.wait li{margin:6px 0}
`;

function bootHost() {
  document.title = 'Host Screen · ' + (prefs.title || DEF_TITLE);
  const st = document.createElement('style'); st.textContent = HOST_CSS; document.head.appendChild(st);
  const root = document.createElement('div'); root.id = 'mc'; document.body.appendChild(root);
  const banner = document.createElement('div'); banner.id = 'hostToast'; document.body.appendChild(banner);
  let L = store.get('live', {}) || {}, lastToast = L.toast && L.toast.id, bannerT = 0;
  const drafts = { dd: null, final: {} };
  const send = (a, data) => store.set('cmd', { id: Date.now() + '-' + Math.random(), act: a, data: data || {} });
  const wagersTyped = () => S.teams.map((t, i) => { const inp = $(`.wager[data-t="${i}"]`, root); return inp ? inp.value : ''; });

  function draw() {
    S = store.get('game', null);
    const f = document.activeElement, typing = f && f.tagName === 'INPUT';
    const fSel = typing ? (f.id ? '#' + f.id : `.wager[data-t="${f.dataset.t}"]`) : null, pos = typing ? [f.selectionStart, f.selectionEnd] : null;
    if (!S || !L.active) {
      root.innerHTML = `<h1>Host screen</h1><div class="wait"><p>Waiting for the game in the main window (the one on the TV).</p><ul class="muted">
        <li>Start a new game there, or click <b>Resume</b> if the page was refreshed.</li>
        <li>Each clue’s answer will show up here with scoring buttons. Keyboard shortcuts work in this window too.</li>
        <li>Keep this window on your laptop screen. Only the main window goes on the TV.</li></ul></div>`;
      return;
    }
    if (S.phase !== 'dd') drafts.dd = null;
    if (S.phase !== 'finalWager') drafts.final = {};
    root.innerHTML = `<div class="top"><div><b>${esc(S.title)}</b> · ${ROUND_LABEL[Math.min(S.round, 2)]}${S.subtitle ? ' · ' + esc(S.subtitle) : ''}</div>
      <div class="muted">Keys: 1–4 right · Shift+1–4 wrong · Space answer · Enter next · Ctrl+Z undo · P pause clock · V read again</div></div>${hostClock()}${consoleScores()}${consoleBody()}`;
    if (S.phase === 'clue' && S.cur && S.cur.timeUp && S.cur.result == null && !S.cur.revealed) { const cat = $('.q .cat', root); if (cat) cat.insertAdjacentHTML('beforeend', '<span class="tu">Time’s up</span>'); }
    const dd = $('#ddWager', root); if (dd && drafts.dd && drafts.dd.key === curKey()) dd.value = drafts.dd.val;
    $$('.wager', root).forEach(inp => { const v = drafts.final[inp.dataset.t]; if (v != null) inp.value = v; });
    if (fSel) { const n = $(fSel, root); if (n) { n.focus(); try { n.setSelectionRange(pos[0], pos[1]); } catch (e) { /* ignore */ } } }
    tick();
  }
  function tick() {
    paintClocks(root);
    const T = L.timer, left = T ? T.end - Date.now() : 0;
    $$('.timer', root).forEach(el => {
      el.classList.toggle('on', left > 0);
      if (left > 0) { el.classList.toggle('low', left <= 5000); const b = $('.bar', el); if (b) b.style.transform = `scaleX(${clamp(left / T.dur, 0, 1)})`; }
    });
  }
  function showToast() {
    if (!L.toast || L.toast.id === lastToast) return;
    lastToast = L.toast.id; banner.textContent = L.toast.msg; banner.classList.add('show');
    clearTimeout(bannerT); bannerT = setTimeout(() => banner.classList.remove('show'), 3000);
  }

  window.addEventListener('storage', e => {
    if (e.key === KEY + 'live') { L = store.get('live', {}) || {}; draw(); showToast(); }
    else if (e.key === KEY + 'game') draw();
  });
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]'); if (!el || el.disabled || !S) return;
    const a = el.dataset.act, data = Object.assign({}, el.dataset); delete data.act;
    if (a === 'ddQuick') { const inp = $('#ddWager', root); if (inp) { inp.value = data.v; drafts.dd = { key: curKey(), val: inp.value }; } return; }
    if (a === 'endRoundAsk') { if (window.confirm(`End ${ROUND_LABEL[S.round]} now? Clues left on the board will be skipped.`)) send('endRoundGo'); return; }
    if (a === 'ddGo') { const inp = $('#ddWager', root); if (inp) data.wager = inp.value; }
    if (a === 'finalLock') data.wagers = wagersTyped();
    send(a, data);
  });
  document.addEventListener('input', e => {
    const el = e.target; if (!S) return;
    if (el.id === 'ddWager') drafts.dd = { key: curKey(), val: el.value };
    else if (el.classList.contains('wager')) drafts.final[el.dataset.t] = el.value;
  });
  document.addEventListener('keydown', e => {
    const t = e.target;
    if (t.tagName === 'INPUT') {
      if (e.key === 'Enter' && S) {
        e.preventDefault();
        if (t.id === 'ddWager') send('ddGo', { wager: t.value });
        else if (t.classList.contains('wager')) send('finalLock', { wagers: wagersTyped() });
      }
      return;
    }
    const k = (e.key || '').toLowerCase();
    if (['shift', 'control', 'alt', 'meta', 'f', '?', 'tab'].includes(k) || e.altKey) return;
    if ((e.ctrlKey || e.metaKey) && k !== 'z') return;
    if (k === ' ' || k === 'enter' || k === 'z') e.preventDefault();
    send('key', { key: e.key, code: e.code, shift: e.shiftKey, ctrl: e.ctrlKey || e.metaKey });
  });
  setInterval(tick, 100);
  draw();
}

/* =====================================================================
   QUESTION EDITOR (setup screen)
   ===================================================================== */
const ed = { r: 0, i: 0 };
const isQuestion = a => /\?\s*$/.test(a || '');
function catEditCount(r, name) { const pre = r === 2 ? 'final|' + name : 'r' + (r + 1) + '|' + name + '|'; return Object.keys(edits).filter(k => r === 2 ? k === pre : k.startsWith(pre)).length; }
function showEditor() {
  const r = ed.r, list = r === 2 ? ORIG.final.map(x => x[0]) : ORIG['r' + (r + 1)].map(x => x[0]);
  if (ed.i >= list.length) ed.i = 0;
  const name = list[ed.i];
  const field = (k, fld, val, cls, ph) => fld === 'c'
    ? `<textarea class="${cls}" data-ed="c" data-k="${esc(k)}" rows="2" placeholder="${ph}">${esc(val)}</textarea>`
    : `<input type="text" class="${cls}" data-ed="${fld}" data-k="${esc(k)}" value="${esc(val)}" placeholder="${ph}">`;
  const row = (k, label, q) => {
    const edited = !!edits[k];
    return `<div class="ed-row ${edited ? 'edited' : ''} ${isQuestion(q.a) ? '' : 'noq'}" data-row="${esc(k)}"><div class="ed-lab">${label}<button class="small-link ed-reset" data-act="edReset" data-k="${esc(k)}">Undo my changes</button></div>
      <div class="ed-fields">${r === 2 ? field(k, 'cat', q.cat, 'ed-cat-in', 'Category') : ''}${field(k, 'c', q.c, 'ed-clue', 'Clue (what the TV shows)')}
        <div class="ed-line">${field(k, 'a', q.a, 'ed-ans', 'Correct response, as a question: What is escrow?')}${field(k, 'n', q.n, 'ed-note', 'Note for the host (optional)')}</div>
        <div class="ed-warn">Phrase the response as a question, ending with a question mark.</div></div></div>`;
  };
  let rows;
  if (r === 2) { const fq = BANK.final[ed.i]; rows = row(edKey(2, name), 'Final', { cat: fq[0], c: fq[1], a: fq[2], n: fq[3] || '' }); }
  else {
    const qs = bankRound(r)[ed.i][1];
    rows = qs.map((q, j) => row(edKey(r, name, j), `${money(VALUES[r][j >> 1])}<small>Option ${(j % 2) + 1} of 2</small>`, { c: q[0], a: q[1], n: q[2] || '' })).join('');
  }
  const total = Object.keys(edits).length;
  modal(`<div class="ed-head"><h2>Edit questions</h2><div class="tabs">${ROUND_LABEL.map((t, i) => `<div class="tab ${i === r ? 'on' : ''}" data-act="edTab" data-v="${i}">${t}</div>`).join('')}</div>
      <span class="grow"></span><button class="btn primary" data-act="edDone">Done</button></div>
    <div class="ed-wrap"><div class="ed-list">${list.map((n, i) => { const c = catEditCount(r, n); return `<div class="ed-catbtn ${i === ed.i ? 'on' : ''}" data-act="edCat" data-i="${i}">${esc(n)}<span class="ed-dot" ${c ? '' : 'hidden'}>${c}</span></div>`; }).join('')}</div>
      <div class="ed-main"><div class="ed-title">${esc(name)}</div>
        <p class="ed-help">${r === 2 ? 'Change the category, clue or response.' : 'Each dollar value has two clues, and each game picks one of them. Change any clue or response.'} Changes save as you type.</p>${rows}</div></div>
    <div class="ed-foot">Edits are saved in this browser on this computer${total ? ` (${total} question${total > 1 ? 's' : ''} changed)` : ''}. They show up on boards dealt from now on, the answer key and the printed list.
      ${total ? '<button class="small-link" data-act="edResetAll">Undo all my edits</button>' : ''}</div>`, false, 'editor');
}
// keep the board that is already dealt in step with edited text
function syncPrepared() {
  const P = prefs.prepared; if (!P) return;
  P.rounds.forEach((rd, r) => rd.cats.forEach(cat => cat.clues.forEach(q => {
    const m = /^r\d-(\d+)-(\d+)$/.exec(q.qid || ''); if (!m) return;
    const src = bankRound(r)[+m[1]] && bankRound(r)[+m[1]][1][+m[2]]; if (!src) return;
    q.clue = src[0]; q.ans = src[1]; q.note = src[2] || '';
  })));
  const fq = BANK.final[P.final.idx]; if (fq) Object.assign(P.final, { cat: fq[0], clue: fq[1], ans: fq[2], note: fq[3] || '' });
  savePrefs();
}
function editField(el) {
  const k = el.dataset.k, fld = el.dataset.ed, o = origQ(k); if (!o) return;
  const e = Object.assign({}, edits[k]); e[fld] = el.value;
  Object.keys(e).forEach(x => { if (e[x] === o[x]) delete e[x]; });
  if (Object.keys(e).length) edits[k] = e; else delete edits[k];
  store.set('edits', edits);
  applyEdit(k); syncPrepared();
  el.classList.toggle('bad', fld !== 'n' && !el.value.trim());
  const row = el.closest('.ed-row');
  if (row) { row.classList.toggle('edited', !!edits[k]); if (fld === 'a') row.classList.toggle('noq', !isQuestion(el.value)); }
  const name = k.split('|')[1], btn = $(`.ed-catbtn[data-i="${ed.i}"] .ed-dot`, overlay), c = catEditCount(ed.r, name);
  if (btn) { btn.textContent = c; btn.hidden = !c; }
}
function editReset(k) {
  delete edits[k]; store.set('edits', edits); applyEdit(k); syncPrepared();
  const main = $('.ed-main', overlay), top = main ? main.scrollTop : 0;
  showEditor(); const m2 = $('.ed-main', overlay); if (m2) m2.scrollTop = top;
}

/* =====================================================================
   PRINTING (answer key & full question bank)
   ===================================================================== */
const PRINT_CSS = `body{font:13px/1.35 Arial,Helvetica,sans-serif;color:#111;margin:24px}h1{font-size:22px;margin:0}h2{font-size:18px;margin:22px 0 8px;border-bottom:3px solid #111;padding-bottom:3px;page-break-after:avoid}
.sub{color:#555;margin:2px 0 12px}table{width:100%;border-collapse:collapse;margin:0 0 12px;page-break-inside:avoid}th{background:#0c2d6b;color:#fff;text-align:left;padding:5px 8px;font-size:14px;text-transform:uppercase}
td{border-bottom:1px solid #ccc;padding:5px 8px;vertical-align:top}td.v{width:62px;font-weight:700;white-space:nowrap}td.a{width:34%}.dd{display:inline-block;background:#f5c242;color:#111;font-size:10px;font-weight:700;padding:1px 5px;border-radius:4px;margin-top:2px}
.n{color:#555;font-size:11.5px;margin-top:2px}.noprint{margin-bottom:12px}.noprint button{font-size:16px;padding:6px 16px}@media print{.noprint{display:none}}`;
function openPrint(title, body) {
  let w = null; try { w = window.open('', '_blank'); } catch (e) { w = null; }
  if (!w) return toast('Pop-ups are blocked. Allow pop-ups for this page to print.', 4500);
  w.document.open();
  w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>${PRINT_CSS}</style></head><body><div class="noprint"><button onclick="window.print()">\u{1F5A8} Print</button></div>${body}</body></html>`);
  w.document.close();
  setTimeout(() => { try { w.focus(); w.print(); } catch (e) { /* ignore */ } }, 400);
}
function clueTable(name, rows, showDD) {
  return `<table><thead><tr><th colspan="3">${esc(name)}</th></tr></thead><tbody>${rows.map(q => `<tr><td class="v">${q.value ? money(q.value) : ''}${showDD && q.dd ? '<br><span class="dd">DAILY DOUBLE</span>' : ''}</td><td>${esc(q.clue)}</td><td class="a"><b>${esc(q.ans)}</b>${q.note ? `<div class="n">${esc(q.note)}</div>` : ''}</td></tr>`).join('')}</tbody></table>`;
}
function printKey() {
  let src = null;
  if (S) src = { rounds: S.boards, final: S.final, title: S.title, subtitle: S.subtitle, teams: S.teams };
  else { ensurePrepared(); if (prefs.prepared) src = { rounds: prefs.prepared.rounds, final: prefs.prepared.final, title: prefs.title || DEF_TITLE, subtitle: prefs.subtitle }; }
  if (!src) return toast('Pick 6 categories for each round and a Final Round clue first.');
  closeModal();
  let body = `<h1>${esc(src.title)}: Host Answer Key</h1><div class="sub">${esc(src.subtitle || '')} · Printed ${esc(new Date().toLocaleString())}. Keep this away from the players!</div>`;
  src.rounds.forEach((b, r) => { body += `<h2>${ROUND_LABEL[r]}</h2>` + b.cats.map(c => clueTable(c.name, c.clues, true)).join(''); });
  body += `<h2>Final Round</h2>` + clueTable('Category: ' + src.final.cat, [{ clue: src.final.clue, ans: src.final.ans, note: src.final.note }]);
  openPrint(src.title + ' Answer Key', body);
}
function printBank() {
  let body = `<h1>${esc(prefs.title || DEF_TITLE)}: Complete Question Bank</h1><div class="sub">Two clues per dollar value. Each game picks one of the two at random.</div>`;
  [0, 1].forEach(r => {
    body += `<h2>${ROUND_LABEL[r]} (${bankRound(r).length} categories)</h2>`;
    body += bankRound(r).map(([name, qs]) => clueTable(name, qs.map((q, j) => ({ value: VALUES[r][Math.floor(j / 2)], clue: q[0], ans: q[1], note: q[2] || '' })))).join('');
  });
  body += `<h2>Final Round (${BANK.final.length} clues)</h2>` + BANK.final.map(f => clueTable(f[0], [{ clue: f[1], ans: f[2], note: f[3] || '' }])).join('');
  openPrint('Complete Question Bank', body);
}

/* =====================================================================
   INPUT HANDLING
   ===================================================================== */
function toggleSound() { prefs.sound = prefs.sound === false; savePrefs(); Snd.mute(prefs.sound === false); if (prefs.sound === false) { Voice.stop(); if (reading) { reading = false; startClueTimer(); } } if (prefs.sound) Snd.select(); render(); toast(prefs.sound ? 'Sound on' : 'Sound off'); }
function toggleHide() { if (!S) return; S.hide = !S.hide; closeModal(); render(); toast(S.hide ? 'Host controls hidden. Press H to bring them back.' : 'Host controls showing'); }
function toggleFS() {
  try {
    if (document.fullscreenElement) document.exitFullscreen();
    else (document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen).call(document.documentElement);
  } catch (e) { toast('Press F11 for full screen'); }
}

function act(a, el) {
  const d = el ? el.dataset : {}, t = d.t != null ? +d.t : null;
  switch (a) {
    case 'teamCount': prefs.teamCount = +d.v; savePrefs(); render(); break;
    case 'tab': prefs.tab = +d.v; savePrefs(); render(); break;
    case 'toggleCat': toggleCat(+d.r, +d.i); break;
    case 'randomRound': randomizeRound(+d.r); savePrefs(); render(); break;
    case 'clearRound': prefs.cats[+d.r] = []; savePrefs(); render(); break;
    case 'redeal': if (ready()) { buildBoard(); toast('Dealt a new set of clues and Daily Double spots'); render(); } break;
    case 'pickFinal': prefs.finalIdx = +d.i; savePrefs(); render(); break;
    case 'randomFinal': randomFinal(); savePrefs(); render(); break;
    case 'timer': prefs.timer = +d.v; savePrefs(); render(); if ($('.modal.settings', overlay)) showSettings(); break;
    case 'roundMin': prefs.roundMin = +d.v; savePrefs(); render(); showSettings(); break;
    case 'voice': prefs.voice = d.v; savePrefs(); if (d.v === 'off') Voice.stop(); render(); showSettings(); break;
    case 'voiceStyle': prefs.voiceStyle = d.v; savePrefs(); showSettings(); Voice.say('Welcome to the game. Here is your first clue.'); break;
    case 'voiceRate': prefs.voiceRate = +d.v; savePrefs(); showSettings(); Voice.say('Speed set.'); break;
    case 'voiceTest': if (prefs.sound === false) toast('Sound is off. Press M to turn it on.'); else Voice.say('This mortgage document lists the loan terms and closing costs, and must arrive three business days before closing.'); break;
    case 'voiceToggle': prefs.voice = voiceOn() ? 'off' : 'clues'; if (prefs.voice === 'clues' && prefs.sound === false) toggleSound(); savePrefs(); if (prefs.voice === 'off') { Voice.stop(); if (reading) { reading = false; startClueTimer(); } } toast(voiceOn() ? 'Clues will be read aloud' : 'Voice off'); render(); if ($('.menu-grid', overlay)) showMenu(); break;
    case 'settings': showSettings(); break;
    case 'clockPause': clockPause(); break;
    case 'clockAdd': clockAdd(60000); break;
    case 'endRoundGo': endRoundNow(); break;
    case 'readAgain': readAgain(); break;
    case 'logo': $('#logoFile').click(); break;
    case 'logoRemove': logo = null; store.del('logo'); prefs.logoPlate = null; savePrefs(); render(); break;
    case 'colors': Object.assign(prefs, d.v === 'gold' ? GOLD_COLORS : DEF_COLORS); savePrefs(); render(); break;
    case 'printKey': printKey(); break;
    case 'printBank': printBank(); break;
    case 'editQ': { ed.r = +d.r; const sel = ed.r === 2 ? prefs.finalIdx : prefs.cats[ed.r][0]; ed.i = sel >= 0 && sel != null ? sel : 0; showEditor(); break; }
    case 'edTab': ed.r = +d.v; ed.i = ed.r === 2 ? Math.max(0, prefs.finalIdx) : (prefs.cats[ed.r][0] || 0); showEditor(); break;
    case 'edCat': ed.i = +d.i; showEditor(); break;
    case 'edReset': editReset(d.k); break;
    case 'edResetAll': askConfirm('Undo every question edit and go back to the original questions?', () => { const ks = Object.keys(edits); edits = {}; store.set('edits', edits); BANK.r1 = JSON.parse(JSON.stringify(ORIG.r1)); BANK.r2 = JSON.parse(JSON.stringify(ORIG.r2)); BANK.final = JSON.parse(JSON.stringify(ORIG.final)); syncPrepared(); render(); toast(ks.length + ' edits undone'); }, 'Undo all'); break;
    case 'edDone': closeModal(); render(); break;
    case 'console': openConsole(); break;
    case 'start': startGame(); break;
    case 'resume': resumeGame(); break;
    case 'discard': askConfirm('Delete the saved game in progress? This can’t be undone.', () => { store.del('game'); render(); }, 'Delete it'); break;
    case 'resetUsed': askConfirm('Forget which categories and clues were used in earlier games? Random picks will be able to choose them again.', () => { used = { topics: {}, q: {}, finals: {} }; store.set('used', used); render(); }, 'Clear history'); break;
    case 'pick': pick(+d.c, +d.r); break;
    case 'right': right(t); break;
    case 'wrong': wrong(t); break;
    case 'reveal': reveal(); break;
    case 'next': backToBoard(); break;
    case 'undo': undo(); if (overlay.innerHTML && $('.score-rows', overlay)) showScores(); break;
    case 'control': if (S && t != null) { S.control = t; Snd.blip(t); if (overlay.innerHTML) showMenu(); render(); } break;
    case 'continue': cont(); break;
    case 'ddTeam': if (S && S.cur) { S.cur.ddTeam = t; render(); } break;
    case 'ddQuick': if (S && S.cur) { S.cur.wagerDraft = String(d.v); const i = $('#ddWager'); if (i) i.value = d.v; persist(); } break;
    case 'ddGo': ddGo(el); break;
    case 'finalLock': finalLock(el); break;
    case 'finalClock': finalClock(); break;
    case 'finalReveal': if (S.final.clockDone) go('finalReveal'); break;
    case 'finalJudge': finalJudge(t, d.ok === '1'); break;
    case 'finalAnswer': S.final.answerShown = true; Snd.reveal(); render(); sayAnswer(S.final.ans); break;
    case 'crown': go('winner'); break;
    case 'replayFx': FX.show(14000); Snd.fanfare(); break;
    case 'newGame': newGame(); break;
    case 'timerRestart': startClueTimer(); break;
    case 'menu': showMenu(); break;
    case 'scores': showScores(); break;
    case 'adj': adjust(t, +d.d); break;
    case 'setScore': { const inp = $('#set-' + t), v = inp ? parseInt(inp.value.replace(/[^0-9-]/g, ''), 10) : NaN;
      if (isNaN(v)) return toast('Type a number first'); adjust(t, v - S.teams[t].score); break; }
    case 'endRound': askConfirm(`End ${ROUND_LABEL[S.round]} now? Any clues left on the board will be skipped.`, endRoundNow, 'End round'); break;
    case 'skipFinal': askConfirm('Jump straight to the Final Round? Any clues left will be skipped.', skipToFinal, 'Go to Final'); break;
    case 'hide': toggleHide(); break;
    case 'help': showHelp(); break;
    case 'quit': askConfirm('Leave this game and go back to setup? The game is saved, so you can resume it.', () => { stopTimer(); Snd.stopThink(); FX.stop(); S = null; render(); }, 'Quit to setup'); break;
    case 'yes': { const f = confirmFn; closeModal(); if (f) f(); break; }
    case 'close': case 'closeBack': closeModal(); break;
    case 'fs': toggleFS(); break;
    case 'sound': toggleSound(); break;
  }
}

function onClick(e) {
  const el = e.target.closest('[data-act]'); if (!el) return;
  if (el.dataset.act === 'closeBack' && e.target !== el) return;
  if (el.disabled) return;
  act(el.dataset.act, el);
}
function onInput(e) {
  const el = e.target;
  if (el.dataset && el.dataset.field) return setupField(el, el.dataset.field);
  if (el.dataset && el.dataset.ed) return editField(el);
  if (el.dataset && el.dataset.set === 'voiceName') { prefs.voiceName = el.value; savePrefs(); Voice.say('Hello! I will read the clues.'); return; }
  if (!S) return;
  if (el.id === 'ddWager' && S.cur) S.cur.wagerDraft = el.value;
  if (el.classList.contains('wager')) { (S.final.drafts = S.final.drafts || [])[+el.dataset.t] = el.value; }
  persist();
}
function onKey(e) {
  const tag = (e.target.tagName || '').toLowerCase(), typing = tag === 'input' || tag === 'textarea';
  if (e.key === 'Escape' && overlay.innerHTML) { closeModal(); return; }
  if (typing) {
    if (e.key === 'Enter' && S) {
      if (e.target.id === 'ddWager') { e.preventDefault(); act('ddGo', e.target); }
      else if (e.target.classList.contains('wager')) { e.preventDefault(); act('finalLock', e.target); }
      else if (/^set-/.test(e.target.id)) { e.preventDefault(); act('setScore', { dataset: { t: e.target.id.slice(4) } }); }
    }
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === 'f') return toggleFS();
  if (k === 'm') return toggleSound();
  if (k === '?') return showHelp();
  if (!S) return;
  if (k === 'h') return toggleHide();
  if (overlay.innerHTML) return;
  if (k === 'p') return clockPause();
  if (k === 'v') return readAgain();
  const m = /^(Digit|Numpad)([1-4])$/.exec(e.code || '');
  const qwer = 'qwer'.indexOf(k);
  const ph = S.phase;
  if (ph === 'clue') {
    if (m) { e.preventDefault(); const t = +m[2] - 1; return e.shiftKey ? wrong(t) : right(t); }
    if (qwer >= 0) return wrong(qwer);
    if (k === ' ') { e.preventDefault(); return reveal(); }
    if (k === 'enter') { e.preventDefault(); return S.cur.revealed ? backToBoard() : reveal(); }
    if (k === 'escape') return backToBoard();
    if (k === 't') return startClueTimer();
  } else if (ph === 'finalReveal') {
    if (m) { e.preventDefault(); return finalJudge(+m[2] - 1, !e.shiftKey); }
    if (qwer >= 0) return finalJudge(qwer, false);
    if (k === ' ') { e.preventDefault(); return act('finalAnswer'); }
    if (k === 'enter' && S.final.results.every(r => r != null)) return go('winner');
  } else if (ph === 'finalClue') {
    if (k === ' ') { e.preventDefault(); return finalClock(); }
    if (k === 'enter' && S.final.clockDone) return go('finalReveal');
  } else if (['intro', 'roundEnd', 'roundIntro', 'finalIntro'].includes(ph)) {
    if (k === ' ' || k === 'enter') { e.preventDefault(); return cont(); }
  } else if (ph === 'dd') {
    if (k === 'enter') { e.preventDefault(); return ddGo($('#ddWager') || null); }
  } else if (ph === 'finalWager') {
    if (k === 'enter') { e.preventDefault(); return finalLock(null); }
  }
}

if (IS_HOST) bootHost(); else {
document.addEventListener('click', onClick);
document.addEventListener('input', onInput);
document.addEventListener('keydown', onKey);
window.addEventListener('storage', onHostCommand);
window.addEventListener('pagehide', () => {
  Voice.stop();
  // a refresh shouldn't eat round time: freeze the clock and let Resume restart it
  if (S && S.clock && S.clock.startedAt) { S.clock.left = clockLeft(); S.clock.startedAt = null; S.clock.resume = true; persist(); }
  setLive({ active: false, timer: null });
});
setInterval(clockTick, 250);
$('#logoFile').addEventListener('change', e => {
  const f = e.target.files && e.target.files[0]; if (!f) return;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 800 / Math.max(img.width, img.height)), cv = document.createElement('canvas');
      cv.width = Math.round(img.width * scale); cv.height = Math.round(img.height * scale);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      logo = cv.toDataURL('image/png'); store.set('logo', logo); checkLogo(logo, render); render(); toast('Logo saved');
    };
    img.onerror = () => toast('That file could not be read as an image');
    img.src = reader.result;
  };
  reader.readAsDataURL(f); e.target.value = '';
});
// Unlock audio on the first interaction (browsers require a click before sound can play)
['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, () => Snd.unlock(), { once: true }));

/* ---------------- boot ---------------- */
if (!prefs.cats[0].length && !prefs.cats[1].length) { randomizeRound(0); randomizeRound(1); }
if (prefs.finalIdx < 0) randomFinal();
if (logo && prefs.logoPlate == null) checkLogo(logo, render);
savePrefs();
fit();
render();
}
window.EnvoyShowdown = { get state() { return S; }, get prefs() { return prefs; }, get voice() { const v = Voice.pick(); return v ? v.name : ''; } }; // handy for troubleshooting
})();
