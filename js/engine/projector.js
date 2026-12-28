// The projector: shows the code the room hands it, and marks what just changed.

import { h } from './dom.js';

const esc = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function highlight(t, mark) {
  const at = t.indexOf(mark);
  const codePart = at >= 0 ? t.slice(0, at) : t;
  const comment = at >= 0 ? t.slice(at) : '';
  const out = esc(codePart)
    .replace(/\b(while|if|elif|else|for|in|of|return|let|const|var|val|mut|new|as|until|int)\b/g, '<i class="kw">$1</i>')
    .replace(/\b(len|enumerate|range)\b/g, '<i class="fn">$1</i>')
    .replace(/\b(\d+)\b/g, '<i class="num">$1</i>');
  return out + (comment ? `<i class="com">${esc(comment)}</i>` : '');
}

export function createProjector(root) {
  const title = root.querySelector('.p-title');
  const ctx = root.querySelector('.p-ctx');
  const code = root.querySelector('.p-code');
  const chip = root.querySelector('.p-fold');
  let prev = new Map();
  let chipTimer = 0;
  let mark = '#';           // the language's comment marker

  root.addEventListener('click', () => root.classList.toggle('big'));

  return {
    // { title, ctx: [lines], comment }
    reset(meta) {
      prev = new Map();
      mark = meta.comment;
      title.textContent = meta.title;
      ctx.textContent = meta.ctx.join('\n');
      code.innerHTML = '';
      chip.classList.remove('show');
      root.classList.remove('big');
    },

    // silent: draw without marking anything as new (used when a room is reopened).
    paint(lines, { silent = false } = {}) {
      code.innerHTML = '';
      let focus = null, folded = false;
      if (!lines.length) {
        code.append(h('div', 'ln empty', `${mark} move something in the room.\n${mark} the code writes itself here.`));
      }
      for (const l of lines) {
        const d = h('div', 'ln');
        d.dataset.k = l.k;
        d.innerHTML = highlight(l.t, mark) || ' ';
        if (l.dim) d.classList.add('dim');
        if (l.badge) d.append(h('span', 'badge', l.badge));
        const changed = l.t !== '' && prev.get(l.k) !== l.t;
        if (!silent && changed) {
          d.classList.add('hot');
          focus = focus || d;
          if (l.loop && !prev.has(l.k)) folded = true;
        } else if (l.run) {
          d.classList.add('run');
          focus = focus || d;
        }
        code.append(d);
      }
      prev = new Map(lines.map(l => [l.k, l.t]));
      // Wordier languages have longer lines: shrink the type a little so they fit.
      const longest = Math.max(0, ...lines.map(l => l.t.length));
      const fit = (code.clientWidth - 22) / (longest * 0.605);
      code.style.setProperty('--fit', Math.max(10.5, Math.min(13, fit)) + 'px');
      if (focus) focus.scrollIntoView({ block: 'nearest' });
      if (folded) {
        chip.classList.add('show');
        clearTimeout(chipTimer);
        chipTimer = setTimeout(() => chip.classList.remove('show'), 2600);
      }
    },

    // Point at a line the player's move contradicts.
    flash(key) {
      const el = code.querySelector(`[data-k="${key}"]`);
      if (!el) return;
      el.classList.remove('deny');
      void el.offsetWidth;
      el.classList.add('deny');
      el.scrollIntoView({ block: 'nearest' });
    },
  };
}
