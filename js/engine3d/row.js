// A row of ice blocks with index numbers: the array, in 3D.

import { V } from './stage.js';
import { makeBlock, BLOCK, GAP } from './actors.js';

export function makeRow(stage, nums) {
  const n = nums.length;
  const x = i => (i - (n - 1) / 2) * GAP;
  const blocks = nums.map((v, i) => {
    const b = makeBlock(v);
    b.position.set(x(i), 0, 0);
    stage.add(b);
    return b;
  });
  const idx = nums.map((_, i) => {
    const el = stage.label('idx3', () => V(x(i), 0, BLOCK / 2 + .2));
    el.textContent = i;
    return el;
  });
  const spot = i => V(x(i), 0, 0);
  // Put block order[k] in place k. Blocks that trade places slide around each other:
  // one passes in front of the row, the other behind it.
  const arrange = (order, animate, ms = 420) => order.forEach((id, k) => {
    const b = blocks[id], to = spot(k), from = b.position.clone();
    if (!animate) { stage.tweens.delete(b); b.position.copy(to); return; }
    if (from.distanceTo(to) < .02) return;
    const side = Math.abs(to.x - from.x) < .3 ? 0 : to.x > from.x ? .98 : -.98;
    stage.tween(b, ms, t => {
      const e = t * t * (3 - 2 * t);
      b.position.lerpVectors(from, to, e);
      b.position.z += side * Math.sin(Math.PI * e);
    });
  });
  return {
    x, blocks, arrange,
    spot,                        // where block i stands
    on: (i, dx = 0) => V(x(i) + dx, BLOCK, 0),       // standing on top of block i
    behind: (i, dx = 0) => V(x(i) + dx, 0, -1.05),       // waiting on the ice, not on a block yet
    label: (i, text, lit) => { idx[i].textContent = text; idx[i].classList.toggle('lit', lit); },
    nearest: px => Math.max(0, Math.min(n - 1, Math.round(px / GAP + (n - 1) / 2))),
    // Corner points for the camera: the full width of the row, penguins included.
    bounds: [[x(0) - .72, 0, .9], [x(n - 1) + .72, 0, .9], [x(0) - .72, 2.5, 0], [x(n - 1) + .72, 2.5, 0]],
  };
}
