// Brand settings (editable in the app's Settings panel). Not affiliated with any toy company.
const KEY = 'brickstudio.brand.v1';
const DEFAULT = { name: 'PACK BOYS', product: 'Brick Studio', color: '#F6CC2E', ink: '#13161A' };
let brand = { ...DEFAULT };
try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && s.name) brand = { ...DEFAULT, ...s }; } catch {}
export function getBrand() { return brand; }
export function setBrand(b) {
  brand = { ...DEFAULT, ...b };
  try { localStorage.setItem(KEY, JSON.stringify(brand)); } catch {}
}
export const DISCLAIMER = 'Fan-designed instructions. Compatible with standard interlocking bricks. Not affiliated with, sponsored or endorsed by the LEGO Group or any film, TV or landmark rights holder.';

// Logo as SVG markup (used in the app UI)
export function logoSVG(h = 40, b = brand) {
  const name = String(b.name || '').replace(/[&<>"']/g, '');
  return `<svg class="logo" height="${h}" viewBox="0 0 ${60 + name.length * 23} 56" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${name}">
  <rect x="2" y="10" width="48" height="42" rx="9" fill="${b.color}" stroke="${b.ink}" stroke-width="3"/>
  <g fill="${b.color}" stroke="${b.ink}" stroke-width="3"><rect x="9" y="3" width="13" height="10" rx="3"/><rect x="30" y="3" width="13" height="10" rx="3"/></g>
  <rect x="2" y="10" width="48" height="8" fill="${b.ink}" opacity=".12"/>
  <text x="62" y="41" font-family="Nunito, 'Arial Rounded MT Bold', Arial, sans-serif" font-weight="900" font-size="34" letter-spacing="1" fill="currentColor">${name}</text>
</svg>`;
}
