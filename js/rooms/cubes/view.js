// Room 3 view: blocks that trade places. The j-penguin walks the row; in quicksort
// the split-penguin marks where the next smaller block goes and the crate holds the pivot.

import { openStage, V } from '../../engine3d/stage.js';
import { makeFloe, makeDoor, makePenguin, makeCrate, RING, BLOCK } from '../../engine3d/actors.js';
import { makeRow } from '../../engine3d/row.js';
import { NUMS, at, due, hint } from './logic.js';

const N = NUMS.length;

export async function mount(host, api, mode) {
  const quick = mode === 'quick';
  const stage = await openStage(host);
  let s = null, timer = 0, hover = -1, drag = -1;

  // A move counts at once, even while the penguins are still on their way. Only a
  // second tap right after the first is ignored, so a double tap is not two moves.
  let moved = -1e9;
  const busy = () => performance.now() - moved < 350;

  makeFloe(stage, 5.6);
  const door = stage.add(makeDoor(stage, 'small → big'));
  door.position.z = -2.2;
  const row = makeRow(stage, NUMS);
  const pi = quick ? makePenguin(stage, 'split', 'right') : null, pj = makePenguin(stage, 'j', 'left');
  const birds = quick ? [pi, pj] : [pj];
  stage.add(...birds.map(p => p.object));
  const crate = quick ? makeCrate(stage, 'pivot') : null;
  if (quick) crate.object.position.set(0, 0, 3);
  stage.frame([...row.bounds, [0, 2.95, -2.2], quick ? [0, 0, 3.8] : [0, 0, 2]], quick ? 34 : 27);

  // Where the penguins stand: side by side when they share a block, and on the ice behind
  // the row while they have no value yet. In bubble sort j ends each walk on the last block.
  function spots() {
    const wait = quick ? s.lo : s.i ? N - s.i : 0;
    const spot = (p, k, dx) => [p, k, k === null ? row.behind(wait, dx) : row.on(k, s.i === s.j ? dx : 0)];
    return quick ? [spot(pi, s.i, -.27), spot(pj, s.j, .27)] : [[pj, s.j, s.j === null ? row.behind(wait) : row.on(s.j)]];
  }
  function stand(animate) {
    for (const [p, , to] of spots()) {
      p.floor = to.y;
      if (!animate) p.place(to); else if (p.object.position.distanceTo(to) > .02) p.travel(to);
    }
    stage.lean = row.x(s.j ?? s.i ?? (quick ? s.lo : 0)) / 4;
  }

  // The two blocks the player decides about.
  const pair = () => (quick ? [s.i, s.j] : [s.j, s.j + 1]);
  const checked = () => quick && s.pivot && s.j === s.hi;
  // Before the comparing: pick a random block, swap it to the end, take its number.
  const setup = () => quick && !s.pivot;
  const setupAct = () => (s.pick === null ? { t: 'pick', at: s.lo + Math.floor(Math.random() * (s.hi - s.lo + 1)) }
    : !s.flipped ? { t: 'flip' } : { t: 'pivot' });
  const swapAct = () => (setup() ? setupAct() : checked() ? { t: 'place' } : { t: 'swap' });
  // A step that has to come next: who takes it, the block it goes to and the one it is on.
  const step = () => {
    switch (due(s)) {
      case 'split': return { who: pi, to: s.lo };
      case 'inc': return { who: pi, to: s.i + 1, on: s.i };
      case 'j': return { who: pj, to: quick ? s.lo : 0 };
      case 'step': return { who: pj, to: s.j + 1, on: s.j };
      case 'i': return { who: pj, on: s.j ?? undefined };
      case 'call': return { who: crate };
      default: return null;
    }
  };
  const tick = thing => { const d = step(); if ([d.who, d.to, d.on].includes(thing)) api.act({ t: 'tick' }); else api.say(hint(s)); };
  const movable = k => !s.solved && !busy() && !s.warn && !step() && (setup()
    ? s.pick !== null && (k === s.hi || (!s.flipped && k === s.pick))
    : quick ? k === (checked() ? s.hi : s.j)
    : k === s.j || k === s.j + 1);
  const goal = k => (setup() ? (k === s.pick && !s.flipped ? s.hi : s.flipped ? k : s.pick) : quick ? s.i : k === s.j ? s.j + 1 : s.j);     // where a dragged block should land

  function paint() {
    const j = s.j, on = !s.solved, to = step();
    s.order.forEach((id, k) => {
      const look = { glow: s.final.includes(k), dim: 1 };
      if (on && quick && (k < s.lo || k > s.hi) && !look.glow) look.dim = .4;
      if (on && !look.glow) {
        if (quick) {
          if (!s.pivot) {
            // The picked block, and the place at the end it goes to.
            if (s.pick !== null && k === (s.flipped ? s.hi : s.pick)) look.ring = RING.amber;
            else if (s.pick !== null && !s.flipped && k === s.hi) { look.ring = RING.amber; look.dashed = true; }
          } else if (k === s.hi) look.ring = RING.amber;
          else if (s.pivot && k === j) look.ring = RING.left;
          else if (s.pivot && k === s.i) look.ring = RING.right;
        } else if (j !== null && !due(s) && (k === j || k === j + 1)) look.ring = RING.amber;
        if (to?.to === k) { look.ring = to.who === pi ? RING.right : RING.left; look.dashed = true; }
      }
      if (s.warn && (quick ? k === (s.warn.t === 'swap' ? s.i : j) : k === j || k === j + 1)) { look.ring = RING.bad; look.glow = false; }
      if (drag >= 0 && k === goal(drag) && k !== drag) { look.ring = RING.amber; look.dashed = hover !== k; }
      row.blocks[id].setLook(look);
      const tag = !on ? null : quick
        ? (!s.pivot && s.pick !== null ? (k === s.pick && !s.flipped ? `pick=${k}` : k === s.hi ? 'end' : null)
          : k === s.i && k === j ? 'split=j' : k === s.i ? `split=${k}` : k === j ? `j=${k}` : k === s.hi && s.pivot ? 'end' : null)
        : (k === j ? `j=${k}` : null);
      row.label(k, tag ?? k, tag !== null);
    });
  }

  // A block carried off leaves its penguins on the ice; they climb back if it returns.
  const drop = k => spots().filter(([, c]) => c === k).forEach(([p, , to]) => { p.floor = 0; p.hopTo(to.setY(0), { ms: 240, hop: 0 }); });

  NUMS.forEach((_, id) => {
    const b = row.blocks[id], place = () => s.order.indexOf(id);
    stage.grab({
      object: b, centre: () => b.position.clone().add(V(0, .45, .4)), radius: 32, lift: .5,
      enabled: () => movable(place()),
      onTap: () => api.act(swapAct()),
      onBlocked: () => {
        if (s.solved || busy()) return;
        if (s.warn) api.act({ t: 'swap' });
        else if (step()) tick(place());
        else if (setup()) api.say(hint(s));
        // The block after j: walking on, if that is the right thing to do here.
        else if (quick && !checked() && place() === s.j + 1 && at(s, s.j) >= at(s, s.hi)) api.act({ t: 'leave' });
        else if (quick) api.say(checked() ? `Every block is compared. Now ${at(s, s.hi)} goes to the split-penguin.` : `The j-penguin is standing on ${at(s, s.j)}. Decide about that block.`);
        else api.say(`Only neighbours are compared. The j-penguin is at ${at(s, s.j)} and ${at(s, s.j + 1)}.`);
      },
      onStart: () => { drag = place(); drop(drag); paint(); },
      pick: p => row.nearest(p.x),
      onHover: c => { hover = c ?? -1; paint(); },
      onDrop: c => {
        const k = place(), want = goal(k);
        drag = -1;
        if (c === want && c !== k) return api.act(swapAct());
        return false;
      },
      onEnd: () => { drag = -1; hover = -1; paint(); },
      back: () => { stage.moveTo(b, { pos: row.spot(place()) }, { ms: 300, hop: .3 }); stand(true); },
    });
  });

  stage.grab({
    centre: pj.middle, radius: 40,
    onTap: () => {
      if (s.solved || busy()) return;
      if (step()) return tick(pj);
      if (setup()) return api.say(hint(s));
      if (!api.act(checked() ? { t: 'place' } : { t: 'leave' })) pj.jump();
    },
  });
  if (quick) {
    stage.grab({ centre: pi.middle, radius: 34, onTap: () => {
      if (s.solved || busy()) return;
      if (step()) tick(pi);
      else api.say(setup() ? hint(s) : 'The split-penguin marks where the next smaller block goes. It only steps on after a swap.');
    } });
    stage.grab({ centre: crate.middle, radius: 48, onTap: () => {
      if (s.solved || busy()) return;
      if (step()) tick(crate);
      else if (setup()) { if (s.pick === null || s.flipped) api.act(setupAct()); else api.say(hint(s)); }
      else api.say(`The pivot is ${at(s, s.hi)}. Smaller blocks go to the split-penguin, bigger ones stay.`);
    } });
  }

  return {
    render(ns, fx = {}) {
      const first = s === null;
      s = ns;
      clearTimeout(timer);
      drag = hover = -1;
      if (!first && !fx.undo) moved = performance.now();
      row.arrange(s.order, !first);
      if (quick) {
        crate.ready = !s.solved && (due(s) === 'call' || (!s.pivot && (s.pick === null || s.flipped)));
        crate.set(s.pivotNum, fx.pivot);
      }
      paint();
      // Blocks trade places: the penguins on top hop while the ice moves under them.
      if (fx.swap || fx.place || fx.moved) {
        birds.forEach(p => { if (p.object.position.y > .3) p.hopTo(p.object.position.clone().setY(BLOCK), { ms: 400, hop: .6 }); });
      } else stand(!first);
      door.setOpen(s.solved, !first);
      if (s.solved && !first) timer = setTimeout(() => { birds.forEach(p => { p.cheering = 2.6; }); }, 500);
    },
    destroy() { clearTimeout(timer); stage.close(host); },
  };
}
