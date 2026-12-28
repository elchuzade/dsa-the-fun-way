// Room 1: the sorted corridor. Two sum on a sorted array.
// Pure logic: no DOM here, so it can be replayed, undone and tested.

import { markRun } from '../../engine/codegen.js';
import { applyPair, bruteCode, bruteExplain, bruteHint, bruteSummary } from '../shared/brute.js';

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
    brute: [],                              // pairs tested by hand
    solved: false, found: null, last: null,
  };
}

export const solved = s => s.solved;
export const counter = s => ({ label: 'checks', value: s.mode === 'brute' ? s.brute.length : s.weighs });

// Returns { state, fx } when the action is accepted, { reject } when it is not.
export function apply(prev, a) {
  if (prev.solved) return { reject: null };
  if ((a.t === 'pair') !== (prev.mode === 'brute')) return { reject: null };
  const s = structuredClone(prev);
  let fx = {};
  let cond = null;

  switch (a.t) {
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
      if (s.total === TARGET) { s.solved = true; s.found = [s.left, s.right]; }
      break;
    }
    case 'step': {
      if (s[a.who] === null) return { reject: 'That penguin is asleep. Tap it to wake it.' };
      if (s.total === null)
        return { reject: 'The penguins will not move blind. Tap the crate to add up their blocks first.' };
      cond = s.total > TARGET ? '>' : '<';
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
      break;
    }
    default:
      return { reject: null };
  }
  s.last = { ...a, cond };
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
    // One pass is a straight line of code. A second pass repeats it: fold into a loop.
    if (s.weighs >= 2) {
      tree.push({ k: 'r.while', op: 'while', cond: ['<', 'left', 'right'], body });
    } else {
      tree.push(...body);
    }
  }

  // Mark what the last move ran.
  const a = s.last;
  const run = new Set();
  if (a?.t === 'wake') run.add(a.who === 'left' ? 'r.left' : 'r.right');
  if (a?.t === 'weigh') {
    run.add('r.total');
    if (s.solved) { run.add('r.if.=='); run.add('r.do.=='); }
  }
  if (a?.t === 'step') { run.add('r.if.' + a.cond); run.add('r.do.' + a.cond); }
  return markRun(tree, run);
}

export const code = (s, beat = {}) => (s.mode === 'brute' ? bruteCode(s, N, beat.after) : penguinCode(s));

// ---- words ---------------------------------------------------------------

export function hint(s) {
  if (s.solved) return '';
  if (s.mode === 'brute') return bruteHint(s, TARGET);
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
  return `${s.total} is too ${s.total > TARGET ? 'big' : 'small'}. Tap the penguin that should step inward.`;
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
    ? 'Moves the left penguin one block to the right. The blocks are sorted, so its next number is bigger and the total goes up.'
    : 'Moves the right penguin one block to the left. The blocks are sorted, so its next number is smaller and the total goes down.');
  return {
    'r.left': 'Puts the left penguin on the first block, the smallest number. Positions start at 0, so the first block is 0.',
    'r.right': 'Puts the right penguin on the last block, the biggest number.',
    'r.while': 'A loop. It repeats the indented lines for as long as the left penguin is still to the left of the right one. When they meet, there are no pairs left.',
    'r.total': 'Adds up the numbers on the two blocks the penguins stand on and keeps the sum in total.',
    'r.if.==': 'Asks: is the sum exactly the target?',
    'r.if.>': 'Asks: is the sum too big?',
    'r.if.<': 'Asks: is the sum too small?',
    'r.do.==': 'The pair is found. This hands back the positions of the two penguins and ends the function.',
    'r.do.>': step(s.rules['>']),
    'r.do.<': step(s.rules['<']),
  };
}
