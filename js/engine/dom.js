// Small DOM helpers shared by the engine and the rooms.

export function h(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
