// The projector: shows the code the room hands it, and marks what just changed.

import { h } from './dom.js';

const esc = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function highlight(t, mark) {
  const at = t.indexOf(mark);
  const codePart = at >= 0 ? t.slice(0, at) : t;
  const comment = at >= 0 ? t.slice(at) : '';
  const out = esc(codePart)
    .replace(/\b(while|if|elif|else|for|in|of|return|let|const|var|val|mut|new|as|until|int|break|and)\b/g, '<i class="kw">$1</i>')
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
  let shown = new Map();    // live comments on screen: line key -> text
  let chipTimer = 0;
  let mark = '#';           // the language's comment marker

  root.addEventListener('click', () => root.classList.toggle('big'));

  return {
    // { title, ctx: [lines], comment }
    reset(meta) {
      prev = new Map();
      shown = new Map();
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
      // Loops leave room for a live comment.
      const longest = Math.max(0, ...lines.map(l => l.t.length + (l.loop ? mark.length + (/^while/.test(l.t) ? 23 : 8) : 0)));
      const fit = (code.clientWidth - 22) / (longest * 0.605);
      code.style.setProperty('--fit', Math.max(8.9, Math.min(13, fit)) + 'px');
      if (focus) focus.scrollIntoView({ block: 'nearest' });
      if (folded) {
        chip.classList.add('show');
        clearTimeout(chipTimer);
        chipTimer = setTimeout(() => chip.classList.remove('show'), 2600);
      }
    },

    // Repaint only if the code itself changed.
    update(lines) {
      if (lines.length !== prev.size || lines.some(l => prev.get(l.k) !== l.t)) this.paint(lines);
    },

    // The lines being acted out right now, and the live values behind the loops.
    mark({ lit, notes = {} }, { silent = false } = {}) {
      let first = null;
      const now = new Map();
      for (const d of code.children) {
        const k = (d.dataset.k ?? '').split('~')[0];
        if (lit) {
          const on = lit.includes(k);
          d.classList.toggle('lit', on);
          d.classList.remove('run');
          if (lit.length && !on) d.classList.remove('hot');   // only the acted-out lines stand out
          if (on) first ??= d;
        }
        if (!notes[k]) continue;
        const el = d.querySelector('.note') || d.appendChild(h('span', 'note'));
        el.textContent = `  ${mark} ${notes[k]}`;
        now.set(k, notes[k]);
        if (!silent && shown.has(k) && shown.get(k) !== notes[k]) {
          el.classList.remove('up');
          void el.offsetWidth;            // restart the little bump
          el.classList.add('up');
        }
      }
      shown = now;
      if (first) first.scrollIntoView({ block: 'nearest' });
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
