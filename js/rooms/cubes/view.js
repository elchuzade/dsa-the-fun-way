// Room 3 view: blocks that trade places. The j-penguin walks the row; in quicksort
// the split-penguin marks where the next smaller block goes and the crate holds the pivot.

import { openStage, V } from '../../engine3d/stage.js';
import { makeFloe, makeDoor, makePenguin, makeCrate, RING, BLOCK } from '../../engine3d/actors.js';
import { makeRow } from '../../engine3d/row.js';
import { NUMS, at, hint } from './logic.js';

const N = NUMS.length;

export async function mount(host, api, mode) {
  const quick = mode === 'quick';
  const stage = await openStage(host);
  let s = null, timer = 0, then = null, hover = -1, drag = -1;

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

  // Where the penguins stand: side by side when they share a block.
  function spots() {
    const j = Math.min(s.j, N - 1), both = quick && s.i === j;
    return [...(quick ? [[pi, s.i, both ? -.27 : 0]] : []), [pj, j, both ? .27 : 0]];
  }
  function stand(animate) {
    for (const [p, k, dx] of spots()) {
      const to = row.on(k, dx);
      p.floor = to.y;
      if (!animate) p.place(to); else if (p.object.position.distanceTo(to) > .02) p.travel(to);
    }
    stage.lean = row.x(Math.min(s.j, N - 1)) / 4;
  }

  // The two blocks the player decides about.
  const pair = () => (quick ? [s.i, s.j] : [s.j, s.j + 1]);
  const checked = () => quick && s.pivot && s.j === s.hi;
  // Before the comparing: pick a random block, swap it to the end, take its number.
  const setup = () => quick && !s.pivot;
  const setupAct = () => (s.pick === null ? { t: 'pick', at: s.lo + Math.floor(Math.random() * (s.hi - s.lo + 1)) }
    : !s.flipped ? { t: 'flip' } : { t: 'pivot' });
  const swapAct = () => (setup() ? setupAct() : checked() ? { t: 'place' } : { t: 'swap' });
  const movable = k => !s.solved && !busy() && !s.warn && (setup()
    ? s.pick !== null && (k === s.hi || (!s.flipped && k === s.pick))
    : quick ? k === (checked() ? s.hi : s.j)
    : k === s.j || k === s.j + 1);
  const goal = k => (setup() ? (k === s.pick && !s.flipped ? s.hi : s.flipped ? k : s.pick) : quick ? s.i : k === s.j ? s.j + 1 : s.j);     // where a dragged block should land

  function paint() {
    const j = s.j, on = !s.solved;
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
        } else if (k === j || k === j + 1) look.ring = RING.amber;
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

  // Light the lines being acted out, with the live values of i and j beside the loops.
  function beat(lit, after = false, pending = false) {
    const j = quick ? Math.min(s.j, s.hi) : s.j;
    api.beat({ lit, after, pending, notes: { 's.fori': `i = ${s.i}`, 's.forj': `j = ${j}`, 's.forj2': `j = ${j}`, 'q.for': s.pivot ? `j = ${j}` : '', 'q.i': s.pivot ? `split = ${s.i}` : '' } });
  }

  // Run fn once the penguins have landed.
  stage.onTick(() => {
    if (then && birds.every(p => !p.moving())) { const fn = then; then = null; fn(); }
  });

  // A block carried off leaves its penguins on the ice; they climb back if it returns.
  const on = k => spots().filter(([, c]) => c === k);
  const drop = k => on(k).forEach(([p, c, dx]) => { p.floor = 0; p.hopTo(row.on(c, dx).setY(0), { ms: 240, hop: 0 }); });

  NUMS.forEach((_, id) => {
    const b = row.blocks[id], place = () => s.order.indexOf(id);
    stage.grab({
      object: b, centre: () => b.position.clone().add(V(0, .45, .4)), radius: 27, lift: .5,
      enabled: () => movable(place()),
      onTap: () => api.act(swapAct()),
      onBlocked: () => {
        if (s.solved || busy()) return;
        if (s.warn) api.act({ t: 'swap' });
        else if (setup()) api.say(hint(s));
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
      if (!api.act(checked() ? { t: 'place' } : { t: 'leave' })) pj.jump();
    },
  });
  if (quick) {
    stage.grab({ centre: pi.middle, radius: 34, onTap: () => {
      if (!s.solved && !busy()) api.say('The split-penguin marks where the next smaller block goes. It steps on by itself after a swap.');
    } });
    stage.grab({ centre: crate.middle, radius: 48, onTap: () => {
      if (s.solved || busy()) return;
      if (setup()) api.act(setupAct());
      else api.say(`The pivot is ${at(s, s.hi)}. Smaller blocks go to the split-penguin, bigger ones stay.`);
    } });
  }

  function finish(first) {
    door.setOpen(s.solved, !first);
    if (s.solved && !first) birds.forEach(p => { p.cheering = 2.6; });
  }

  return {
    render(ns, fx = {}) {
      const first = s === null;
      s = ns;
      clearTimeout(timer);
      then = null; drag = hover = -1;
      row.arrange(s.order, !first);
      if (quick) { crate.ready = !s.pivot && !s.solved && (s.pick === null || s.flipped); crate.set(s.pivotNum, fx.pivot); }
      paint();

      if (!fx.swap && !fx.leave && !fx.place) {                                  // opened, undone, or a step towards the pivot
        if (fx.pick || fx.flip || fx.pivot) moved = performance.now();
        // The picked block slides to the end; the penguins hop while the one below them moves.
        if (fx.moved) { birds.forEach(p => p.hopTo(p.object.position.clone().setY(BLOCK), { ms: 400, hop: .6 })); then = () => stand(true); }
        else stand(!first);
        beat(fx.pick ? ['q.pick'] : fx.flip ? ['q.toend'] : fx.pivot ? ['q.pivot', 'q.i'] : undefined, true);
        finish(first);
        return;
      }

      // First the blocks trade places, then the penguins walk on and the loop comes round.
      moved = performance.now();
      const traded = fx.swap || fx.place;
      birds.forEach(p => { if (traded) p.hopTo(p.object.position.clone().setY(BLOCK), { ms: 400, hop: .6 }); });
      beat(fx.place ? ['q.place'] : quick
        ? (fx.swap ? ['q.if', 'q.swap', 'q.inc'] : ['q.if', 'q.stay'])
        : (fx.swap ? ['s.if', 's.swap'] : ['s.if', 's.stay']), false, !!fx.place);
      if (s.warn) { if (fx.leave) stand(true); return; }
      timer = setTimeout(() => {
        stand(true);
        const lit = s.solved ? [] : fx.call ? [`q.${fx.call}`] : quick ? ['q.for'] : fx.pass ? ['s.fori'] : ['s.forj', 's.forj2'];
        beat(lit, true);
        then = () => { beat([], true); finish(false); };
      }, traded ? 440 : 160);
    },
    destroy() { clearTimeout(timer); stage.close(host); },
  };
}
