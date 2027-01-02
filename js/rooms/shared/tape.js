// A room that is played by following an algorithm, one tap at a time.
//
// The room writes its finished program as a tree (engine/codegen.js) and a play(t) function
// that acts the algorithm out on a Tape: move the objects, say which lines ran, and stop for
// a tap after every single change, so the player can think about it. Everything else follows from that recording: what to tap next, the code so far,
// the live values, undo and saving. The 3D side is shared too (scene.js). Pure logic, no DOM.
//
// A tree node carries x, what the line does, for a player who taps it.

import { render, langById } from '../../engine/codegen.js';

export const GAP = 1.06, TOP = .92;
export const X = (i, n, gap = GAP) => (i - (n - 1) / 2) * gap;

// ---- short ways to write a program ---------------------------------------

export const P = {
  node: op => (k, x, rest) => ({ k, op, x, ...rest }),
  let: (k, name, e, x, more) => ({ k, op: 'decl', name, e, mut: true, x, ...more }),
  fix: (k, name, e, x, more) => ({ k, op: 'decl', name, e, x, ...more }),
  put: (k, to, e, x, more) => ({ k, op: 'put', to, e, x, ...more }),
  back: (k, e, x, more) => ({ k, op: 'back', e, x, ...more }),
  inc: (k, name, x) => ({ k, op: 'inc', name, x }),
  list: (k, name, of, x, more) => ({ k, op: 'list', name, of, x, ...more }),
  zeros: (k, name, size, x, more) => ({ k, op: 'zeros', name, size, x, ...more }),
  add: (k, list, e, x, more) => ({ k, op: 'add', list, e, x, ...more }),
  push: (k, e, x, more) => ({ k, op: 'push', e, x, ...more }),
  pop: (k, to, x, more) => ({ k, op: 'pop', to, x, ...more }),
  swap: (k, a, b, x, more) => ({ k, op: 'swap', a, b, x, ...more }),
  for: (k, v, from, to, x, body) => ({ k, op: 'for', v, from, to, x, body }),
  each: (k, v, list, x, body) => ({ k, op: 'each', v, list, x, body }),
  while: (k, cond, x, body, more) => ({ k, op: 'while', cond, x, body, ...more }),
  // if(k, [key, cond, x, body, more], ...)   cond null: else
  if: (k, ...bs) => ({ k, op: 'if', branches: bs.map(([key, cond, x, body, more]) => ({ k: key, cond, x, body, ...more })) }),
};

// ---- the recording ---------------------------------------------------------

class Tape {
  constructor(vars) {
    // items: { id: { v, at: [x, y, z], s?, w?, glow?, dim?, ring?, tag?, lit?, from? } }   ice blocks; w: a bar this wide
    // birds: { id: { at, look? } or null }   crates: { id: value }   links: { from: { to, lit? } }
    this.w = { items: {}, birds: {}, crates: {}, links: {}, bubble: null };
    this.v = Object.fromEntries(vars.map(n => [n, null]));
    this.n = 0;                     // what the counter shows
    this.counts = {};
    this.frames = []; this.lit = []; this.want = [];
  }
  run(...keys) { for (const k of keys) { this.counts[k] = (this.counts[k] ?? 0) + 1; this.lit.push(k); } return this; }
  // The player's next move: tap this (the first id lights up, the others count as well).
  // What was recorded since the last tap is what that tap did, so it should be one change.
  tap(want, hint) {
    want = [want].flat();
    this.frames.push({ ...structuredClone({ w: this.w, v: this.v, lit: this.lit, counts: this.counts }), want, hint, n: this.n });
    this.lit = [];
    this.w.bubble = null;
    this.want = want;
  }
  // The same, where the next line says it all: the hint is what that line does, and
  // the thing to tap stays the same unless another one is named.
  beat(want = this.want) { this.tap(want, null); }
  end() {
    this.tap([], '');
    this.frames.at(-1).solved = true;
  }
  row(nums, { id = 'b', z = 0, gap = GAP, tag = true } = {}) {
    nums.forEach((v, i) => { this.w.items[id + i] = { v, at: [X(i, nums.length, gap), 0, z], ...(tag && { tag: String(i) }) }; });
  }
  ask(text, ok = null, x = 0, y = 2.7, z = 0) { this.w.bubble = { text, ok, at: [Math.max(-2, Math.min(2, x)), y, z] }; }
}

// ---- the program so far ------------------------------------------------------

const FIELDS = ['e', 'to', 'from', 'a', 'b', 'i', 'key', 'val', 'cond', 'list', 'size'];
function sub(x, env) {
  if (typeof x === 'string') return Object.hasOwn(env, x) ? env[x] : x;
  if (!Array.isArray(x)) return x;
  const [op, ...rest] = x;
  const y = [op, ...rest.map((r, i) => (op === '.' || op === 'dot' ? (i ? r : sub(r, env)) : op === 'self' && !i ? r : sub(r, env)))];
  if ((op === '+' || op === '-') && typeof y[1] === 'number' && typeof y[2] === 'number') return op === '+' ? y[1] + y[2] : y[1] - y[2];
  return y;
}
function fill(n, env) {
  if (!Object.keys(env).length) return { ...n };
  const out = { ...n };
  for (const f of FIELDS) if (n[f] !== undefined && !(f === 'to' && n.op === 'pop')) out[f] = sub(n[f], env);
  if (n.as) out.as = Object.fromEntries(Object.entries(n.as).map(([l, t]) => [l, [t].flat().map(s => s.replace(/\b[a-z]+\b/g, w => (typeof env[w] === 'number' ? env[w] : w)))]));
  return out;
}

// Only the lines that have run. A counting loop shows up when it comes round: its first
// turn is still written out, with the number in place of the variable.
function grow(tree, c, solved, env = {}, loose = false) {
  const out = [];
  for (const n of tree) {
    if (n.op === 'if') {
      const branches = n.branches.filter(b => c[b.k]).map(b => {
        const body = grow(b.body, c, solved, env, loose);
        return { ...fill(b, env), body: body.length ? body : [{ k: `${b.k}.no`, op: 'say', text: 'not this time' }] };
      });
      if (branches.length) out.push({ ...n, branches });
    } else if (n.body) {
      if (!c[n.k]) continue;
      if (n.op === 'for' && c[n.k] < 2 && !solved) out.push(...grow(n.body, c, solved, { ...env, [n.v]: sub(n.from, env) }, true));
      else out.push({ ...fill(n, env), body: grow(n.body, c, solved, env) });
    } else if (n.op === 'break' ? c[n.k] && !loose : c[n.k] || (n.tail && solved)) out.push(fill(n, env));
  }
  return out;
}

function visit(tree, fn) {
  for (const n of tree) {
    fn(n);
    if (n.body) visit(n.body, fn);
    for (const b of n.branches ?? []) { fn(b, true); visit(b.body, fn); }
  }
}

// ---- the room ------------------------------------------------------------------

// def: { question, meta, tests, words, modes: [{ id, title, blurb, time, space, room, meta?, words?,
//        tree, vars, unit ('checks'), end (said when the door opens), stage (see scene.js), play(t) }] }
export function tapeRoom(def) {
  const python = langById('python'), js = langById('javascript');
  const byId = {};
  const modes = def.modes.map(m => {
    const meta = m.meta ?? def.meta, rows = L => render(m.tree, L, {  ...meta, open: false }).length;
    const lines = rows(python);
    return byId[m.id] = { ...m, lines, braces: rows(js) - lines };
  });
  const tapes = {};
  const called = (m, f) => {
    const id = f.want[0], it = f.w.items[id];
    return it ? it.v : m.stage.birds?.[id] ? `${m.stage.birds[id].name} penguin` : m.stage.crates?.[id] ? `${id} crate` : 'plate';
  };
  function record(m) {
    const t = new Tape(m.vars), does = {};
    visit(m.tree, n => { does[n.k] = n.x; });
    m.play(t); t.end();
    t.frames.forEach((f, i) => { f.hint ??= `${does[t.frames[i + 1].lit[0]]} Tap the ${called(m, f)}.`; });
    return t.frames;
  }
  const frames = id => tapes[id] ??= record(byId[id]);
  const frame = s => frames(s.mode)[s.k];
  const loops = {};
  for (const m of modes) { loops[m.id] = []; visit(m.tree, n => { if (n.body && n.op && (n.v || n.watch)) loops[m.id].push([n.k, n.watch ?? [n.v]]); }); }

  return {
    question: def.question, meta: def.meta, tests: def.tests, modes, frame, frames,
    stage: id => byId[id].stage,
    initial: mode => ({ mode, k: 0, ran: [], solved: false }),
    due: () => null,
    solved: s => s.solved,
    apply(s, a) {
      if (s.solved) return { reject: null };
      const f = frame(s);
      if (!f.want.includes(a.t)) return { reject: f.hint };
      const k = s.k + 1;
      return { state: { ...s, k, ran: frames(s.mode)[k].lit, solved: !!frames(s.mode)[k].solved }, fx: { step: true } };
    },
    next: s => ({ t: frame(s).want[0] }),
    code: s => grow(byId[s.mode].tree, frame(s).counts, s.solved),
    // The live values behind the loops.
    notes(s) {
      const { counts, v } = frame(s), show = x => (x === null ? '–' : x);
      return Object.fromEntries(loops[s.mode].filter(([k]) => counts[k]).map(([k, vars]) => [k, vars.map(n => `${n} = ${show(v[n])}`).join(', ')]));
    },
    values: s => ({ ...(byId[s.mode].meta ?? def.meta).inputs, ...frame(s).v }),
    hint: s => frame(s).hint,
    counter: s => ({ label: byId[s.mode].unit, value: frame(s).n }),
    summary: s => ({ title: 'The door is open', lines: ['', byId[s.mode].end] }),
    explain(s) {
      const out = {};
      visit(byId[s.mode].tree, (n, branch) => { if (n.x) { out[n.k] = n.x; if (branch) out[`${n.k}.else`] = n.x; } if (branch) out[`${n.k}.no`] = 'So far the answer was no. This part fills in when it is yes.'; });
      return out;
    },
    words: mode => ({ ...def.words, ...byId[mode].words }),
  };
}
