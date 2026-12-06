// Saving files: inside a Claude artifact the page asks the viewer through the
// downloads capability; anywhere else it falls back to a normal browser download.
let dlPromise = null;
function downloadsNS() {
  if (!dlPromise) {
    dlPromise = (typeof window !== 'undefined' && window.claude && typeof window.claude.use === 'function')
      ? window.claude.use('downloads').catch(() => null)
      : Promise.resolve(null);
  }
  return dlPromise;
}
export const inClaude = () => typeof window !== 'undefined' && !!(window.claude && typeof window.claude.use === 'function');

// Returns 'saved' | 'declined' | throws Error with a readable message
export async function saveFile(filename, data) {
  const ns = await downloadsNS();
  if (ns) {
    try {
      await ns.save({ filename, data });
      return 'saved';
    } catch (e) {
      const code = e && e.code;
      if (code === 'declined') return 'declined';
      if (code === 'rate_limited') throw new Error('Another save is waiting for your answer. Try again in a moment.');
      if (code === 'host_unavailable') throw new Error('This app cannot save files. Open the page in a browser or on a computer to save it.');
      if (code === 'too_large') throw new Error('That file is too large to save here.');
      throw new Error(e?.message || 'Saving is not available here.');
    }
  }
  if (inClaude()) throw new Error('Saving files is not available in this view.');
  const blob = data instanceof Blob ? data : new Blob([data]);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return 'saved';
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {}
  try {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy'); ta.remove();
    return ok;
  } catch { return false; }
}
