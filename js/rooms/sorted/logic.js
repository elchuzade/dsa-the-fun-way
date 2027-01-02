// Room 1: the sorted corridor. Two sum on a sorted array.
// Pure logic: no DOM here, so it can be replayed, undone and tested.

import { applyPair, bruteCode, bruteExplain, bruteHint, bruteSummary, dueStep, stepPair, PAIR_LINES } from '../shared/brute.js';
import { pairRow } from '../shared/rows.js';

export const NUMS = [1, 3, 5, 9, 12, 16, 20];
export const TARGET = 14;
const N = NUMS.length;

// What an interviewer would ask.
export const question = 'Given a sorted list of numbers and a target, return the positions of the two numbers that add up to the target. Exactly one pair works.';

export const meta = { fn: ['two', 'sum'], inputs: { numbers: NUMS, target: TARGET } };

// The ways to solve this room. `lines` and `braces` give the length of the finished
// code (sizes the projector); `room` is the height in px the room needs.
export const modes = [
  { id: 'brute', title: 'Brute force', blurb: 'Test every pair of blocks in order, one pair at a time.',
    time: 'O(n²)', space: 'O(1)', lines: 4, braces: 3, room: 250 },
  { id: 'robots', title: 'Two pointers', blurb: 'Two penguins hop in from the ends of the row.',
    time: 'O(n)', space: 'O(1)', lines: 10, braces: 2, room: 320 },
];

export function initial(mode) {
  return {
    mode,
    left: null, right: null, wake: [],      // penguins (pointers); null = asleep
    total: null, lastTotal: null, prevTotal: null,
    rules: {}, ruleOrder: [],               // '>' or '<'  ->  which penguin steps
    weighs: 0, met: false,
    warn: null,                             // the last step went the wrong way: { who, from, to }
    at: { i: null, j: null }, brute: [],    // brute force: the penguins and the pairs tested
    solved: false, found: null, ran: [],
  };
}

export const solved = s => s.solved;
export const counter = s => ({ label: 'checks', value: s.mode === 'brute' ? s.brute.length : s.weighs });

// The step that has to come next, whatever the player thinks; null when it is their call.
export const due = s => (s.solved ? null
  : s.mode === 'brute' ? dueStep(s.at, s.brute, N)
  : s.total === TARGET ? 'found' : null);

// Returns { state, fx } when the action is accepted, { reject } when it is not.
export function apply(prev, a) {
  if (prev.solved) return { reject: null };
  const step = due(prev);
  if (step ? a.t !== 'tick' : a.t !== 'tick' && (a.t === 'pair') !== (prev.mode === 'brute')) return { reject: step ? hint(prev) : null };
  const s = structuredClone(prev);
  let fx = {};

  switch (a.t) {
    case 'tick': {
      if (!step) return { reject: null };
      if (step === 'found') {
        s.solved = true; s.found = [s.left, s.right];
        s.ran = ['r.if.==', 'r.do.=='];
      } else { stepPair(s.at, step); s.ran = PAIR_LINES[step]; }
      fx.tick = step;
      break;
    }
    case 'pair': {
      const r = applyPair(s, a, NUMS, TARGET);
      if (!r.fx) return r;
      fx = r.fx;
      break;
    }
    case 'wake': {
      if (s[a.who] !== null) return { reject: null };
      s[a.who] = a.who === 'left' ? 0 : N - 1;
      s.wake.push(a.who);
      fx.wake = a.who;
      s.ran = ['r.' + a.who];
      break;
    }
    case 'weigh': {
      if (s.left === null || s.right === null)
        return { reject: 'Both penguins need to be awake first. Tap them.' };
      if (s.met) return { reject: 'The penguins have met. There is no pair left to add up.' };
      if (s.total !== null) return { reject: null };
      s.prevTotal = s.lastTotal;
      s.total = s.lastTotal = NUMS[s.left] + NUMS[s.right];
      s.weighs++;
      fx.weigh = true;
      s.ran = ['r.while', 'r.total'];
      break;
    }
    case 'step': {
      if (s[a.who] === null) return { reject: 'That penguin is asleep. Tap it to wake it.' };
      if (s.total === null)
        return { reject: 'The penguins will not move blind. Tap the crate to add up their blocks first.' };
      const cond = s.total > TARGET ? '>' : '<';
      const rule = s.rules[cond];
      if (rule && rule !== a.who) {
        return {
          reject: `A program does the same thing every time. Your rule for a total that is too ${cond === '>' ? 'big' : 'small'} already moves the ${rule} penguin. Undo to change it.`,
          flash: 'r.if.' + cond,
        };
      }
      const from = s.total;
      if (!rule) { s.rules[cond] = a.who; s.ruleOrder.push(cond); }
      if (a.who === 'left') s.left++; else s.right--;
      s.total = null;
      if (s.left >= s.right) s.met = true;
      // Sorted blocks: left can only raise the sum, right can only lower it.
      s.warn = (cond === '>') === (a.who === 'left')
        ? { who: a.who, from, to: NUMS[s.left] + NUMS[s.right] } : null;
      fx.step = a.who;
      s.ran = ['r.if.' + cond, 'r.do.' + cond];
      break;
    }
    default:
      return { reject: null };
  }
  return { state: s, fx };
}

// ---- the program, derived from what the player has done -------------------
// Language-neutral: js/engine/codegen.js writes it out in the chosen language.

function penguinCode(s) {
  const tree = [];
  for (const w of s.wake) {
    tree.push(w === 'left'
      ? { k: 'r.left', op: 'decl', name: 'left', mut: true, e: 0 }
      : { k: 'r.right', op: 'decl', name: 'right', mut: true, e: ['-', ['len'], 1] });
  }

  if (s.weighs) {
    const body = [{ k: 'r.total', op: 'decl', name: 'total', e: ['+', ['at', 'left'], ['at', 'right']] }];
    const br = [];
    if (s.solved) br.push('==');
    br.push(...s.ruleOrder);
    if (br.length) {
      body.push({
        k: 'r.if', op: 'if',
        branches: br.map((c, n) => ({
          k: 'r.if.' + c,
          cond: br.length === 3 && n === 2 ? null : [c, 'total', 'target'],   // the third case is "else"
          body: [c === '=='
            ? { k: 'r.do.==', op: 'ret', a: 'left', b: 'right' }
            : { k: 'r.do.' + c, op: s.rules[c] === 'left' ? 'inc' : 'dec', name: s.rules[c] }],
        })),
      });
    }
    tree.push({ k: 'r.while', op: 'while', cond: ['<', 'left', 'right'], body });
  }
  return tree;
}

export const code = s => (s.mode === 'brute' ? bruteCode(s) : penguinCode(s));

// Live values, written behind the loops.
export const notes = s => (s.mode === 'brute' ? { 'b.fori': `i = ${s.at.i}`, 'b.forj': `j = ${s.at.j ?? '–'}` }
  : { 'r.while': `left = ${s.left}, right = ${s.right}` });

// ---- words ---------------------------------------------------------------

export function hint(s) {
  if (s.solved) return '';
  if (s.mode === 'brute') return bruteHint(s, NUMS, TARGET);
  if (s.met) return 'The penguins met and the door is still shut. Undo and rethink a rule.';
  if (s.warn) {
    const { who, from, to } = s.warn, up = to > from;
    return s.total === null
      ? `The number ${up ? 'increased' : 'decreased'} from ${from} to ${to}. Are you sure you want to move the ${who} penguin? You can undo.`
      : `${to} is even further from ${TARGET} than ${from} was. Tap Undo twice to take the ${who} penguin back.`;
  }
  if (s.left === null && s.right === null)
    return `Find two blocks that add up to ${TARGET}. The blocks are sorted, small to big. Tap a penguin to wake it.`;
  if (s.left === null || s.right === null) return 'Tap the other penguin too.';
  if (s.total === null)
    return s.weighs === 0
      ? 'Tap the crate to add up the two blocks the penguins stand on.'
      : 'Tap the crate to add up the new pair.';
  if (s.total === TARGET) return `${s.total} is exactly the target. Tap the crate to return the two positions.`;
  return s.total > TARGET
    ? `${s.total} is too big. Tap the right penguin: it steps to a smaller block.`
    : `${s.total} is too small. Tap the left penguin: it steps to a bigger block.`;
}

export function summary(s) {
  if (s.mode === 'brute') return bruteSummary(s, NUMS);
  return {
    title: 'The door is open',
    lines: [
      `Two pointers: ${s.weighs} checks.`,
      'Each penguin step rules out a whole block, so the work grows with the corridor, not with every pair.',
    ],
  };
}

export function explain(s) {
  if (s.mode === 'brute') return bruteExplain();
  const step = who => (who === 'left'
    ? 'Left penguin steps right, to a bigger number.'
    : 'Right penguin steps left, to a smaller number.');
  return {
    'r.left': 'Left penguin starts on the first block, the smallest.',
    'r.right': 'Right penguin starts on the last block, the biggest.',
    'r.while': 'Loop: repeat until the penguins meet.',
    'r.total': 'Add up the two blocks.',
    'r.if.==': 'Is the total exactly the target?',
    'r.if.>': 'Is the total too big?',
    'r.if.<': 'Is the total too small?',
    'r.if.>.else': 'Otherwise, the total is too big.',
    'r.if.<.else': 'Otherwise, the total is too small.',
    'r.do.==': 'Found it. Return both positions and stop.',
    'r.do.>': step(s.rules['>']),
    'r.do.<': step(s.rules['<']),
  };
}

// What every variable holds right now. null = no value yet.
export const values = s => ({
  numbers: NUMS, target: TARGET,
  ...(s.mode === 'brute' ? s.at : { left: s.left, right: s.right, total: s.total }),
});

// The right next move in the smart approach. Played to the end it gives the full code
// that a player can then try to write from memory.
export const next = s => (due(s) ? { t: 'tick' }
  : s.mode === 'brute' ? { t: 'pair', a: s.at.i, b: s.at.j }
  : s.left === null ? { t: 'wake', who: 'left' }
  : s.right === null ? { t: 'wake', who: 'right' }
  : s.total === null ? { t: 'weigh' }
  : { t: 'step', who: s.total > TARGET ? 'right' : 'left' });

// Rows for testing a typed solution: [what it tests, ...arguments]. They are the follow-up
// questions of an interviewer, so that a solution which only works on this room's row is caught.
// random: makes more rows. big: a long row, to see how the work grows.
export const tests = {
  cases: [
    ["this room's row", NUMS, TARGET],
    ['only two blocks', [1, 2], 3],
    ['the pair is at the start', [2, 7, 11, 15], 9],
    ['the pair is at the end', [1, 2, 10, 20], 30],
    ['the pair is at the two ends', [1, 5, 6, 20], 21],
    ['the pair is in the middle', [1, 2, 5, 9, 30, 40], 14],
    ['the same number twice', [1, 4, 4, 9], 8],
    ['negative numbers', [-5, -1, 0, 3, 8], -6],
    ['one number of the pair is 0', [-3, 0, 5, 9], 5],
    ['the target is 0', [-4, -1, 4, 7], 0],
    ['no pair, but one number is half the target', [1, 2], 2],
    ['no pair, and the target is 0', [0, 4], 0],
    ['no pair, and the target is too big', [1, 3, 5], 100],
    ['no pair, and the target is too small', [1, 3, 5], -9],
    ['only one block', [5], 10],
    ['an empty row', [], 5],
  ],
  random: rand => pairRow(rand, true),
  big: [Array.from({ length: 100 }, (_, k) => k * 3 + (k === 49 || k === 50 ? 1 : 0)), 49 * 3 + 50 * 3 + 2],
};
