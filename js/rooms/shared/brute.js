// Brute force: test pairs of blocks by hand. Works in any room with a row of
// blocks, so the logic lives here. Pure, no DOM.
//
// A room in brute mode keeps  s.at = { i, j }  (where the penguins stand, null = not yet)
// and the pairs tested so far,  [[i, j], ...].  One tap is one step of the program:
// i steps on, j steps on, or the pair they stand on is tested.

// The step that has to come next: 'i', 'j', or null when the pair is ready to be tested.
// found: the block under i has its answer, so its row is over early.
export function dueStep({ i, j }, tests, n, found = false) {
  if (i === null) return 'i';
  if (j === null) return 'j';
  const last = tests[tests.length - 1];
  if (!last || last[0] !== i || last[1] !== j) return null;
  return found || j === n - 1 ? 'i' : 'j';
}
export function stepPair(at, who) {
  if (who === 'i') { at.i = at.i === null ? 0 : at.i + 1; at.j = null; }
  else at.j = (at.j ?? at.i) + 1;
}
export const PAIR_LINES = { i: ['b.fori'], j: ['b.forj'] };

// Mutates s (already a copy). Returns { fx } if the test happened, { reject } if not.
// Brute force may not guess: it has no eyes, so it tests every pair in order.
export function applyPair(s, a, nums, target) {
  const { i, j } = s.at;
  if (Math.min(a.a, a.b) !== i || Math.max(a.a, a.b) !== j) {
    return { reject: `Brute force cannot see the numbers, so it cannot guess. It tests every pair in order. Next: ${nums[i]} with ${nums[j]}.` };
  }
  const sum = nums[i] + nums[j], hit = sum === target;
  s.brute.push([i, j]);
  s.ran = ['b.in.if'];
  if (hit) { s.solved = true; s.found = [i, j]; s.ran.push('b.in.ret'); }
  return { fx: { pair: { i, j, hit } } };
}

// The loops appear when the penguins first step, the test when it is first made.
// body: the nodes inside the inner loop.
export const pairLoops = ({ i, j }, tested, body) => (i === null ? [] : [{
  k: 'b.fori', op: 'for', v: 'i', from: 0,
  body: j === null && !tested ? [] : [{ k: 'b.forj', op: 'for', v: 'j', from: ['+', 'i', 1], body: tested ? body : [] }],
}]);
export const bruteCode = s => pairLoops(s.at, s.brute.length > 0, [{
  k: 'b.in', op: 'if',
  branches: [{
    k: 'b.in.if', cond: ['==', ['+', ['at', 'i'], ['at', 'j']], 'target'],
    body: [{ k: 'b.in.ret', op: 'ret', a: 'i', b: 'j' }],
  }],
}]);

export function bruteHint(s, nums, target) {
  const { i, j } = s.at, n = nums.length, due = dueStep(s.at, s.brute, n);
  if (due === 'i') {
    return i === null
      ? `Brute force tests every pair until one adds up to ${target}. Tap the i-penguin to start: i = 0.`
      : `${nums[i]} fits with none of them. Tap the i-penguin to step on: i = ${i + 1}.`;
  }
  if (due === 'j') {
    return j === null
      ? `Now j starts right after i. Tap the j-penguin: j = ${i + 1}.`
      : `${nums[i]} + ${nums[j]} is ${nums[i] + nums[j]}, not ${target}. Tap the j-penguin to step on: j = ${j + 1}.`;
  }
  return `Do ${nums[i]} and ${nums[j]} add up to ${target}? Tap the ${nums[j]} to check.`;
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
  'b.fori': 'Outer loop: the i-penguin visits each block.',
  'b.forj': 'Inner loop: the j-penguin visits every block after i.',
};
export function bruteExplain() {
  const out = {
    ...loopTexts,
    'b.in.if': 'Do these two blocks add up to the target?',
    'b.in.ret': 'Found it. Return both positions and stop.',
  };
  return out;
}
