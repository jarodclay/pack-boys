#!/usr/bin/env node
/*
 * Builds the single-file game:  node build.js
 *   -> Envoy-Mortgage-Showdown.html  (everything inlined: works offline, just double-click it)
 *   -> QUESTION-BANK.md              (every clue and answer, for review)
 * Edit the files in src/ and run this again to update.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const dir = __dirname;
const src = f => fs.readFileSync(path.join(dir, 'src', f), 'utf8');
const bankFiles = ['bank-r1.js', 'bank-r2.js', 'bank-final.js'];

// ---- load and validate the question bank
const sandbox = { window: {} };
vm.createContext(sandbox);
bankFiles.forEach(f => vm.runInContext(src(f).replace(/^window\.ENVOY_BANK = .*$/m, 'window.ENVOY_BANK = window.ENVOY_BANK || {}; var ENVOY_BANK = window.ENVOY_BANK;'), sandbox, { filename: f }));
const bank = sandbox.window.ENVOY_BANK;
const problems = [];
['r1', 'r2'].forEach(r => {
  if (!Array.isArray(bank[r]) || bank[r].length < 6) problems.push(`${r}: needs at least 6 categories`);
  (bank[r] || []).forEach(([name, qs], i) => {
    if (!name) problems.push(`${r} #${i + 1}: missing category name`);
    if (!Array.isArray(qs) || qs.length !== 10) problems.push(`${r} "${name}": has ${qs && qs.length} clues (needs exactly 10)`);
    (qs || []).forEach((q, j) => { if (!q[0] || !q[1]) problems.push(`${r} "${name}" clue ${j + 1}: missing clue or response`); });
  });
});
(bank.final || []).forEach((f, i) => { if (!f[0] || !f[1] || !f[2]) problems.push(`final #${i + 1}: needs category, clue and response`); });
if (problems.length) { console.error('Question bank problems:\n  ' + problems.join('\n  ')); process.exit(1); }

// ---- fonts (embedded so the game looks right with no internet)
const font = (family, file, weights) => {
  const p = path.join(dir, 'src', 'fonts', file);
  if (!fs.existsSync(p)) return '';
  return `@font-face{font-family:'${family}';font-style:normal;font-weight:${weights};font-display:block;src:url(data:font/woff2;base64,${fs.readFileSync(p).toString('base64')}) format('woff2');}`;
};
const fonts = font('Oswald', 'Oswald-latin.woff2', '200 700') + '\n' + font('Montserrat', 'Montserrat-latin.woff2', '100 900');

// ---- assemble
const html = src('index.html')
  .replace('/*@@FONTS@@*/', () => fonts)
  .replace('/*@@STYLES@@*/', () => src('styles.css'))
  .replace('/*@@BANK@@*/', () => bankFiles.map(src).join('\n'))
  .replace('/*@@GAME@@*/', () => src('game.js'));
const out = path.join(dir, 'Envoy-Mortgage-Showdown.html');
fs.writeFileSync(out, html);

// ---- question bank for review
const VALUES = { r1: [200, 400, 600, 800, 1000], r2: [400, 800, 1200, 1600, 2000] };
const cell = s => String(s || '').replace(/\|/g, '\\|');
let md = '# Envoy Mortgage Showdown: Question Bank\n\n';
md += 'Every clue in the game, with the correct response. There are two clues per dollar value, and each game picks one of the two at random.\n';
md += 'To change a clue, edit the matching file in `src/` and run `node build.js`.\n\n';
md += `**Totals:** Round One ${bank.r1.length} categories x 10 = ${bank.r1.length * 10} clues · Double Round ${bank.r2.length} x 10 = ${bank.r2.length * 10} clues · Final Round ${bank.final.length} clues\n\n`;
[['r1', 'Round One'], ['r2', 'Double Round']].forEach(([r, label]) => {
  md += `## ${label}\n\n`;
  bank[r].forEach(([name, qs], i) => {
    md += `### ${i + 1}. ${name}\n\n| Value | Clue | Correct response |\n|---|---|---|\n`;
    qs.forEach((q, j) => { md += `| $${VALUES[r][Math.floor(j / 2)]} | ${cell(q[0])} | **${cell(q[1])}**${q[2] ? '<br>_' + cell(q[2]) + '_' : ''} |\n`; });
    md += '\n';
  });
});
md += '## Final Round\n\n| # | Category | Clue | Correct response |\n|---|---|---|---|\n';
bank.final.forEach((f, i) => { md += `| ${i + 1} | ${cell(f[0])} | ${cell(f[1])} | **${cell(f[2])}**${f[3] ? '<br>_' + cell(f[3]) + '_' : ''} |\n`; });
fs.writeFileSync(path.join(dir, 'QUESTION-BANK.md'), md);

const total = bank.r1.length * 10 + bank.r2.length * 10 + bank.final.length;
console.log(`Built ${path.basename(out)} (${(html.length / 1024).toFixed(0)} KB) with ${total} clues; wrote QUESTION-BANK.md`);
