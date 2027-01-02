// The view of brute force, for any room: i-penguin marks a block, j-penguin walks
// the rest of the row. Tap j (or drag it) to test the next pair.

import { openStage, V } from '../../engine3d/stage.js';
import { makeFloe, makeDoor, makePenguin, RING } from '../../engine3d/actors.js';
import { makeRow } from '../../engine3d/row.js';
import { nextPair, LINES } from './brute.js';

// game: { nums, target }  for two sum, or for another question about pairs:
//   sign             what the door says
//   next(s)          the pair to test next, or null
//   words(i, j, hit) -> [while testing, the verdict]
//   answer(s, k)     what block k has found so far, or null
export async function mountPairs(host, api, game) {
  const { nums, target } = game, n = nums.length;
  const nextOf = game.next ?? (st => nextPair(st, n));
  const words = game.words ?? ((i, j) => [`${nums[i]} + ${nums[j]} = …`, `${nums[i]} + ${nums[j]} = ${nums[i] + nums[j]}`]);
  const answer = game.answer ?? (() => null);
  const stage = await openStage(host);
  let s = null, busy = false, timers = [], hover = -1, testing = null, turning = false;
  const at = { i: -1, j: -1 };

  makeFloe(stage, 5.6);
  const door = stage.add(makeDoor(stage, game.sign ?? target));
  door.position.z = -2.2;
  const row = makeRow(stage, nums);
  const pi = makePenguin(stage, 'i', 'right'), pj = makePenguin(stage, 'j', 'left');
  stage.add(pi.object, pj.object);
  stage.frame([...row.bounds, [0, 2.95, -2.2], [0, 0, 2]], 27);

  let mid = V();
  const bubble = stage.label('bubble3', () => (testing ? mid : null));

  function where() {
    const next = s.solved ? null : nextOf(s);
    const all = s.brute ?? s.tests, last = all[all.length - 1];
    if (!next) return last ? { i: last[0], j: last[1] } : { i: 0, j: 0 };
    return { i: next[0], j: last && last[0] === next[0] ? last[1] : next[0] };
  }

  function put(i, j, animate) {
    const both = i === j;                         // side by side on one block
    for (const [p, key, col, dx] of [[pi, 'i', i, both ? -.27 : 0], [pj, 'j', j, both ? .27 : 0]]) {
      p.floor = row.on(col).y;
      const to = row.on(col, dx), far = p.object.position.distanceTo(to) > .02;
      if (!animate || at[key] === -1) p.place(to); else if (far) p.travel(to);
      at[key] = col;
    }
    pi.look = both ? 0 : .5; pj.look = both ? 0 : -.5;
    stage.lean = row.x((i + j) / 2) / 4;
  }

  function paint() {
    const next = s.solved ? null : nextOf(s);
    row.blocks.forEach((b, k) => {
      const mine = busy && testing.includes(k) ? null : answer(s, k);
      const glow = !!mine || (!busy && !!s.found && s.found.includes(k));
      const look = { glow, dim: 1 };
      if (testing) { if (testing.includes(k)) look.ring = RING.amber; }
      else if (next) {
        if (k === next[0]) look.ring = RING.amber;
        if (k === next[1]) { look.ring = RING.amber; look.dashed = hover !== k; }
        if (k > next[0] && k < next[1]) look.dim = .62;
        if (k < next[0] && !glow) look.dim = .34;
      }
      b.setLook(look);
      const on = k === at.i ? `i=${k}` : k === at.j ? `j=${k}` : !testing && next && k === next[1] ? 'next' : null;
      row.label(k, on ?? (mine !== null ? `→${mine}` : k), on !== null || mine !== null);
    });
  }

  // Light up the lines the penguins are acting out, and count in their comments.
  // Before its first step along a row, j has no value yet.
  function beat(lit, after = false, pending = false) {
    const j = at.j === at.i ? '–' : at.j;
    api.beat({ after, lit, pending, notes: { 'b.fori': `i = ${at.i}`, 'b.forj': `j = ${j}`, 'b.forj2': `j = ${j}` } });
  }

  function clear() {
    timers.forEach(clearTimeout);
    timers = []; busy = false; testing = null; turning = false;
  }
  const settle = animate => {
    const w = where();
    const row = animate && w.i > at.i && at.i >= 0;       // i steps on, j goes back: the outer loop
    put(w.i, w.j, animate); paint();
    turning = row;
    beat(row ? LINES.outer : s.solved ? [...LINES.test, ...LINES.hit] : [], true);
  };
  // The outer loop stays lit until both penguins are where they should be.
  stage.onTick(() => { if (turning && !pi.moving() && !pj.moving()) { turning = false; beat([], true); } });
  const cheer = () => { pi.cheering = pj.cheering = 2.6; };

  // There is only ever one next pair, so a tap on j-penguin or on the dashed
  // block is enough. A tap while j is still busy counts: it goes as soon as he is ready.
  let queued = false;
  const ready = () => !busy && !pj.sliding();
  const go = () => {
    if (s.solved) return;
    if (!ready()) { queued = true; return; }
    queued = false;
    const next = nextOf(s);
    if (next) api.act({ t: 'pair', a: next[0], b: next[1] });
  };
  stage.onTick(() => { if (queued && ready()) go(); });
  stage.beacon(() => (s && !s.solved && ready() && nextOf(s) ? pj.middle() : null));

  stage.grab({
    object: pj.object, centre: pj.middle, radius: 44,
    enabled: () => ready() && !s.solved,
    onBlocked: go,
    onTap: go,
    onStart: () => { pj.held = true; },
    pick: p => row.nearest(p.x),
    onHover: c => { hover = c ?? -1; paint(); },
    onDrop: c => {
      const w = where();
      return c !== w.j && api.act({ t: 'pair', a: w.i, b: c });
    },
    onEnd: () => { pj.held = false; },
    back: () => settle(true),
  });
  // i-penguin is the outer loop: it has to wait until j has finished the row.
  const wait = () => {
    if (s.solved) return;
    const left = n - 1 - Math.max(at.i, at.j);
    api.say(left > 0 && !turning
      ? `The i-penguin can't move yet. The j-penguin has to finish its loop first: ${game.sign ? 'up to ' : ''}${left} ${left === 1 ? 'block' : 'blocks'} to go.`
      : 'The j-penguin has finished its loop, so the i-penguin steps on by itself.');
  };
  stage.grab({ centre: pi.middle, radius: 38, onTap: wait, onBlocked: wait });
  row.blocks.forEach((_, k) => stage.grab({
    centre: () => row.spot(k).add(V(0, .45, .4)), radius: 24,
    onTap: () => { const next = nextOf(s); if (!s.solved && next && next[1] === k) go(); },
  }));

  return {
    render(ns, fx = {}) {
      const first = s === null;
      s = ns;
      clear();
      pj.held = false;
      queued = false;
      if (!fx.pair) {
        settle(!first);
        door.setOpen(s.solved, !first);
        return;
      }
      const { i, j, hit } = fx.pair, [asking, verdict] = words(i, j, hit);
      busy = true; testing = [i, j];
      put(i, j, true);
      paint();
      beat(LINES.inner, false, true);
      mid = V(Math.max(-2.2, Math.min(2.2, (row.x(i) + row.x(j)) / 2)), 2.75, 0);
      bubble.className = 'l3 bubble3';
      bubble.textContent = asking;
      timers.push(setTimeout(() => {
        bubble.textContent = verdict;
        bubble.classList.add(hit ? 'yes' : 'no');
        beat(hit ? [...LINES.test, ...LINES.hit] : LINES.test);
      }, 550));
      timers.push(setTimeout(() => {
        clear(); settle(true);
        door.setOpen(s.solved);
        if (s.solved) cheer();
      }, s.solved ? 900 : 1300));
    },
    destroy() { clear(); stage.close(host); },
  };
}
