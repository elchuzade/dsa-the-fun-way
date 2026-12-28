// Brute force: test pairs of blocks by hand. Works in any room with a row of
// blocks, so the logic lives here. Pure, no DOM.
//
// A room in brute mode keeps  s.brute = [[i, j], ...]  plus s.solved / s.found.

import { markRun } from '../../engine/codegen.js';

export const allPairs = n => {
  const out = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) out.push([i, j]);
  return out;
};

// The pair brute force must test next, or null when every pair is done.
export const nextPair = (s, n) => allPairs(n)[s.brute.length] || null;

// Mutates s (already a copy). Returns { fx } if the test happened, { reject } if not.
// Brute force may not guess: it has no eyes, so it tests every pair in order.
export function applyPair(s, a, nums, target) {
  const i = Math.min(a.a, a.b), j = Math.max(a.a, a.b);
  if (i === j) return { reject: null };
  const next = nextPair(s, nums.length);
  if (!next) return { reject: 'Every pair has been tested.' };
  if (i !== next[0] || j !== next[1]) {
    return {
      reject: `Brute force cannot see the numbers, so it cannot guess. It tests every pair in order. Next: ${nums[next[0]]} with ${nums[next[1]]}.`,
    };
  }
  const sum = nums[i] + nums[j];
  s.brute.push([i, j]);
  if (sum === target) { s.solved = true; s.found = [i, j]; }
  return { fx: { pair: { i, j, sum, hit: sum === target } } };
}

// One test: if nums[a] + nums[b] == target, return [a, b].
const check = (k, a, b) => ({
  k, op: 'if',
  branches: [{
    k: k + '.if',
    cond: ['==', ['+', ['at', a], ['at', b]], 'target'],
    body: [{ k: k + '.ret', op: 'ret', a, b }],
  }],
});

// The first tests are single checks; the repeats fold into a loop, then a loop of loops.
// after: the test is over and the penguins are moving on. When a row has just
// ended, that is the moment the outer loop steps.
export function bruteCode(s, n, after = false) {
  const k = s.brute.length;
  if (!k) return [];
  const [li, lj] = s.brute[k - 1];
  const rowDone = after && !s.solved && lj === n - 1;
  let tree, last;
  if (li > 0 || rowDone) {
    tree = [{
      k: 'b.fori', op: 'for', v: 'i', from: 0,
      body: [{ k: 'b.forj2', op: 'for', v: 'j', from: ['+', 'i', 1], body: [check(last = 'b.in2', 'i', 'j')] }],
    }];
  } else if (k === 1) {
    tree = [check(last = 'b.0', 0, 1)];
  } else {
    tree = [{ k: 'b.forj', op: 'for', v: 'j', from: 1, body: [check(last = 'b.in', 0, 'j')] }];
  }
  // Mark the check that just ran.
  return markRun(tree, new Set(s.solved ? [last + '.if', last + '.ret'] : [last + '.if']));
}

// Line keys for the view, in every form the code above can take.
export const LINES = {
  outer: ['b.fori'], inner: ['b.forj', 'b.forj2'],
  test: ['b.0.if', 'b.in.if', 'b.in2.if'], hit: ['b.0.ret', 'b.in.ret', 'b.in2.ret', 'b.in.brk', 'b.in2.brk'],
};

export function bruteHint(s, target) {
  const k = s.brute.length;
  if (!k) return `Brute force tests every pair until one adds up to ${target}. Tap the j-penguin to test the dashed block.`;
  return `${k} ${k === 1 ? 'pair' : 'pairs'} tested, none adds up to ${target}. Tap the j-penguin to test the dashed block.`;
}

export function bruteSummary(s, nums) {
  const n = nums.length;
  return {
    title: 'The door is open',
    lines: [
      `Brute force: ${s.brute.length} checks.`,
      `It works, but it only gets there by trying pairs one after another. ${n} blocks make ${n * (n - 1) / 2} pairs, and every extra block adds a whole new row of them.`,
    ],
  };
}

// What each line does, for a player who taps it.
export const loopTexts = {
  'b.fori': 'The outer loop. It moves the i-penguin along the row, one block at a time. For each stop of i, everything inside runs again from the start.',
  'b.forj': 'A loop. It moves the j-penguin along the blocks after the first one and repeats the check inside for each of them.',
  'b.forj2': 'The inner loop. It walks the j-penguin over every block after i. It starts at i + 1 because the earlier pairs were already tested.',
};
export function bruteExplain() {
  const test = 'Adds the numbers on the two blocks and asks: is that exactly the target? The indented line below only runs if the answer is yes.';
  const ret = 'The pair is found. This hands back the positions of the two blocks and ends the function, so no more pairs are tested.';
  const out = { ...loopTexts };
  for (const k of ['b.0', 'b.in', 'b.in2']) { out[k + '.if'] = test; out[k + '.ret'] = ret; }
  return out;
}
