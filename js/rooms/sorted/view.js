// Room 1 view: builds the room and turns drags and taps into actions.

import { openStage, V } from '../../engine3d/stage.js';
import { makeFloe, makeDoor, makePenguin, makeCrate, RING } from '../../engine3d/actors.js';
import { makeRow } from '../../engine3d/row.js';
import { mountPairs } from '../shared/pairs.js';
import { NUMS, TARGET, next, due, hint } from './logic.js';

const N = NUMS.length;

export async function mount(host, api, mode) {
  if (mode === 'brute') return mountPairs(host, api, { nums: NUMS, target: TARGET, due, hint });

  const stage = await openStage(host);
  let s = null, timer = 0, moved = -1e9, dragging = null, hover = -1;

  makeFloe(stage, 5.6);
  const door = stage.add(makeDoor(stage, TARGET));
  door.position.z = -2.2;
  const row = makeRow(stage, NUMS);
  const bots = { left: makePenguin(stage, 'left', 'left'), right: makePenguin(stage, 'right', 'right') };
  stage.add(bots.left.object, bots.right.object);
  const crate = makeCrate(stage, 'total');
  crate.object.position.set(0, 0, 3);
  stage.frame([...row.bounds, [0, 2.95, -2.2], [0, 0, 3.8]], 34);

  const sumL = stage.label('sum3 l', () => crate.object.position.clone().add(V(-.95, .55, .3)));
  const sumR = stage.label('sum3 r', () => crate.object.position.clone().add(V(.95, .55, .3)));

  const pos = who => s[who] ?? (who === 'left' ? 0 : N - 1);
  const inward = who => pos(who) + (who === 'left' ? 1 : -1);

  function stand(animate) {
    const both = pos('left') === pos('right');
    for (const who of ['left', 'right']) {
      const b = bots[who];
      const to = row.on(pos(who), both ? (who === 'left' ? -.27 : .27) : 0);
      b.floor = to.y;
      if (!animate) b.place(to); else if (b.object.position.distanceTo(to) > .02) b.travel(to);
    }
  }

  // A second tap right after the first is ignored, so a double tap is not two steps.
  const busy = () => performance.now() - moved < 350;

  function paint() {
    row.blocks.forEach((b, i) => {
      const out = (s.left !== null && i < s.left) || (s.right !== null && i > s.right);
      const look = { glow: !!s.found && s.found.includes(i), dim: out && !s.solved ? .34 : 1 };
      if (s.left === i) look.ring = RING.left;
      if (s.right === i) look.ring = s.left === i ? RING.bad : RING.right;
      if (dragging && i === inward(dragging)) { look.ring = RING.amber; look.dashed = hover !== i; }
      if (look.glow) look.ring = null;
      b.setLook(look);
    });
  }

  // Awake, each penguin can only step one way: inward. So a tap is enough.
  const tap = who => {
    if (busy()) return;
    if (due(s)) { api.say(hint(s)); return; }
    const ok = api.act(s[who] === null ? { t: 'wake', who } : s.met ? { t: 'weigh' } : { t: 'step', who });
    if (!ok) bots[who].jump();
  };
  for (const who of ['left', 'right']) {
    const b = bots[who];
    stage.grab({
      object: b.object, centre: b.middle, radius: 44,
      enabled: () => !s.solved,
      onTap: () => tap(who),
      onStart: () => { b.held = true; if (s[who] !== null) dragging = who; paint(); },
      pick: p => row.nearest(p.x),
      onHover: c => { hover = c ?? -1; paint(); },
      onDrop: c => {
        if (s[who] === null) { api.act({ t: 'wake', who }); return false; }
        if (c === pos(who)) return false;
        if (c !== inward(who)) { api.say('Penguins hop one block at a time, towards each other.'); return false; }
        return api.act({ t: 'step', who });
      },
      onEnd: () => { b.held = false; dragging = null; hover = -1; paint(); },
      back: () => stand(true),
    });
  }
  // A tap on a penguin's block, or on the block it steps to next, counts as a tap on it.
  row.blocks.forEach((b, i) => stage.grab({
    centre: () => row.spot(i).add(V(0, .45, .4)), radius: 32,
    onTap: () => {
      if (s.solved) return;
      const near = ['left', 'right'].filter(who => i === pos(who) || (s[who] !== null && i === inward(who)));
      const who = near.includes(next(s).who) ? next(s).who : near[0];
      if (who) tap(who); else api.say('The blocks stay put here. Tap a penguin instead.');
    },
  }));
  stage.grab({ centre: crate.middle, radius: 48, onTap: () => {
    if (s.solved || busy()) return;
    if (due(s)) api.act({ t: 'tick' });
    else if (s.total !== null) api.say(hint(s));
    else api.act({ t: 'weigh' });
  } });

  return {
    render(ns, fx = {}) {
      const first = s === null;
      s = ns;
      clearTimeout(timer);
      if (Object.keys(fx).length && !fx.undo) moved = performance.now();
      for (const who of ['left', 'right']) { bots[who].asleep = s[who] === null; bots[who].held = false; }
      stand(!first);
      if (fx.wake) bots[fx.wake].jump();
      const awake = s.left !== null && s.right !== null, has = s.total !== null;
      bots.left.look = awake ? .5 : 0; bots.right.look = awake ? -.5 : 0;
      stage.lean = awake ? row.x((s.left + s.right) / 2) / 4 : 0;
      paint();

      door.setOpen(s.solved, !first);
      if (s.solved && !first) timer = setTimeout(() => { bots.left.cheering = bots.right.cheering = 2.6; }, 350);
      if (s.met && fx.step) door.deny();

      crate.ready = awake && (!has || !!due(s)) && !s.met && !s.solved;
      crate.set(s.total, fx.weigh);
      sumL.textContent = has ? `${NUMS[s.left]} + ${NUMS[s.right]} =` : '';
      const c = s.total === TARGET ? '=' : s.total > TARGET ? '>' : '<';
      sumR.className = 'l3 sum3 r ' + { '=': 'eq', '>': 'big', '<': 'small' }[c];
      sumR.innerHTML = has ? `<b>${c === '<' ? '&lt;' : c === '>' ? '&gt;' : c} ${TARGET}</b>` +
        (s.prevTotal !== null && c !== '=' ? `<small>was ${s.prevTotal}</small>` : '') : '';
    },
    destroy() { clearTimeout(timer); stage.close(host); },
  };
}
