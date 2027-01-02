// Room 4: the plate stack. For every block, find the next bigger number to its right.
// Brute force looks ahead from every block; the smart way keeps waiting blocks on a stack.
// Pure logic, no DOM.

import { loopTexts, dueStep, stepPair, pairLoops, PAIR_LINES } from '../shared/brute.js';
import { row } from '../shared/rows.js';

export const NUMS = [20, 12, 9, 3, 5, 7, 16];
const N = NUMS.length;

// What an interviewer would ask.
export const question = 'Given a list of numbers, find for each one the first bigger number to its right. If there is none, the answer is 0.';

export const meta = { fn: ['next', 'bigger'], shape: 'each', inputs: { numbers: NUMS } };

export const modes = [
  { id: 'brute', title: 'Brute force', blurb: 'From every block, walk right until a bigger one turns up.',
    time: 'O(n²)', space: 'O(1)', lines: 7, braces: 3, room: 250 },
  { id: 'stack', title: 'Stack', blurb: 'One walk. Blocks wait on a pile until a bigger one comes by.',
    time: 'O(n)', space: 'O(n)', lines: 7, braces: 2, room: 360 },
];

export function initial(mode) {
  return {
    mode, res: NUMS.map(() => null), solved: false, warn: null, ran: [],
    ready: false,                     // the answers exist, all 0
    at: { i: null, j: null }, tests: [],        // brute force: the penguins and the pairs looked at
    i: null, pile: false, stack: [], stacked: false, moves: 0, pops: 0, run: 0, twice: false,
  };
}

export const solved = s => s.solved;
export const counter = s => (s.mode === 'brute'
  ? { label: 'checks', value: s.tests.length } : { label: 'moves', value: s.moves });

// The step that has to come next, whatever the player thinks; null when it is their call.
export const due = s => (s.solved || s.warn ? null
  : !s.ready ? 'answer'
  : s.mode === 'brute' ? dueStep(s.at, s.tests, N, s.at.i !== null && s.res[s.at.i] !== null)
  : !s.pile ? 'stack'
  : s.i === null || s.stacked ? 'i' : null);

export function apply(prev, a) {
  if (prev.solved) return { reject: null };
  if (prev.warn) return { reject: 'That last move went wrong. Tap Undo to take it back.' };
  const s = structuredClone(prev), step = due(prev);
  if (step) {
    if (a.t !== 'tick') return { reject: hint(prev) };
    if (step === 'answer') { s.ready = true; s.ran = ['n.res']; }
    else if (step === 'stack') { s.pile = true; s.ran = ['n.stack']; }
    else if (s.mode === 'brute') { stepPair(s.at, step); s.ran = PAIR_LINES[step]; }
    else {
      s.i = s.i === null ? 0 : s.i + 1;
      s.stacked = false;
      s.solved = s.i === N;           // the loop is over
      s.ran = s.solved ? ['n.ret'] : ['n.for'];
    }
    return { state: s, fx: { tick: step } };
  }
  if (s.mode === 'brute') {
    if (a.t !== 'pair') return { reject: null };
    const { i, j } = s.at;
    if (a.a !== i || a.b !== j) return { reject: `The j-penguin checks one block at a time. Next: ${NUMS[j]}.` };
    const hit = NUMS[j] > NUMS[i];
    s.tests.push([i, j]);
    if (hit) s.res[i] = NUMS[j];
    s.solved = i === N - 2;           // the last block has nothing to its right
    s.ran = ['b.in.if', ...(hit ? ['b.in.ret', 'b.in.brk'] : []), ...(s.solved ? ['n.ret'] : [])];
    return { state: s, fx: { pair: { i, j, hit } } };
  }
  const top = s.stack[s.stack.length - 1], num = NUMS[s.i];
  let fx;
  if (a.t === 'pop') {
    if (top === undefined) return { reject: null };
    if (NUMS[top] > num) return { reject: `${num} is not bigger than ${NUMS[top]}, so ${NUMS[top]} has to keep waiting.` };
    s.stack.pop();
    s.res[top] = num;
    s.pops++;
    if (++s.run === 2) s.twice = true;
    s.ran = ['n.while', 'n.pop'];
    fx = { pop: top };
  } else if (a.t === 'push') {
    s.stack.push(s.i);
    if (top !== undefined && NUMS[top] < num) s.warn = { top: NUMS[top], num };
    else s.stacked = true;
    s.run = 0;
    s.ran = ['n.push'];
    fx = { push: true };
  } else return { reject: null };
  s.moves++;
  return { state: s, fx };
}

// ---- the program, derived from what the player has done -------------------

const resDecl = { k: 'n.res', op: 'decl', type: 'res' }, ret = { k: 'n.ret', op: 'retres' };

function bruteTree(s) {
  const tree = [resDecl, ...pairLoops(s.at, s.tests.length > 0, [{
    k: 'b.in', op: 'if',
    branches: [{ k: 'b.in.if', cond: ['>', ['at', 'j'], ['at', 'i']], body: [
      { k: 'b.in.ret', op: 'set', i: 'i', e: ['at', 'j'] },
      ...(s.res.some(v => v !== null) ? [{ k: 'b.in.brk', op: 'break' }] : [])] }],
  }])];
  if (s.solved) tree.push(ret);
  return tree;
}

function stackTree(s) {
  const tree = [resDecl];
  if (s.pile) tree.push({ k: 'n.stack', op: 'decl', type: 'stack' });
  if (s.i === null) return tree;
  const body = [];
  if (s.pops) {
    const cond = ['and', ['filled'], ['<', ['at', ['top']], ['at', 'i']]];
    const pop = { k: 'n.pop', op: 'popset', e: ['at', 'i'] };
    // One block freed is an "if". Freeing another straight after repeats it: a loop.
    body.push(s.twice ? { k: 'n.while', op: 'while', cond, body: [pop] }
      : { k: 'n.test', op: 'if', branches: [{ k: 'n.while', cond, body: [pop] }] });
  }
  if (s.moves > s.pops) body.push({ k: 'n.push', op: 'push', e: 'i' });
  tree.push({ k: 'n.for', op: 'for', v: 'i', from: 0, body });
  if (s.solved) tree.push(ret);
  return tree;
}

export const code = s => (!s.ready ? [] : s.mode === 'brute' ? bruteTree(s) : stackTree(s));

// Live values, written behind the loops.
export const notes = s => (s.mode === 'brute' ? { 'b.fori': `i = ${s.at.i}`, 'b.forj': `j = ${s.at.j ?? '–'}` }
  : { 'n.for': `i = ${Math.min(s.i ?? 0, N - 1)}` });

// ---- words ----------------------------------------------------------------

export function hint(s) {
  if (s.solved) return '';
  const step = due(s);
  if (s.mode === 'brute') {
    const { i, j } = s.at;
    if (step === 'answer') return 'For every block, find the first bigger number to its right. Tap the i-penguin to get the answers ready: all 0.';
    if (step === 'i') {
      return i === null ? 'Tap the i-penguin to start on the first block: i = 0.'
        : s.res[i] !== null ? `${s.res[i]} is the answer for ${NUMS[i]}, so stop looking. Tap the i-penguin to step on: i = ${i + 1}.`
          : `Nothing bigger than ${NUMS[i]}: its answer stays 0. Tap the i-penguin to step on: i = ${i + 1}.`;
    }
    if (step === 'j') {
      return j === null ? `Now j starts right after i. Tap the j-penguin: j = ${i + 1}.`
        : `${NUMS[j]} is not bigger than ${NUMS[i]}. Tap the j-penguin to step on: j = ${j + 1}.`;
    }
    return `Is ${NUMS[j]} bigger than ${NUMS[i]}? Tap the ${NUMS[j]} to check.`;
  }
  if (step === 'answer') return 'Every block waits for the next bigger number. Tap the plate to get the answers ready: all 0.';
  if (step === 'stack') return 'Blocks will wait on this plate. Tap it again to start with an empty stack.';
  if (step === 'i') {
    return s.i === null ? 'Tap the penguin to start on the first block: i = 0.'
      : s.i === N - 1 ? 'That was the last block. Whoever still waits keeps the answer 0. Tap the penguin to finish.'
        : `${NUMS[s.i]} waits on the stack. Tap the penguin to step on: i = ${s.i + 1}.`;
  }
  if (s.warn) return `${s.warn.top} is now buried under ${s.warn.num}, the bigger number it was waiting for. Undo and free it first.`;
  const num = NUMS[s.i], top = s.stack[s.stack.length - 1];
  if (top === undefined) return `Nobody is waiting. Tap ${num} to put it on the stack.`;
  return num > NUMS[top]
    ? `${num} is the bigger number ${NUMS[top]} waits for. Tap the ${NUMS[top]} on the stack to free it.`
    : `${num} is not bigger than ${NUMS[top]}. Tap the ${num} to stack it on top.`;
}

export function summary(s) {
  return {
    title: 'The door is open',
    lines: s.mode === 'brute'
      ? [`Brute force: ${s.tests.length} checks.`,
        'Every block looked ahead on its own, so the same numbers were checked over and over.']
      : [`Stack: ${s.moves} moves.`,
        'Each block goes onto the stack once and comes off at most once, so the work grows with the row. Blocks still waiting at the end have no bigger number: 0.'],
  };
}

export function explain(s) {
  const out = {
    ...loopTexts,
    'n.res': 'One answer per block. 0 means nothing bigger.',
    'n.ret': 'All done. Return the answers.',
    'n.stack': 'Start with an empty stack: a pile you only touch at the top.',
    'n.for': 'Loop: the penguin visits each block once.',
    'n.while': s.twice ? 'Loop: repeat while the top block is smaller than this one.' : 'Is the top block smaller than this one?',
    'n.pop': 'Take the top block off. This block is its answer.',
    'n.push': 'Put this block on the stack to wait.',
  };
  out['b.in.if'] = 'Is the later block bigger?';
  out['b.in.ret'] = 'Save it as the answer.';
  out['b.in.brk'] = 'Stop looking: the first bigger one is enough.';
  return out;
}
export const words = mode => (mode === 'brute' ? {} : { i: 'Position of the penguin. Positions start at 0.' });

// What every variable holds right now. null = no value yet.
export const values = s => ({
  numbers: NUMS, answer: s.ready ? s.res.map(x => x ?? 0) : null,
  ...(s.mode === 'brute' ? s.at : { i: s.i === null ? null : Math.min(s.i, N - 1), stack: s.pile ? s.stack : null }),
});

// The right next move in the smart approach. Played to the end it gives the full code
// that a player can then try to write from memory.
export const next = s => (due(s) ? { t: 'tick' }
  : s.mode === 'brute' ? { t: 'pair', a: s.at.i, b: s.at.j }
  : { t: s.stack.length && NUMS[s.stack.at(-1)] < NUMS[s.i] ? 'pop' : 'push' });

// Rows for testing a typed solution: [what it tests, ...arguments]. They are the follow-up
// questions of an interviewer, so that a solution which only works on this room's row is caught.
// random: makes more rows. big: a long row, to see how the work grows.
export const tests = {
  cases: [
    ["this room's row", NUMS],
    ['every number is bigger than the last', [1, 2, 3]],
    ['every number is smaller than the last', [3, 2, 1]],
    ['the same number twice, then a bigger one', [5, 5, 6]],
    ['all numbers are the same', [4, 4, 4]],
    ['the bigger number is far away', [5, 1, 3, 2, 9]],
    ['one number frees several blocks', [4, 3, 2, 1, 8]],
    ['the first bigger number is not the biggest', [2, 3, 9]],
    ['some blocks never find a bigger one', [2, 1, 2, 4, 3]],
    ['the row has zeros', [0, 0, 1, 0]],
    ['negative numbers', [-3, -1, -2]],
    ['only one block', [7]],
    ['an empty row', []],
  ],
  random: rand => [row(rand, { from: -3, to: 9 })],
  big: [Array.from({ length: 100 }, (_, k) => 100 - k)],
};
