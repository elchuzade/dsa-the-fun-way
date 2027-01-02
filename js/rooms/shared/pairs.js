// The view of brute force, for any room: the i-penguin marks a block, the j-penguin walks
// the rest of the row. Every tap is one step: i steps on, j steps on, or the pair is tested.

import { openStage, V } from '../../engine3d/stage.js';
import { makeFloe, makeDoor, makePenguin, RING } from '../../engine3d/actors.js';
import { makeRow } from '../../engine3d/row.js';

// game: { nums, target, due, hint }  for two sum, or for another question about pairs:
//   sign             what the door says
//   words(i, j, hit) -> [while testing, the verdict]
//   answer(s, k)     what block k has found so far, or null
export async function mountPairs(host, api, game) {
  const { nums, target, due, hint } = game, n = nums.length;
  const words = game.words ?? ((i, j) => [`${nums[i]} + ${nums[j]} = …`, `${nums[i]} + ${nums[j]} = ${nums[i] + nums[j]}`]);
  const answer = game.answer ?? (() => null);
  const stage = await openStage(host);
  let s = null, timers = [], hover = -1, testing = null, col = { i: null, j: null };

  // A second tap right after the first is ignored, so a double tap is not two steps.
  let moved = -1e9;
  const busy = () => performance.now() - moved < 350;

  makeFloe(stage, 5.6);
  const door = stage.add(makeDoor(stage, game.sign ?? target));
  door.position.z = -2.2;
  const row = makeRow(stage, nums);
  const pi = makePenguin(stage, 'i', 'right'), pj = makePenguin(stage, 'j', 'left');
  stage.add(pi.object, pj.object);
  stage.frame([...row.bounds, [0, 2.95, -2.2], [0, 0, 2]], 27);

  let mid = V();
  const bubble = stage.label('bubble3', () => (testing ? mid : null));

  // Before their first step the penguins wait behind the row. When i steps on, j stays
  // where it was until its own loop starts again.
  function stand(animate) {
    const all = s.brute ?? s.tests;
    col = { i: s.at.i, j: s.at.j ?? all[all.length - 1]?.[1] ?? null };
    const both = col.i !== null && col.i === col.j;
    for (const [p, k, dx] of [[pi, col.i, -.27], [pj, col.j, .27]]) {
      const to = k === null ? row.behind(0, dx) : row.on(k, both ? dx : 0);
      p.floor = to.y;
      if (!animate) p.place(to); else if (p.object.position.distanceTo(to) > .02) p.travel(to);
    }
    pi.look = both ? 0 : .5; pj.look = both ? 0 : -.5;
    stage.lean = row.x(((col.i ?? 0) + (col.j ?? col.i ?? 0)) / 2) / 4;
  }

  // The block the next step goes to.
  const goal = () => { const d = due(s); return d === 'i' ? (s.at.i ?? -1) + 1 : d === 'j' ? (s.at.j ?? s.at.i) + 1 : -1; };

  function paint() {
    const { i, j } = s.at, d = due(s), to = goal();
    row.blocks.forEach((b, k) => {
      const mine = answer(s, k);
      const look = { glow: mine ? true : !!s.found && s.found.includes(k), dim: 1 };
      if (!s.solved) {
        if (d === null && s.at.j !== null && (k === i || k === j)) look.ring = RING.amber;
        else if (k === to) { look.ring = d === 'i' ? RING.right : RING.left; look.dashed = hover !== k; }
        else if (testing && (k === i || k === j)) look.ring = RING.amber;
        if (i !== null && k < i && !look.glow) look.dim = .34;
        else if (j !== null && k > i && k < j) look.dim = .62;
      }
      b.setLook(look);
      const on = k === col.i ? `i=${k}` : k === s.at.j ? `j=${k}` : null;
      row.label(k, on ?? (mine !== null ? `→${mine}` : k), on !== null || mine !== null);
    });
  }

  function clear() { timers.forEach(clearTimeout); timers = []; testing = null; }

  // who: what was tapped. It has to be the thing the next step is about.
  const tap = (...who) => {
    if (s.solved || busy()) return;
    const d = due(s) ?? 'test';
    if (!who.includes(d)) { api.say(hint(s)); return; }
    api.act(d === 'test' ? { t: 'pair', a: s.at.i, b: s.at.j } : { t: 'tick' });
  };
  stage.grab({
    object: pj.object, centre: pj.middle, radius: 40,
    enabled: () => due(s) === 'j' && !busy(),
    onBlocked: () => tap('test', 'j'),
    onTap: () => tap('j'),
    onStart: () => { pj.held = true; },
    pick: p => row.nearest(p.x),
    onHover: c => { hover = c ?? -1; paint(); },
    onDrop: c => c === goal() && api.act({ t: 'tick' }),
    onEnd: () => { pj.held = false; hover = -1; },
    back: () => { stand(true); paint(); },
  });
  // The i-penguin is the outer loop: it has to wait until j has finished the row.
  stage.grab({ centre: pi.middle, radius: 38, onTap: () => {
    if (s.solved || busy()) return;
    const left = n - 1 - (s.at.j ?? s.at.i);
    if (s.at.j !== null && due(s) !== 'i' && left > 0) {
      api.say(`The i-penguin can't move yet. The j-penguin has to finish its loop first: ${game.sign ? 'up to ' : ''}${left} ${left === 1 ? 'block' : 'blocks'} to go.`);
    } else tap('i', 'answer');
  } });
  row.blocks.forEach((_, k) => stage.grab({
    centre: () => row.spot(k).add(V(0, .45, .4)), radius: 32,
    // The block a penguin stands on and the one it goes to count as the penguin.
    onTap: () => { if (k === goal() || (due(s) === 'j' && k === col.j) || (due(s) === 'i' && k === col.i)) tap(due(s)); else if (k === s.at.i || k === s.at.j) tap('test'); else tap(); },
  }));

  return {
    render(ns, fx = {}) {
      const first = s === null;
      s = ns;
      clear();
      hover = -1;
      pj.held = false;
      if (fx.tick || fx.pair) moved = performance.now();
      if (fx.pair) {
        // The verdict stays in the air until the next tap.
        const { i, j, hit } = fx.pair, [asking, verdict] = words(i, j, hit);
        testing = fx.pair;
        mid = V(Math.max(-2.2, Math.min(2.2, (row.x(i) + row.x(j)) / 2)), 2.75, 0);
        bubble.className = 'l3 bubble3';
        bubble.textContent = asking;
        timers.push(setTimeout(() => { bubble.textContent = verdict; bubble.classList.add(hit ? 'yes' : 'no'); }, 450));
      }
      stand(!first);
      paint();
      door.setOpen(s.solved, !first);
      if (s.solved && !first) timers.push(setTimeout(() => { pi.cheering = pj.cheering = 2.6; }, 500));
    },
    destroy() { clear(); stage.close(host); },
  };
}
