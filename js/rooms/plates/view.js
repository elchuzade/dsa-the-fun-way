// Room 4 view: a penguin walks the row while blocks wait on a plate, stacked up.

import { openStage, T, V } from '../../engine3d/stage.js';
import { makeFloe, makeDoor, makePenguin, makePlate, RING, BLOCK } from '../../engine3d/actors.js';
import { makeRow } from '../../engine3d/row.js';
import { mountPairs } from '../shared/pairs.js';
import { NUMS, next, nextTest } from './logic.js';

const N = NUMS.length, SMALL = .64, PLATE = V(0, 0, 2.9);

export async function mount(host, api, mode) {
  if (mode === 'brute') {
    return mountPairs(host, api, {
      nums: NUMS, sign: 'next bigger', next: nextTest,       // 0 once a block has looked at everything and found nothing
      answer: (s, k) => s.res[k] ?? (s.solved || k < nextTest(s)[0] ? 0 : null),
      words: (i, j, hit) => [`${NUMS[j]} > ${NUMS[i]} ?`, `${NUMS[j]} > ${NUMS[i]} ${hit ? 'yes' : 'no'}`],
    });
  }

  const stage = await openStage(host);
  let s = null, timer = 0, cheer = 0, walking = false;

  // A move counts at once, even while the penguins are still on their way. Only a
  // second tap right after the first is ignored, so a double tap is not two moves.
  let moved = -1e9;
  const busy = () => performance.now() - moved < 350;

  makeFloe(stage, 5.6);
  const door = stage.add(makeDoor(stage, 'next bigger'));
  door.position.z = -2.2;
  const row = makeRow(stage, NUMS);
  const walker = makePenguin(stage, 'i', 'left');
  walker.lane = -1.05;                     // slides behind the row: the plate is in front
  stage.add(walker.object);
  const plate = stage.add(makePlate('stack'));
  plate.position.copy(PLATE);
  stage.frame([...row.bounds, [0, 2.95, -2.2], [0, 0, 4.1]], 40);

  const seat = depth => V(PLATE.x, .16 + depth * BLOCK * SMALL, PLATE.z);
  const top = () => s.stack[s.stack.length - 1];
  const here = () => Math.min(s.i, N - 1);
  const upright = new T.Quaternion();
  const homeOf = k => {
    const d = s.stack.indexOf(k);
    return d >= 0 ? { pos: seat(d), quat: upright, scale: SMALL } : { pos: row.spot(k), quat: upright, scale: 1 };
  };
  const ask = stage.label('sum3 r', () => (s && s.stack.length ? seat(s.stack.length - 1).add(V(.5, .3, .2)) : null));

  const face = b => b.position.clone().add(V(0, .45 * b.scale.x, .4 * b.scale.x));
  const live = () => s && !s.solved && !s.warn && s.i < N;
  stage.beacon(() => (live() ? face(row.blocks[next(s).t === 'pop' ? top() : s.i]) : null));

  function stand(animate) {
    const k = here(), to = V(row.x(k), s.stack.includes(k) ? 0 : BLOCK, 0);
    walker.floor = to.y;
    if (!animate) walker.place(to); else if (walker.object.position.distanceTo(to) > .02) walker.travel(to);
    stage.lean = row.x(k) / 4;
  }

  function paint() {
    row.blocks.forEach((b, k) => {
      const cur = k === s.i && !s.solved, found = s.res[k] !== null;
      b.setLook({ glow: found, dim: k > s.i && !s.solved ? .6 : 1,
        ring: s.warn && (k === s.i || k === s.stack[s.stack.length - 2]) ? RING.bad : cur ? RING.amber : k === top() && !s.solved ? RING.left : null });
      const got = found ? s.res[k] : s.solved ? 0 : null;
      // A tall stack stands in front of the middle label.
      const behind = k === (N - 1) / 2 && s.stack.length > 3 && !cur;
      row.label(k, behind ? '' : got !== null ? `→${got}` : cur ? `i=${k}` : k, !behind && (cur || got !== null));
    });
    const t = top(), show = t !== undefined && !s.solved && !s.warn && s.i < N;
    ask.style.display = show ? '' : 'none';
    if (show) ask.innerHTML = `<b>${NUMS[t]} &lt; ${NUMS[s.i]} ?</b>`;
  }

  const beat = (lit, k = here()) => api.beat({ lit, notes: { 'n.for': `i = ${k}` } });
  stage.onTick(() => { if (walking && !walker.moving()) { walking = false; beat([]); } });

  row.blocks.forEach((b, k) => stage.grab({
    object: b, lift: .5,
    centre: () => face(b), radius: 30,
    enabled: () => !s.solved && !busy() && !s.warn && (k === s.i || k === top()),
    onTap: () => api.act({ t: k === s.i ? 'push' : 'pop' }),
    onBlocked: () => {
      if (s.solved || busy()) return;
      if (s.warn) api.act({ t: 'push' });
      else if (s.stack.includes(k)) api.say('Only the block on top of the stack can come off.');
      else if (k > s.i) api.say('One at a time, in order. The penguin is standing on the next block.');
      else api.say(`${NUMS[k]} has already found its next bigger number: ${s.res[k]}.`);
    },
    onStart: () => { if (k === s.i) { walker.floor = 0; walker.hopTo(V(row.x(k), 0, 0), { ms: 240, hop: 0 }); } },
    pick: p => (p.z > 1.3 ? 'stack' : 'row'),
    onDrop: t => {
      if (k === s.i) return t === 'stack' && api.act({ t: 'push' });
      return t === 'row' && api.act({ t: 'pop' });
    },
    back: () => { stage.moveTo(b, homeOf(k), { ms: 340, hop: .3 }); stand(true); },
  }));
  // The penguin and the plate stand for "stack this block", unless the top one must go first.
  const stackIt = () => {
    if (!live() || busy()) return;
    if (next(s).t === 'push') api.act({ t: 'push' });
    else api.say(`First free the ${NUMS[top()]}: tap it on the stack.`);
  };
  stage.grab({ centre: walker.middle, radius: 32, onTap: stackIt });
  stage.grab({ centre: () => seat(0), radius: 46, onTap: stackIt });

  return {
    render(ns, fx = {}) {
      const first = s === null;
      s = ns;
      clearTimeout(timer); clearTimeout(cheer);
      walking = false;
      if (fx.push || fx.pop !== undefined) moved = performance.now();
      row.blocks.forEach((b, k) => {
        const to = homeOf(k);
        if (first) { b.position.copy(to.pos); b.quaternion.copy(to.quat); b.scale.setScalar(to.scale); }
        else if (b.position.distanceTo(to.pos) > .02 || Math.abs(b.scale.x - to.scale) > .01) stage.moveTo(b, to, { ms: 440, hop: .6 });
      });
      paint();
      door.setOpen(s.solved, !first);
      if (s.solved && !first) cheer = setTimeout(() => { walker.cheering = 2.6; }, 500);

      if (fx.pop !== undefined) beat(['n.while', 'n.pop']);
      else if (fx.push) beat(s.solved ? ['n.push', 'n.ret'] : ['n.push'], s.warn ? s.i : s.i - 1);
      else beat();

      if (!fx.push || s.warn || s.solved) { stand(!first); return; }
      // First the block lands on the stack, then the penguin steps on: the loop comes round.
      timer = setTimeout(() => { stand(true); walking = true; beat(['n.for']); }, 380);
    },
    destroy() { clearTimeout(timer); clearTimeout(cheer); stage.close(host); },
  };
}
