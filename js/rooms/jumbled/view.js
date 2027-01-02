// Room 2 view: a row of jumbled blocks, a penguin walking it, and the cubby wall.

import { openStage, T, V } from '../../engine3d/stage.js';
import { makeFloe, makeDoor, makePenguin, makeCrate, makeWall, RING, BLOCK } from '../../engine3d/actors.js';
import { makeRow } from '../../engine3d/row.js';
import { mountPairs } from '../shared/pairs.js';
import { NUMS, TARGET, SLOTS, next } from './logic.js';

const N = NUMS.length;

export async function mount(host, api, mode) {
  if (mode === 'brute') return mountPairs(host, api, { nums: NUMS, target: TARGET });

  const stage = await openStage(host);
  let s = null, timer = 0, step = 0, looping = false, dest = false;

  makeFloe(stage, 7.4);
  const door = stage.add(makeDoor(stage, TARGET));
  door.position.z = -1.9;
  const row = makeRow(stage, NUMS);
  const walker = makePenguin(stage, 'i', 'left');
  walker.lane = -1.05;                     // slides behind the row: the crate is in front
  stage.add(walker.object);
  const crate = makeCrate(stage, 'partner');
  crate.object.position.set(0, 0, 2.35);
  const wall = stage.add(makeWall(stage, SLOTS));
  wall.rotation.x = -72 * Math.PI / 180;
  wall.scale.setScalar(.86);
  wall.position.set(0, .64, 5.15);
  wall.updateMatrixWorld();
  stage.frame([...row.bounds, [0, 2.95, -1.9], [-3.2, .1, 6.65], [3.2, .1, 6.65]], 44);

  const sumL = stage.label('sum3 l', () => crate.object.position.clone().add(V(-.95, .55, .3)));
  const sumR = stage.label('sum3 r', () => crate.object.position.clone().add(V(.95, .55, .3)));

  const upright = new T.Quaternion();
  const homeOf = i => (s.seen[NUMS[i]] === i
    ? wall.seat(NUMS[i])
    : { pos: row.spot(i), quat: upright, scale: 1 });
  const overWall = (x, y) => stage.inside(x, y, wall.corners(), 16);
  const here = () => Math.min(s.i, N - 1);
  const ground = () => (s.done ? 0 : BLOCK);

  // There is always one right next move, so a tap on anything that has to do with it is
  // enough: the block, its penguin, the crate, the ball or the wall. Dragging works too.
  // A second tap right after the first is ignored, so a double tap is not two moves.
  let moved = -1e9;
  const todo = () => (s && !s.solved && !s.done ? next(s).t : null);
  const go = () => { if (todo() && performance.now() - moved > 350) api.act(next(s)); };
  stage.beacon(() => ({
    open: () => wall.position.clone(),
    partner: crate.middle,
    store: () => wall.cell(NUMS[s.i]),
    match: () => wall.cell(s.partner),
  }[todo()]?.() ?? null));

  const beat = (lit, after, i = here()) => api.beat({ lit, after, notes: { for: `i = ${i}` } });
  stage.onTick(() => { if (looping && !walker.moving()) { looping = false; beat([], true); } });

  function paint() {
    const t = todo();
    row.blocks.forEach((b, i) => {
      const cur = i === s.i && !s.solved, glow = !!s.found && s.found.includes(i);
      b.setLook({ glow, ring: cur || (t === 'match' && i === s.seen[s.partner]) ? RING.amber : null, dim: i > s.i && !s.solved ? .6 : 1 });
      row.label(i, cur ? `i=${i}` : i, cur);
    });
    const cells = {};
    for (const [k, v] of Object.entries(s.seen)) cells[k] = { val: v };
    if (s.partner !== null && s.partner >= 1 && s.partner <= SLOTS) (cells[s.partner] ??= {}).probe = true;
    if (dest || t === 'store') (cells[NUMS[s.i]] ??= {}).dest = true;
    wall.paint(cells);
  }

  // The penguin's block is carried off: it drops to the ice, and climbs back if not.
  const stand = (y, opts) => { walker.floor = y; walker.hopTo(V(row.x(here()), y, 0), opts); };

  row.blocks.forEach((b, i) => stage.grab({
    object: b,
    centre: () => (s.seen[NUMS[i]] === i ? null : b.position.clone().add(V(0, .45, .3))),
    radius: 32, lift: .6,
    enabled: () => !s.solved && i === s.i,
    onBlocked: () => { if (!s.solved && i > s.i) api.say('One at a time, in order. The penguin is standing on the next block.'); },
    onTap: go,
    onStart: () => stand(0, { ms: 240, hop: 0 }),
    pick: (p, x, y) => (overWall(x, y) ? 'wall' : p.distanceTo(crate.object.position) < 1.5 ? 'crate' : null),
    onHover: t => { dest = t === 'wall'; paint(); },
    onDrop: t => {
      if (t === 'wall') return api.act({ t: 'store' });
      api.act({ t: 'partner' });
      return false;
    },
    back: () => { stage.moveTo(b, homeOf(i), { ms: 340, hop: .3 }); stand(BLOCK, { ms: 380, hop: .8 }); },
  }));

  // The partner ball: tap it, or carry it to the wall, to look it up.
  stage.grab({
    object: crate.ball, centre: () => (crate.has ? crate.ball.position.clone() : null), radius: 40, lift: .4,
    enabled: () => s.partner !== null && !s.solved,
    pick: (p, x, y) => (overWall(x, y) ? 'wall' : null),
    onTap: go,
    onDrop: () => { api.act({ t: 'match' }); return false; },
    back: () => stage.moveTo(crate.ball, { pos: crate.rest() }, { ms: 380, hop: .4 }),
  });
  stage.grab({ centre: () => (crate.has ? null : crate.middle()), radius: 46, onTap: () => api.act({ t: 'partner' }) });
  stage.grab({ centre: walker.middle, radius: 32, onTap: go });
  stage.grab({ hit: (x, y) => overWall(x, y), onTap: go });

  return {
    render(ns, fx = {}) {
      const first = s === null;
      s = ns;
      dest = false;
      if (fx.store || fx.partner) moved = performance.now();
      clearTimeout(timer);
      row.blocks.forEach((b, i) => {
        const to = homeOf(i);
        if (first) { b.position.copy(to.pos); b.quaternion.copy(to.quat); b.scale.setScalar(to.scale); }
        else if (b.position.distanceTo(to.pos) > .02 || Math.abs(b.scale.x - to.scale) > .01) stage.moveTo(b, to, { ms: 460, hop: .5 });
      });
      const to = V(row.x(here()), ground(), 0);
      walker.floor = to.y;
      if (first) walker.place(to);
      else if (walker.object.position.distanceTo(to) > .02 && !fx.store) walker.travel(to);
      // First the block goes into the wall, then the penguin steps on: the loop comes round.
      clearTimeout(step);
      looping = false;
      const lit = { partner: ['p'], store: ['st'], match: ['if', 'ret'], open: ['seen'] }[s.last?.t];
      beat(fx.store || fx.partner || s.solved ? lit : undefined, !fx.store, fx.store ? s.i - 1 : here());
      if (fx.store) step = setTimeout(() => {
        walker.travel(to);
        if (!s.done) { looping = true; beat(['for'], true); }
      }, 420);
      stage.lean = row.x(here()) / 4;
      paint();

      wall.setOpen(s.open, !first);
      door.setOpen(s.solved, !first);
      if (s.solved && !first) timer = setTimeout(() => { walker.cheering = 2.6; }, 350);
      if (s.done && !s.solved && fx.store) door.deny();

      const has = s.partner !== null;
      crate.ready = !has && !s.done && !s.solved;
      crate.set(s.partner, fx.partner);
      sumL.textContent = has ? `${TARGET} − ${NUMS[s.i]} =` : '';
      sumR.className = 'l3 sum3 r ' + (has && s.partner in s.seen ? 'eq' : 'small');
      sumR.innerHTML = has ? `<small>${s.partner >= 1 && s.partner <= SLOTS ? `cubby ${s.partner}` : 'no cubby'}</small>` : '';
    },
    destroy() { clearTimeout(timer); clearTimeout(step); stage.close(host); },
  };
}
