// Room 2: the jumbled corridor. Two sum with a hash map.
// Pure logic: no DOM here, so it can be replayed, undone and tested.

import { applyPair, bruteCode, bruteExplain, bruteHint, bruteSummary, dueStep, stepPair, PAIR_LINES } from '../shared/brute.js';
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
    at: { i: null, j: null }, brute: [],      // brute force: the penguins and the pairs tested
    open: false,        // the wall is lit: seen = {}
    i: null,            // the block the penguin stands on
    partner: null,      // target - nums[i], once worked out for this block
    partnerEver: false,
    seen: {},           // number -> index
    stored: false,      // this block is on the wall, the penguin has to step on
    solved: false, found: null, done: false, ran: [],
  };
}

export const solved = s => s.solved;
const touched = s => (s.i ?? 0) + (s.partner !== null || s.solved ? 1 : 0);
export const counter = s => (s.mode === 'brute'
  ? { label: 'checks', value: s.brute.length }
  : { label: 'blocks', value: Math.min(touched(s), N) });

// The step that has to come next, whatever the player thinks; null when it is their call.
export const due = s => (s.solved ? null
  : s.mode === 'brute' ? dueStep(s.at, s.brute, N)
  : s.open && !s.done && (s.i === null || s.stored) ? 'i' : null);

export function apply(prev, a) {
  if (prev.solved) return { reject: null };
  const step = due(prev);
  if (step ? a.t !== 'tick' : a.t !== 'tick' && (a.t === 'pair') !== (prev.mode === 'brute')) return { reject: step ? hint(prev) : null };
  const s = structuredClone(prev);
  let fx = {};

  switch (a.t) {
    case 'tick': {
      if (!step) return { reject: null };
      fx.tick = step;
      if (s.mode === 'brute') { stepPair(s.at, step); s.ran = PAIR_LINES[step]; break; }
      s.i = s.i === null ? 0 : s.i + 1;
      s.partner = null;
      s.stored = false;
      s.done = s.i === N;
      s.ran = ['for'];
      break;
    }
    case 'pair': {
      const r = applyPair(s, a, NUMS, TARGET);
      if (!r.fx) return r;
      fx = r.fx;
      break;
    }
    case 'open': {
      if (s.open) return { reject: null };
      s.open = true;
      s.ran = ['seen'];
      break;
    }
    case 'partner': {
      if (s.i >= N) return { reject: 'There are no blocks left.' };
      if (!s.open) return { reject: 'The wall is still dark. Tap it to open it.' };
      if (s.partner !== null) return { reject: null };
      s.partner = TARGET - NUMS[s.i];
      s.partnerEver = true;
      s.ran = ['p'];
      fx.partner = true;
      break;
    }
    case 'store': {
      if (s.i >= N) return { reject: 'There are no blocks left.' };
      if (s.partner === null) return { reject: hint(s) };
      s.seen[NUMS[s.i]] = s.i;
      s.stored = true;
      s.ran = ['st'];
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
      s.ran = ['if', 'ret'];
      break;
    }
    default:
      return { reject: null };
  }
  return { state: s, fx };
}

// Language-neutral: js/engine/codegen.js writes it out in the chosen language.
export function code(s) {
  if (s.mode === 'brute') return bruteCode(s);
  if (!s.open) return [];
  const tree = [{ k: 'seen', op: 'decl', name: 'seen', type: 'map' }];
  if (s.i === null) return tree;
  const body = [];
  if (s.partnerEver) body.push({ k: 'p', op: 'decl', name: 'partner', e: ['-', 'target', 'num'] });
  if (s.solved) {
    body.push({
      k: 'found', op: 'if',
      branches: [{ k: 'if', cond: ['has', 'partner'], body: [{ k: 'ret', op: 'ret', a: ['get', 'partner'], b: 'i' }] }],
    });
  }
  if (Object.keys(s.seen).length) body.push({ k: 'st', op: 'mapset', key: 'num', val: 'i' });
  tree.push({ k: 'for', op: 'enum', body });
  return tree;
}

// Live values, written behind the loops.
export const notes = s => (s.mode === 'brute' ? { 'b.fori': `i = ${s.at.i}`, 'b.forj': `j = ${s.at.j ?? '–'}` }
  : { for: `i = ${Math.min(s.i ?? 0, N - 1)}` });

export function hint(s) {
  if (s.solved) return '';
  if (s.mode === 'brute') return bruteHint(s, NUMS, TARGET);
  if (s.done) return 'No blocks are left and the door is still shut. Undo: one block had its partner waiting on the wall.';
  if (!s.open) return 'The blocks are jumbled, so a wall will remember them. Tap the wall to open it.';
  if (s.i === null) return 'The wall is open and empty. Tap the penguin to start on the first block: i = 0.';
  const num = NUMS[s.i];
  if (s.stored) return `${num} is on the wall. Tap the penguin to step on: i = ${s.i + 1}.`;
  const p = s.partner;
  if (p === null) return `Tap the crate: what does ${num} need to reach ${TARGET}?`;
  return p in s.seen
    ? `${num} needs ${p}, and ${p} is on the wall. Tap the ${p}.`
    : `${num} needs ${p}. It is not on the wall yet. Tap cubby ${num} to remember ${num}.`;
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

// What every variable holds right now. null = no value yet.
export function values(s) {
  const out = { numbers: NUMS, target: TARGET };
  if (s.mode === 'brute') return { ...out, ...s.at };
  const i = s.i === null ? null : Math.min(s.i, N - 1);
  return {
    ...out, i, current: i === null ? null : NUMS[i], partner: s.partner,
    seen: s.open ? new Map(Object.entries(s.seen).sort((a, b) => a[1] - b[1])) : null,      // in the order they were stored
    found: s.solved || null,
  };
}

// The right next move in the smart approach. Played to the end it gives the full code
// that a player can then try to write from memory.
export const next = s => (due(s) ? { t: 'tick' }
  : s.mode === 'brute' ? { t: 'pair', a: s.at.i, b: s.at.j }
  : !s.open ? { t: 'open' }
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
