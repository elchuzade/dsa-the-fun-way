// The projector: shows the code the room hands it, and marks what just changed.
// Tapped, it opens full screen; there every line can be tapped for an explanation.
// On a computer it has its own column next to the room, so it is always open.

import { h, desk, wording } from './dom.js';

const esc = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const KEYWORDS = new Set('while if elif else for in of return let const var val mut new as until int break and'.split(' '));
const BUILTINS = new Set(['len', 'enumerate', 'range']);

// vars: the names that can be tapped for an explanation.
function highlight(t, mark, vars) {
  const at = t.indexOf(mark);
  const codePart = at >= 0 ? t.slice(0, at) : t;
  const comment = at >= 0 ? t.slice(at) : '';
  const out = codePart.replace(/[A-Za-z_]\w*|\d+|[&<>]/g, w => {
    if (/[&<>]/.test(w)) return esc(w);
    if (KEYWORDS.has(w)) return `<i class="kw">${w}</i>`;
    if (BUILTINS.has(w)) return `<i class="fn">${w}</i>`;
    if (/^\d/.test(w)) return `<i class="num">${w}</i>`;
    return vars.has(w) ? `<i class="v" data-v="${w}">${w}</i>` : w;
  });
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

  const panel = root.querySelector('.p-why');
  const closeBtn = root.querySelector('.p-close');
  let vars = new Set();
  let question = '';
  let explain = () => null;   // (line or context index) -> { text, parts }
  let byKey = new Map();      // line key -> the line on screen
  let picked = null;          // { k, v }: the tapped line and, if one was hit, the variable

  // Scroll so all the marked lines show; if they cannot all fit, the first one wins.
  const reveal = (first, last) => { for (const d of [last, first]) d?.scrollIntoView({ block: 'nearest' }); };

  const isBig = () => root.classList.contains('big');
  const dock = () => {
    root.classList.toggle('dock', desk.matches);
    root.classList.toggle('big', desk.matches);
    pick(null);
  };
  const rows = () => [...ctx.children, ...code.children];

  function open() {
    root.classList.add('big');
    pick(null);
    closeBtn.focus({ preventScroll: true });
  }
  function close() {
    if (desk.matches) return;
    pick(null);
    root.classList.remove('big');
    code.scrollLeft = 0;
  }

  // Highlight the tapped line (with the block it opens) and say what it does.
  function pick(next) {
    picked = next;
    const base = k => (k ?? '').split('~')[0];
    const all = rows(), hits = next ? all.filter(d => base(d.dataset.k) === next.k) : [];
    if (next && !hits.length) return pick(null);       // that line is gone
    all.forEach(d => {
      d.classList.toggle('sel', hits.includes(d));
      d.classList.remove('inside');
      d.querySelectorAll('.v').forEach(v => v.classList.toggle('same', !!next?.v && v.dataset.v === next.v));
    });
    root.classList.toggle('asking', !!next);
    panel.replaceChildren();
    if (!next) {
      panel.append(h('p', 'tip', wording(byKey.size ? 'Tap any line to see what it does.' : 'Move something in the room first. Then tap a line here to see what it does.')));
      return;
    }
    const last = hits[hits.length - 1], depth = d => d.textContent.search(/\S/);
    if (code.contains(last)) {
      for (let d = last.nextElementSibling; d && depth(d) > depth(last); d = d.nextElementSibling) d.classList.add('inside');
    }
    const why = explain(next.k === 'ask' ? 'ask' : next.k.startsWith('ctx.') ? +next.k.slice(4) : byKey.get(next.k));
    panel.append(h('p', 'what', why.text));
    // The tapped variable comes first.
    const mine = p => !!next.v && p.name === next.v;
    const parts = [...why.parts.filter(mine), ...why.parts.filter(p => !mine(p) && !p.quiet)];
    if (parts.length) {
      const dl = h('dl');
      for (const p of parts) {
        const row = h('div', mine(p) ? 'on' : '');
        row.append(h('dt', '', p.code), h('dd', '', p.text));
        dl.append(row);
      }
      panel.append(dl);
    }
    panel.scrollTop = 0;
    hits[0].scrollIntoView({ block: 'nearest' });
  }

  root.addEventListener('click', e => {
    if (!isBig()) { open(); return; }
    if (e.target.closest('.p-close')) { close(); return; }
    const row = e.target.closest('.ln[data-k]');
    if (!row) return;
    const k = row.dataset.k.split('~')[0], v = e.target.closest('.v')?.dataset.v;
    pick(desk.matches && picked?.k === k && picked.v === v ? null : { k, v });       // again: back to the game
  });
  const refit = () => { if (root.classList.contains('dock') !== desk.matches) dock(); };
  window.addEventListener('resize', refit);
  desk.addEventListener('change', refit);
  root.addEventListener('keydown', e => {
    if (e.key === 'Escape' && isBig()) close();
    else if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.ln, #projector')) { e.preventDefault(); e.target.click(); }
  });

  return {
    // { title, ctx: [lines], question, comment, vars: [names], explain }
    reset(meta) {
      prev = new Map();
      shown = new Map();
      mark = meta.comment;
      title.textContent = meta.title;
      vars = new Set(meta.vars);
      question = meta.question;
      explain = meta.explain;
      byKey = new Map();
      picked = null;
      ctx.replaceChildren(...meta.ctx.map((t, i) => {
        const d = h('div', 'ln');
        d.dataset.k = `ctx.${i}`;
        d.tabIndex = 0;
        d.innerHTML = i ? `<i class="com">${esc(t)}</i>` : highlight(t, mark, vars);
        return d;
      }));
      code.innerHTML = '';
      chip.classList.remove('show');
      root.classList.remove('asking');
      dock();
    },

    // silent: draw without marking anything as new (used when a room is reopened).
    paint(lines, { silent = false } = {}) {
      code.innerHTML = '';
      let focus = null, end = null, folded = false;
      const q = h('div', 'ln question', `${mark} ${question}`);
      q.dataset.k = 'ask';
      q.tabIndex = 0;
      q.style.setProperty('--ind', mark.length + 1);
      code.append(q);
      if (!lines.length) {
        code.append(h('div', 'ln empty', `\n${mark} move something in the room.\n${mark} the code writes itself here.`));
      }
      for (const l of lines) {
        const d = h('div', 'ln');
        d.dataset.k = l.k;
        d.tabIndex = 0;
        d.style.setProperty('--ind', l.t.search(/\S|$/) + 4);
        d.innerHTML = highlight(l.t, mark, vars) || ' ';
        if (l.dim) d.classList.add('dim');
        const changed = l.t !== '' && prev.get(l.k) !== l.t;
        if (!silent && changed) {
          d.classList.add('hot');
          focus = focus || d;
          end = d;
          if (l.loop && !prev.has(l.k)) folded = true;
        } else if (l.run) {
          d.classList.add('run');
          focus = focus || d;
          end = d;
        }
        code.append(d);
      }
      prev = new Map(lines.map(l => [l.k, l.t]));
      byKey = new Map(lines.map(l => [l.k, l]));
      if (isBig()) pick(desk.matches ? null : picked);      // next to the room, a move goes first
      // Wordier languages have longer lines: shrink the type a little so they fit.
      // Loops leave room for a live comment.
      const longest = Math.max(0, ...lines.map(l => l.t.length + (l.loop ? mark.length + (l.node?.op === 'while' && !l.t.startsWith(' ') ? 23 : 8) : 0)));
      const fit = (code.clientWidth - 22) / (longest * 0.605);
      code.style.setProperty('--fit', Math.max(8.9, Math.min(13, fit)) + 'px');
      reveal(focus, end);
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
      let first = null, last = null;
      const now = new Map();
      for (const d of code.children) {
        const k = (d.dataset.k ?? '').split('~')[0];
        if (lit) {
          const on = lit.includes(k);
          d.classList.toggle('lit', on);
          d.classList.remove('run');
          if (lit.length && !on) d.classList.remove('hot');   // only the acted-out lines stand out
          if (on) { first ??= d; last = d; }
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
      reveal(first, last);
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
