// Room 1 view: builds the room and turns drags and taps into actions.

import { openStage, V } from '../../engine3d/stage.js';
import { makeFloe, makeDoor, makePenguin, makeCrate, RING } from '../../engine3d/actors.js';
import { makeRow } from '../../engine3d/row.js';
import { mountPairs } from '../shared/pairs.js';
import { NUMS, TARGET, next } from './logic.js';

const N = NUMS.length;

export async function mount(host, api, mode) {
  if (mode === 'brute') return mountPairs(host, api, { nums: NUMS, target: TARGET });

  const stage = await openStage(host);
  let s = null, timer = 0, landing = false, dragging = null, hover = -1;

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

  stage.beacon(() => {
    if (!s || s.solved || s.met || s.warn) return null;
    const a = next(s);
    return a.t === 'weigh' ? crate.middle() : bots[a.who].middle();
  });

  const beat = lit => api.beat({ lit, notes: { 'r.while': `left = ${s.left}, right = ${s.right}` } });
  stage.onTick(() => {
    if (landing && !bots.left.moving() && !bots.right.moving()) { landing = false; beat(['r.while']); }
  });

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
    centre: () => row.spot(i).add(V(0, .45, .4)), radius: 24,
    onTap: () => {
      if (s.solved) return;
      const near = ['left', 'right'].filter(who => i === pos(who) || (s[who] !== null && i === inward(who)));
      const who = near.includes(next(s).who) ? next(s).who : near[0];
      if (who) tap(who); else api.say('The blocks stay put here. Tap a penguin instead.');
    },
  }));
  stage.grab({ centre: crate.middle, radius: 48, onTap: () => api.act({ t: 'weigh' }) });

  return {
    render(ns, fx = {}) {
      const first = s === null;
      s = ns;
      clearTimeout(timer);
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

      // While a penguin steps, its own lines are lit; when it lands, the loop comes round.
      const a = s.last;
      landing = !!fx.step;
      if (fx.step) beat(['r.if.' + a.cond, 'r.do.' + a.cond]);
      else if (fx.weigh) beat(s.solved ? ['r.total', 'r.if.==', 'r.do.=='] : ['r.while', 'r.total']);
      else beat();

      crate.ready = awake && !has && !s.met && !s.solved;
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
