// The projector: shows the code the room hands it, and marks what just changed.
// Tapped, it opens full screen; there every line can be tapped for an explanation.
// A strip under the code shows what every variable holds right now. A tapped variable is
// followed: its value stays in view and changes with every move.
// On a computer it has its own column next to the room, so it is always open.

import { h, desk, wording, copyText } from './dom.js';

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

// A value the way it is written in most languages: [1, 2], {12: 0}.
const show = v => (v instanceof Map ? `{${[...v].map(([k, x]) => `${k}: ${x}`).join(', ')}}`
  : Array.isArray(v) ? `[${v.join(', ')}]` : v === null || v === undefined ? '–' : String(v));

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
  const strip = root.querySelector('.p-vars');
  let words = {};             // variable -> what it is for
  let inputs = [];            // the names the function is given
  let held = {};              // variable -> its value now, written out
  let vars = new Set();
  let question = '';
  let explain = () => null;   // (line or context index) -> { text, parts }
  let byKey = new Map();      // line key -> the line on screen
  let picked = null;          // { k, v }: the tapped line and, if one was hit, the variable. Only v: followed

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
    pick(picked);
    closeBtn.focus({ preventScroll: true });
  }
  function close() {
    if (desk.matches) return;
    follow(picked?.v);
    root.classList.remove('big');
    code.scrollLeft = 0;
  }

  // Keep one variable in view while the game goes on.
  const follow = v => pick(v ? { v } : null);

  // The variables in the code so far, those the function is given last.
  function names() {
    const out = new Set();
    for (const l of byKey.values()) for (const w of l.t.split(mark)[0].match(/[A-Za-z_]\w*/g) ?? []) if (vars.has(w) && !inputs.includes(w)) out.add(w);
    return [...out, ...inputs];
  }

  function paintStrip(moved = new Set()) {
    let all = names();
    const v = picked?.v;
    // The small projector has one line: the followed variable comes first.
    if (v && !isBig()) all = [v, ...all.filter(n => n !== v)];
    strip.replaceChildren(...all.map(n => {
      const b = h('button', 'var' + (n === v ? ' on' : '') + (moved.has(n) ? ' up' : ''));
      b.dataset.n = n;
      b.dataset.track = 'variable';
      b.setAttribute('aria-pressed', String(n === v));
      b.append(h('span', '', n), h('b', '', held[n] ?? '–'));
      return b;
    }));
  }

  function paintRow(dt, name, moved) {
    const none = (held[name] ?? '–') === '–';
    dt.replaceChildren(name, h('span', 'val' + (none ? ' none' : '') + (moved ? ' up' : ''), none ? 'no value yet' : `= ${held[name]}`));
  }

  // Highlight the tapped line (with the block it opens) and say what it does.
  function pick(next) {
    picked = next;
    const base = k => (k ?? '').split('~')[0];
    const all = rows(), hits = next?.k ? all.filter(d => base(d.dataset.k) === next.k) : [];
    if (next?.k && !hits.length) return follow(next.v);       // that line is gone
    all.forEach(d => {
      d.classList.toggle('sel', hits.includes(d));
      d.classList.remove('inside');
      d.querySelectorAll('.v').forEach(v => v.classList.toggle('same', !!next?.v && v.dataset.v === next.v));
    });
    root.classList.toggle('asking', !!next?.k);
    paintStrip();
    panel.replaceChildren();
    if (!next) {
      panel.append(h('p', 'tip', wording(byKey.size ? 'Tap any line to see what it does. Tap a variable to follow its value.' : 'Move something in the room first. Then tap a line here to see what it does.')));
      return;
    }
    if (!next.k) {
      panel.append(card([{ code: next.v, name: next.v, text: words[next.v] }], next.v));
      return;
    }
    const last = hits[hits.length - 1], depth = d => d.textContent.search(/\S/);
    if (code.contains(last)) {
      for (let d = last.nextElementSibling; d && depth(d) > depth(last); d = d.nextElementSibling) d.classList.add('inside');
    }
    const why = explain(next.k === 'ask' ? 'ask' : next.k.startsWith('ctx.') ? +next.k.slice(4) : byKey.get(next.k));
    const btn = h('button', 'btn small copy', 'Copy');
    btn.dataset.track = 'copy code';
    btn.title = 'Copy the highlighted code';
    panel.append(btn, h('p', 'what', why.text));
    // The tapped variable comes first.
    const mine = p => !!next.v && p.name === next.v;
    const parts = [...why.parts.filter(mine), ...why.parts.filter(p => !mine(p) && !p.quiet)];
    if (parts.length) panel.append(card(parts, next.v));
    panel.scrollTop = 0;
    hits[0].scrollIntoView({ block: 'nearest' });
  }

  // The highlighted lines as plain code: no live comments, moved to the left edge,
  // and with the closing brace that belongs to the block.
  function picks() {
    const at = rows().filter(d => d.matches('.sel, .inside'));
    const out = at.map(d => byKey.get(d.dataset.k)?.t ?? d.textContent);
    if (out.length > 1 && out[0].endsWith('{')) {
      const end = at[at.length - 1].nextElementSibling;
      if (end && /^\s*}/.test(end.textContent)) out.push(end.textContent.match(/^\s*}/)[0]);
      out[0] = out[0].replace(/^(\s*)} /, '$1');               // "} else {" closes the branch before it
    }
    const edge = Math.min(...out.map(t => t.search(/\S|$/)));
    return out.map(t => t.slice(edge)).join('\n');
  }

  let copied = 0;
  async function copy(btn) {
    const ok = await copyText(picks());
    btn.textContent = ok ? 'Copied' : 'Not copied';
    btn.classList.toggle('done', ok);
    clearTimeout(copied);
    copied = setTimeout(() => { btn.textContent = 'Copy'; btn.classList.remove('done'); }, 1600);
  }

  // One row per part of the line; a variable also shows what it holds.
  function card(parts, v) {
    const dl = h('dl');
    for (const p of parts) {
      const row = h('div', v && p.name === v ? 'on' : ''), dt = h('dt', '', p.code);
      if (p.name && p.code === p.name) { dt.dataset.n = p.name; paintRow(dt, p.name); }
      row.append(dt, h('dd', '', p.text));
      dl.append(row);
    }
    return dl;
  }

  root.addEventListener('click', e => {
    const chosen = e.target.closest('.var')?.dataset.n;
    if (chosen) { follow(picked?.v === chosen ? null : chosen); strip.scrollLeft = 0; return; }
    if (!isBig()) { open(); return; }
    const btn = e.target.closest('.copy');
    if (btn) { copy(btn); return; }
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
    // { title, ctx: [lines], question, comment, words: { variable: meaning }, inputs: [names], explain }
    reset(meta) {
      prev = new Map();
      shown = new Map();
      mark = meta.comment;
      title.textContent = meta.title;
      words = meta.words;
      inputs = meta.inputs;
      held = {};
      vars = new Set(Object.keys(words));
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
      // Next to the room the running lines stand out after a move, so only a variable stays picked.
      if (isBig() && !desk.matches) pick(picked); else follow(picked?.v);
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

    // What every variable holds now: { name: value }
    values(now) {
      const before = held, moved = new Set();
      held = Object.fromEntries(Object.entries(now).map(([n, v]) => [n, show(v)]));
      for (const n of Object.keys(held)) if (n in before && before[n] !== held[n]) moved.add(n);
      paintStrip(moved);
      for (const dt of panel.querySelectorAll('dt[data-n]')) paintRow(dt, dt.dataset.n, moved.has(dt.dataset.n));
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
