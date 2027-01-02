// Room 2: the jumbled corridor. Two sum with a hash map.
// Pure logic: no DOM here, so it can be replayed, undone and tested.

import { markRun } from '../../engine/codegen.js';
import { applyPair, bruteCode, bruteExplain, bruteHint, bruteSummary } from '../shared/brute.js';
import { pairRow } from '../shared/rows.js';

export const NUMS = [12, 1, 20, 9, 16, 5, 3];
export const TARGET = 14;
export const SLOTS = 20;          // cubbyholes on the wall, one per possible number
const N = NUMS.length;

// What an interviewer would ask.
export const question = 'Given an unsorted list of numbers and a target, return the positions of the two numbers that add up to the target. Exactly one pair works.';

export const meta = { fn: ['two', 'sum'], inputs: { numbers: NUMS, target: TARGET } };

// The ways to solve this room. `lines` is the length of the finished code.
export const modes = [
  { id: 'brute', title: 'Brute force', blurb: 'Test every pair of blocks in order, one pair at a time.',
    time: 'O(n²)', space: 'O(1)', lines: 4, braces: 3, room: 250 },
  { id: 'hash', title: 'Hash map', blurb: 'One walk down the row, with a wall that remembers.',
    time: 'O(n)', space: 'O(n)', lines: 6, braces: 2, room: 410 },
];

export function initial(mode) {
  return {
    mode,
    brute: [],          // pairs tested by hand (brute force only)
    open: false,        // the wall is lit: seen = {}
    i: 0,               // the block the penguin stands on
    partner: null,      // target - nums[i], once worked out for this block
    partnerEver: false,
    seen: {},           // number -> index
    first: [],          // what happened at the very first block, in order
    solved: false, found: null, done: false, last: null,
  };
}

export const solved = s => s.solved;
const touched = s => s.i + (s.partner !== null || s.solved ? 1 : 0);
export const counter = s => (s.mode === 'brute'
  ? { label: 'checks', value: s.brute.length }
  : { label: 'blocks', value: Math.min(touched(s), N) });

export function apply(prev, a) {
  if (prev.solved) return { reject: null };
  if ((a.t === 'pair') !== (prev.mode === 'brute')) return { reject: null };
  const s = structuredClone(prev);
  let fx = {};

  switch (a.t) {
    case 'pair': {
      const r = applyPair(s, a, NUMS, TARGET);
      if (!r.fx) return r;
      fx = r.fx;
      break;
    }
    case 'open': {
      if (s.open) return { reject: null };
      s.open = true;
      if (s.i === 0) s.first.push('open');
      break;
    }
    case 'partner': {
      if (s.i >= N) return { reject: 'There are no blocks left.' };
      if (s.partner !== null) return { reject: null };
      s.partner = TARGET - NUMS[s.i];
      s.partnerEver = true;
      if (s.i === 0) s.first.push('partner');
      fx.partner = true;
      break;
    }
    case 'store': {
      if (s.i >= N) return { reject: 'There are no blocks left.' };
      if (!s.open) { s.open = true; if (s.i === 0) s.first.push('open'); }
      s.seen[NUMS[s.i]] = s.i;
      if (s.i === 0) s.first.push('store');
      s.i++;
      s.partner = null;
      if (s.i >= N) s.done = true;
      fx.store = true;
      break;
    }
    case 'match': {
      const p = s.partner;
      if (p === null) return { reject: null };
      if (!s.open) return { reject: 'The wall is still dark. Tap it to open it.' };
      if (!(p in s.seen)) {
        return {
          reject: p >= 1 && p <= SLOTS
            ? `Cubby ${p} is empty. No ${p} has come by yet.`
            : `There is no cubby for ${p}, so nothing can pair with this block.`,
        };
      }
      s.solved = true;
      s.found = [s.seen[p], s.i];
      break;
    }
    default:
      return { reject: null };
  }
  s.last = a;
  return { state: s, fx };
}

// Language-neutral: js/engine/codegen.js writes it out in the chosen language.
// beat.after: the penguin is stepping on to the next block, so the loop comes round.
export function code(s, beat = {}) {
  if (s.mode === 'brute') return bruteCode(s, N, beat.after);
  const seen = { k: 'seen', op: 'decl', name: 'seen', type: 'map' };
  const tree = [];
  const n = touched(s) + (beat.after && s.i > 0 && s.partner === null ? 1 : 0);

  if (n <= 1) {
    // Only the first block so far: a straight line of code about nums[0].
    for (const e of s.first) {
      if (e === 'open') tree.push(seen);
      if (e === 'partner') tree.push({ k: 'p', op: 'decl', name: 'partner', e: ['-', 'target', ['at', 0]] });
      if (e === 'store') tree.push({ k: 'st', op: 'mapset', key: ['at', 0], val: 0 });
    }
  } else {
    // The second block repeats the first: fold into a loop over the row.
    const body = [];
    if (s.partnerEver) body.push({ k: 'p', op: 'decl', name: 'partner', e: ['-', 'target', 'num'] });
    if (s.solved) {
      body.push({
        k: 'found', op: 'if',
        branches: [{ k: 'if', cond: ['has', 'partner'], body: [{ k: 'ret', op: 'ret', a: ['get', 'partner'], b: 'i' }] }],
      });
    }
    if (s.i > 0) body.push({ k: 'st', op: 'mapset', key: 'num', val: 'i' });
    tree.push(seen, { k: 'for', op: 'enum', body });
  }

  const run = { open: ['seen'], partner: ['p'], store: ['st'], match: ['if', 'ret'] }[s.last?.t] || [];
  return markRun(tree, new Set(run));
}

export function hint(s) {
  if (s.solved) return '';
  if (s.mode === 'brute') return bruteHint(s, TARGET);
  if (s.done) return 'No blocks are left and the door is still shut. Undo: one block had its partner waiting on the wall.';
  const num = NUMS[s.i];
  if (s.partner === null) {
    return s.i === 0
      ? `The blocks are jumbled, so the wall keeps track. Tap the crate: what does the lit block need to reach ${TARGET}?`
      : 'Tap the crate for the next block.';
  }
  const p = s.partner;
  if (s.i === 0) return `${num} needs ${p}. No ${p} on the wall yet, so drag the block into the wall to remember it.`;
  return `${num} needs ${p}. Is it on the wall?`;
}

export function summary(s) {
  if (s.mode === 'brute') return bruteSummary(s, NUMS);
  return {
    title: 'The door is open',
    lines: [
      `One walk down the row: ${s.i + 1} blocks.`,
      'Each block asks the wall one question and gets the answer straight away, so nothing is ever compared twice.',
    ],
  };
}

export function explain(s) {
  if (s.mode === 'brute') return bruteExplain();
  return {
    seen: 'Start with an empty hash map: the wall. It finds any number in one look.',
    for: 'Loop: the penguin visits each block once.',
    p: 'Which number does this block need?',
    if: 'Is that number already on the wall?',
    ret: 'Found it. Return both positions and stop.',
    st: 'Save this number and its position on the wall.',
  };
}
export const words = mode => (mode === 'brute' ? {} : { i: 'Position of the penguin. Positions start at 0.' });

// What every variable holds right now. at: the loop counters the penguins are acting
// out at this moment, such as { i: 1, j: 4 }. null = no value yet.
export function values(s, at = {}) {
  const out = { numbers: NUMS, target: TARGET };
  if (s.mode === 'brute') return { ...out, i: at.i ?? null, j: at.j ?? null };
  const i = at.i ?? Math.min(s.i, N - 1);
  return {
    ...out, i, current: NUMS[i],
    // The block just stored still has its partner until the penguin steps on.
    partner: i < s.i ? TARGET - NUMS[i] : s.partner,
    seen: new Map(Object.entries(s.seen).sort((a, b) => a[1] - b[1])),      // in the order they were stored
    found: s.solved || null,
  };
}

// The right next move in the smart approach. Played to the end it gives the full code
// that a player can then try to write from memory.
export const next = s => (!s.open ? { t: 'open' }
  : s.partner === null ? { t: 'partner' }
  : { t: s.partner in s.seen ? 'match' : 'store' });

// Rows for testing a typed solution: [what it tests, ...arguments]. They are the follow-up
// questions of an interviewer, so that a solution which only works on this room's row is caught.
// random: makes more rows. big: a long row, to see how the work grows.
export const tests = {
  cases: [
    ["this room's row", NUMS, TARGET],
    ['only two blocks', [2, 1], 3],
    ['the same number twice', [3, 3], 6],
    ['the first number is half the target', [3, 2, 4], 6],
    ['the pair is at the two ends', [9, 1, 2, 30], 39],
    ['the pair is at the end', [5, 75, 25], 100],
    ['negative numbers', [8, -1, 4, 3], 2],
    ['a negative target', [-3, 7, -8, 1], -11],
    ['one number of the pair is 0', [0, 9, 4], 4],
    ['both numbers are 0', [0, 4, 3, 0], 0],
    ['no pair, but one number is half the target', [7, 1], 14],
    ['no pair, and the target is too big', [4, 9, 1], 100],
    ['only one block', [6], 12],
    ['an empty row', [], 5],
  ],
  random: rand => pairRow(rand, false),
  big: [Array.from({ length: 100 }, (_, k) => ((k * 77) % 100) * 3 + (k > 97 ? 1 : 0)), ((98 * 77) % 100) * 3 + ((99 * 77) % 100) * 3 + 2],
};
