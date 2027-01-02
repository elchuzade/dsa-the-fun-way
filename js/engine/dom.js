// Small DOM helpers shared by the engine and the rooms.

export function h(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

// A computer: a wide window and a mouse. Phones and tablets get the one-thumb layout.
// The same test is in css/style.css.
export const desk = matchMedia('(min-width: 900px) and (min-height: 480px) and (hover: hover) and (pointer: fine)');

// The texts say "tap"; with a mouse that is a click.
export const wording = t => (desk.matches ? t.replace(/\b([Tt])ap(ped|ping|s)?\b/g, (_, c, end = '') => (c === 'T' ? 'Click' : 'click') + end.replace('pp', '').replace(/^p/, '')) : t);

// Puts text on the clipboard; false if the browser would not let us.
export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* older browser, or no permission */ }
  const area = h('textarea'), had = document.activeElement;
  area.value = text;
  area.readOnly = true;                      // no keyboard on a phone
  area.style.cssText = 'position:fixed;top:0;opacity:0;font-size:16px;-webkit-user-select:text;user-select:text';
  document.body.append(area);
  area.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { /* stays false */ }
  area.remove();
  had?.focus?.({ preventScroll: true });
  return ok;
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
