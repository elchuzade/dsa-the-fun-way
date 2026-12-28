// A row of ice blocks with index numbers and a belt: the array, in 3D.

import { V } from './stage.js';
import { makeBlock, makeBelt, BLOCK, GAP } from './actors.js';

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
  const belt = makeBelt(stage, n * GAP);
  belt.position.z = BLOCK / 2 + .5;
  stage.add(belt);
  return {
    x, blocks, belt,
    spot: i => V(x(i), 0, 0),                        // where block i stands
    on: (i, dx = 0) => V(x(i) + dx, BLOCK, 0),       // standing on top of block i
    label: (i, text, lit) => { idx[i].textContent = text; idx[i].classList.toggle('lit', lit); },
    nearest: px => Math.max(0, Math.min(n - 1, Math.round(px / GAP + (n - 1) / 2))),
    // Corner points for the camera: the full width of the row, penguins included.
    bounds: [[x(0) - .72, 0, .9], [x(n - 1) + .72, 0, .9], [x(0) - .72, 2.5, 0], [x(n - 1) + .72, 2.5, 0]],
  };
}
