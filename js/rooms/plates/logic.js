// Room 4: the plate stack. For every block, find the next bigger number to its right.
// Brute force looks ahead from every block; the smart way keeps waiting blocks on a stack.
// Pure logic, no DOM.

import { markRun } from '../../engine/codegen.js';
import { loopTexts } from '../shared/brute.js';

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
    mode, res: NUMS.map(() => null), solved: false, last: null, warn: null,
    tests: [],                        // brute force: the pairs looked at
    i: 0, stack: [], moves: 0, pops: 0, run: 0, twice: false,
  };
}

export const solved = s => s.solved;
export const counter = s => (s.mode === 'brute'
  ? { label: 'checks', value: s.tests.length } : { label: 'moves', value: s.moves });

// Brute force: the pair to look at next, or null when every block is done.
export function nextTest(s) {
  if (!s.tests.length) return [0, 1];
  let [i, j] = s.tests[s.tests.length - 1];
  if (s.res[i] !== null || j === N - 1) { i++; j = i; }
  return i < N - 1 ? [i, j + 1] : null;
}

export function apply(prev, a) {
  if (prev.solved) return { reject: null };
  if (prev.warn) return { reject: 'That last move went wrong. Tap Undo to take it back.' };
  const s = structuredClone(prev);
  let fx;
  if (s.mode === 'brute') {
    if (a.t !== 'pair') return { reject: null };
    const [i, j] = nextTest(s);
    if (a.a !== i || a.b !== j) return { reject: `The j-penguin checks one block at a time. Next: ${NUMS[j]}.` };
    const hit = NUMS[j] > NUMS[i];
    s.tests.push([i, j]);
    if (hit) s.res[i] = NUMS[j];
    s.solved = !nextTest(s);
    fx = { pair: { i, j, hit } };
  } else {
    const top = s.stack[s.stack.length - 1], num = NUMS[s.i];
    if (a.t === 'pop') {
      if (top === undefined) return { reject: null };
      if (NUMS[top] > num) return { reject: `${num} is not bigger than ${NUMS[top]}, so ${NUMS[top]} has to keep waiting.` };
      s.stack.pop();
      s.res[top] = num;
      s.pops++;
      if (++s.run === 2) s.twice = true;
      fx = { pop: top };
    } else if (a.t === 'push') {
      s.stack.push(s.i);
      if (top !== undefined && NUMS[top] < num) s.warn = { top: NUMS[top], num };
      else { s.i++; s.solved = s.i === N; }
      s.run = 0;
      fx = { push: true };
    } else return { reject: null };
    s.moves++;
  }
  s.last = a;
  return { state: s, fx };
}

// ---- the program, derived from what the player has done -------------------

const resDecl = { k: 'n.res', op: 'decl', type: 'res' }, ret = { k: 'n.ret', op: 'retres' };

function bruteTree(s, after) {
  const k = s.tests.length;
  if (!k) return [];
  const [li] = s.tests[k - 1], next = nextTest(s);
  const found = s.res.some(v => v !== null);
  const test = (key, a, b, loop) => [{
    k: key, op: 'if',
    branches: [{ k: key + '.if', cond: ['>', ['at', b], ['at', a]], body: [
      { k: key + '.ret', op: 'set', i: a, e: ['at', b] },
      ...(loop && found ? [{ k: key + '.brk', op: 'break' }] : [])] }],
  }];
  const tree = [resDecl];
  if (li > 0 || (after && next && next[0] !== li)) {
    tree.push({ k: 'b.fori', op: 'for', v: 'i', from: 0, body: [
      { k: 'b.forj2', op: 'for', v: 'j', from: ['+', 'i', 1], body: test('b.in2', 'i', 'j', true) }] });
  } else if (k === 1) tree.push(...test('b.0', 0, 1, false));
  else tree.push({ k: 'b.forj', op: 'for', v: 'j', from: 1, body: test('b.in', 0, 'j', true) });
  if (s.solved) tree.push(ret);
  return tree;
}

function stackTree(s) {
  if (!s.moves) return [];
  const tree = [];
  if (s.pops) tree.push(resDecl);
  tree.push({ k: 'n.stack', op: 'decl', type: 'stack' });
  const pushes = s.moves - s.pops, body = [];
  if (s.pops) {
    const cond = ['and', ['filled'], ['<', ['at', ['top']], ['at', 'i']]];
    const pop = { k: 'n.pop', op: 'popset', e: ['at', 'i'] };
    // One block freed is an "if". Freeing another straight after repeats it: a loop.
    body.push(s.twice ? { k: 'n.while', op: 'while', cond, body: [pop] }
      : { k: 'n.test', op: 'if', branches: [{ k: 'n.while', cond, body: [pop] }] });
  }
  body.push({ k: 'n.push', op: 'push', e: pushes === 1 ? 0 : 'i' });
  if (pushes === 1) tree.push(...body);
  else tree.push({ k: 'n.for', op: 'for', v: 'i', from: 0, body });
  if (s.solved) tree.push(ret);
  return tree;
}

export function code(s, beat = {}) {
  const run = { push: ['n.push'], pop: ['n.while', 'n.pop'] }[s.last?.t] || [];
  return markRun(s.mode === 'brute' ? bruteTree(s, beat.after) : stackTree(s), new Set(run));
}

// ---- words ----------------------------------------------------------------

export function hint(s) {
  if (s.solved) return '';
  if (s.mode === 'brute') {
    const [i, j] = nextTest(s);
    return s.tests.length
      ? `Is ${NUMS[j]} the next bigger number for ${NUMS[i]}? Tap the j-penguin to check.`
      : `For every block, find the first bigger number to its right. Tap the j-penguin to compare ${NUMS[j]} with ${NUMS[i]}.`;
  }
  if (s.warn) return `${s.warn.top} is now buried under ${s.warn.num}, the bigger number it was waiting for. Undo and free it first.`;
  const num = NUMS[s.i], top = s.stack[s.stack.length - 1];
  if (top === undefined) {
    return s.moves
      ? `Nobody is waiting. Tap ${num} to put it on the stack.`
      : `Every block waits for the next bigger number. Tap ${num} to let it wait on the stack.`;
  }
  return `Is ${num} the bigger number ${NUMS[top]} waits for? Yes: tap ${NUMS[top]} on the stack. No: tap ${num} to stack it on top.`;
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
    'n.res': 'Creates the list of answers, one for each block, all starting at 0. A 0 that is never replaced means: no bigger number was found.',
    'n.ret': 'Every block is done. This hands back the finished list of answers.',
    'n.stack': 'Creates an empty stack: the plate. A stack is a pile where you can only add or remove at the top.',
    'n.for': 'A loop. It walks the penguin down the row once, one block at a time, and runs the indented lines for each block.',
    'n.while': (s.twice ? 'A loop. As long as' : 'Asks two things: is') + (s.twice
      ? ' somebody is waiting on the stack and the top one is smaller than this block, it frees the top one and looks again.'
      : ' somebody waiting on the stack, and is the top one smaller than this block?'),
    'n.pop': 'Takes the top block off the stack and writes down its answer: the block the penguin is on is the bigger number it was waiting for.',
    'n.push': 'Puts this block on top of the stack, where it waits for a bigger number. The stack keeps its position, not the number itself.',
  };
  for (const k of ['b.0', 'b.in', 'b.in2']) {
    out[k + '.if'] = 'Asks: is the later block bigger than the one looking for an answer?';
    out[k + '.ret'] = 'Writes down the answer: this is the next bigger number for that block.';
    out[k + '.brk'] = 'Leaves the inner loop early. The first bigger number is the answer, so there is no need to look further.';
  }
  return out;
}
export const words = mode => (mode === 'brute' ? {} : {
  i: 'The position of the block the penguin stands on. i is short for "index", another word for position. Positions start at 0.',
});
