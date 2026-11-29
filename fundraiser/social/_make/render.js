// Renders the Instagram/Facebook graphics in fundraiser/social/ from template.html.
// Run from this folder with Playwright installed:  node render.js
// Keep ROSTER in step with the Players tab (player ID, name shown on the site).
const path = require('path');
const { chromium } = require('playwright');

const ROSTER = [
  ['austin-f', 'Austin F.'], ['hudson-f', 'Hudson F.'], ['grayson-s', 'Grayson S.'],
  ['joe-s', 'Joe S.'], ['tobin-w', 'Tobin W.'], ['chase-d', 'Chase D.'],
  ['whitaker-m', 'Whitaker M.'], ['luke-v', 'David Luke V.'], ['tanner-j', 'Tanner J.'],
  ['joseph-a', 'Joseph A.'], ['anthony-a', 'Anthony A.'], ['luke-h', 'Luke H.'],
];
const SIZES = { square: [1080, 1080], story: [1080, 1920], facebook: [1200, 630] };

const jobs = [
  { kind: 'square', file: 'team-square.jpg' },
  { kind: 'story', file: 'team-story.jpg' },
  { kind: 'facebook', file: 'team-facebook.jpg' },
];
for (const [id, name] of ROSTER) {
  jobs.push({ kind: 'square', id, name, file: `${id}-square.jpg` });
  jobs.push({ kind: 'story', id, name, file: `${id}-story.jpg` });
}

(async () => {
  const browser = await chromium.launch();
  const template = 'file://' + path.join(__dirname, 'template.html');
  for (const job of jobs) {
    const [width, height] = SIZES[job.kind];
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const qs = new URLSearchParams({ kind: job.kind, player: job.id || '', name: job.name || '' });
    await page.goto(`${template}?${qs}`);
    await page.waitForSelector('body[data-ready="1"]', { timeout: 20000 });
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(__dirname, '..', job.file), type: 'jpeg', quality: 90 });
    await ctx.close();
    console.log('wrote', job.file);
  }
  await browser.close();
})();
