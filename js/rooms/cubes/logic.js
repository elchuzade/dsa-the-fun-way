// Room 3: the cube shelf. Sort the row by swapping blocks.
// Brute force is bubble sort, the smart way is quicksort. Pure logic, no DOM.
//
// Every comparison is the player's call: swap the blocks or leave them. A wrong
// call is carried out so it can be seen, and has to be undone before going on.

import { markRun } from '../../engine/codegen.js';
import { row } from '../shared/rows.js';

export const NUMS = [11, 5, 14, 17, 2, 8];
const N = NUMS.length;

// What an interviewer would ask.
export const question = 'Given a list of numbers, sort it from small to big, in place, without using a built-in sort.';

export const meta = { fn: ['bubble', 'sort'], shape: 'sort', inputs: { numbers: NUMS } };
const quickFn = ['quick', 'sort'];

export const modes = [
  { id: 'brute', title: 'Brute force', blurb: 'Bubble sort: compare neighbours, swap, and walk the row again and again.',
    time: 'O(n²)', space: 'O(1)', lines: 4, braces: 3, room: 250 },
  { id: 'quick', title: 'Quicksort', blurb: 'Pick a random pivot and split the row into smaller and bigger. Then split the halves.',
    time: 'O(n log n)', space: 'O(log n)', lines: 13, braces: 3, room: 320,
    meta: { fn: quickFn, shape: 'range', inputs: { numbers: NUMS, start: 0, end: N - 1 } } },
];

export function initial(mode) {
  return {
    mode,
    order: NUMS.map((_, i) => i),     // which block (by starting place) stands where
    checks: 0, swapped: false, temp: null,      // temp: the number kept safe in the last swap
    warn: null, solved: false, last: null,
    i: 0, j: 0,
    final: [],                        // places that already hold the right block
    // quicksort only
    lo: 0, hi: N - 1, pivot: false, pivotNum: null, pick: null, flipped: false, todo: [],
    seen: { pick: false, flip: false, pivot: false, place: false, left: false, right: false, base: false },
  };
}

export const solved = s => s.solved;
export const counter = s => ({ label: 'checks', value: s.checks });
export const at = (s, k) => NUMS[s.order[k]];

const swap = (s, a, b) => { s.temp = at(s, a); [s.order[a], s.order[b]] = [s.order[b], s.order[a]]; };

export function apply(prev, a) {
  if (prev.solved) return { reject: null };
  if (prev.warn) return { reject: 'That last move went wrong. Tap Undo to take it back.' };
  const s = structuredClone(prev);
  if (s.mode === 'brute') s.temp = null;      // in quicksort it lasts for the whole call
  const r = s.mode === 'brute' ? bubble(s, a) : quick(s, a);
  if (!r.fx) return r;
  s.last = a;
  return { state: s, fx: r.fx };
}

// a.t: 'swap' the two blocks, or 'leave' them and walk on
function bubble(s, a) {
  if (a.t !== 'swap' && a.t !== 'leave') return { reject: null };
  const x = at(s, s.j), y = at(s, s.j + 1), wrong = (x > y) !== (a.t === 'swap');
  const fx = { [a.t]: [s.j, s.j + 1] };
  s.checks++;
  if (a.t === 'swap') { swap(s, s.j, s.j + 1); s.swapped = true; }
  if (wrong) { s.warn = { t: a.t, x, y }; return { fx }; }
  s.j++;
  if (s.j === N - 1 - s.i) {          // the end of a walk: the biggest is in place
    s.final.push(s.j);
    s.i++;
    s.j = 0;
    fx.pass = true;
    if (s.i === N - 1) { s.solved = true; s.final.push(0); }
  }
  return { fx };
}

// a.t: first 'pick' the random place a.at, 'flip' that block to the end, and 'pivot' takes
//      its number. Then 'swap' / 'leave' the block under j,
//      'place' put the pivot between the smaller and the bigger blocks
function pick(s, k) {
  if (!(k >= s.lo && k <= s.hi)) return false;
  s.pick = k;
  return s.seen.pick = true;
}
function flip(s) {
  swap(s, s.pick, s.hi);
  s.flipped = s.seen.flip = true;
}

function quick(s, a) {
  const checked = s.j === s.hi;
  if (a.t === 'pivot') {
    if (s.pivot) return { reject: null };
    if (s.pick === null) {            // a game saved when one tap did all three steps
      if (!pick(s, a.at ?? s.hi)) return { reject: null };
      flip(s);
    }
    if (!s.flipped) return { reject: setup(s) };
    s.pivot = s.seen.pivot = true;
    s.pivotNum = at(s, s.hi);
    return { fx: { pivot: true } };
  }
  if (a.t === 'pick') return s.pick === null && pick(s, a.at) ? { fx: { pick: true } } : { reject: null };
  if (a.t === 'flip') {
    if (s.pick === null || s.flipped) return { reject: null };
    flip(s);
    return { fx: { flip: true, moved: s.pick !== s.hi } };
  }
  if (!s.pivot) return { reject: setup(s) };
  const p = at(s, s.hi);
  if (a.t === 'place') {
    if (!checked) return { reject: `Not yet: some blocks have not been compared with ${p}.` };
    const fx = { place: [s.i, s.hi] };
    swap(s, s.i, s.hi);
    s.seen.place = true;
    s.final.push(s.i);
    s.todo.push([s.i + 1, s.hi, 'right'], [s.lo, s.i - 1, 'left']);
    descend(s, fx);
    return { fx };
  }
  if (a.t !== 'swap' && a.t !== 'leave') return { reject: null };
  if (checked) return { reject: `Every block has been compared. Tap ${p} to put it in the middle.` };
  const x = at(s, s.j), wrong = (x < p) !== (a.t === 'swap');
  const fx = { [a.t]: [s.i, s.j] };
  s.checks++;
  if (a.t === 'swap') { swap(s, s.i, s.j); s.swapped = true; }
  if (wrong) { s.warn = { t: a.t, x, y: p }; return { fx }; }
  if (a.t === 'swap') s.i++;
  s.j++;
  return { fx };
}

// Go to the next part that still needs sorting, the way the two calls would.
function descend(s, fx) {
  while (s.todo.length) {
    const [lo, hi, side] = s.todo.pop();
    s.seen[side] = true;
    if (lo < hi) {
      Object.assign(s, { lo, hi, i: lo, j: lo, pivot: false, pivotNum: null, pick: null, flipped: false });
      fx.call = side;
      return;
    }
    s.seen.base = true;               // one block or none: already sorted
    if (lo === hi) s.final.push(lo);
  }
  s.solved = true;
}

// ---- the program, derived from what the player has done -------------------

const stay = { k: 's.stay', op: 'say', text: 'leave them' };

function bubbleCode(s, after) {
  if (!s.checks) return [];
  const wrong = s.warn?.t === 'swap';
  const test = j => {
    const next = typeof j === 'number' ? j + 1 : ['+', j, 1];
    return [{
      k: 's.test', op: 'if',
      branches: [{ k: 's.if', cond: [wrong ? '<' : '>', ['at', j], ['at', next]],
        body: [s.swapped ? { k: 's.swap', op: 'swap', a: j, b: next } : stay] }],
    }];
  };
  const last = ['-', ['len'], 1];
  // The view asks for the outer loop once the penguin really walks back.
  const outer = s.i > 1 || (s.i === 1 && (s.j > 0 || s.warn || after));
  if (outer) {
    return [{ k: 's.fori', op: 'for', v: 'i', from: 0, body: [
      { k: 's.forj2', op: 'for', v: 'j', from: 0, to: ['-', last, 'i'], body: test('j') }] }];
  }
  if (s.checks === 1) return test(0);
  return [{ k: 's.forj', op: 'for', v: 'j', from: 0, to: last, body: test('j') }];
}

function quickCode(s) {
  const tree = [], { seen } = s;
  if (seen.base) tree.push({ k: 'q.base', op: 'if', branches: [{ k: 'q.small', cond: ['>=', 'start', 'end'], body: [{ k: 'q.done', op: 'done' }] }] });
  if (seen.pick) tree.push({ k: 'q.pick', op: 'decl', name: 'pick', e: ['rand', 'start', 'end'] });
  if (seen.flip) tree.push({ k: 'q.toend', op: 'swap', a: 'pick', b: 'end' });
  if (seen.pivot) {
    tree.push({ k: 'q.pivot', op: 'decl', name: 'pivot', e: ['at', 'end'] },
      { k: 'q.i', op: 'decl', name: 'split', mut: true, e: 'start' });
  }
  if (s.checks) {
    // Lucky pivots can sort the row without a single swap; the finished code has it anyway.
    const body = j => [s.swapped || s.solved
      ? { k: 'q.test', op: 'if', branches: [{ k: 'q.if', cond: [s.warn?.t === 'swap' ? '>' : '<', ['at', j], 'pivot'],
          body: [{ k: 'q.swap', op: 'swap', a: 'split', b: j, again: true }, { k: 'q.inc', op: 'inc', name: 'split' }] }] }
      : { k: 'q.stay', op: 'say', text: `numbers[${j}] stays where it is` }];
    if (s.checks === 1) tree.push(...body('start'));
    else tree.push({ k: 'q.for', op: 'for', v: 'j', from: 'start', to: 'end', body: body('j') });
  }
  if (seen.place) tree.push({ k: 'q.place', op: 'swap', a: 'split', b: 'end', again: true });
  if (seen.left) tree.push({ k: 'q.left', op: 'call', fn: quickFn, args: ['start', ['-', 'split', 1]] });
  if (seen.right) tree.push({ k: 'q.right', op: 'call', fn: quickFn, args: [['+', 'split', 1], 'end'] });
  return tree;
}

export function code(s, beat = {}) {
  const t = s.last?.t, brute = s.mode === 'brute';
  const run = brute
    ? { swap: ['s.if', 's.swap'], leave: ['s.if', 's.stay'] }[t]
    : { pick: ['q.pick'], flip: ['q.toend'], pivot: ['q.pivot', 'q.i'], swap: ['q.if', 'q.swap', 'q.inc'], leave: ['q.if', 'q.stay'], place: ['q.place'] }[t];
  return markRun(brute ? bubbleCode(s, beat.after) : quickCode(s), new Set(run));
}

// ---- words ----------------------------------------------------------------

// The three steps before the comparing starts, one tap each.
function setup(s) {
  if (s.pick === null) {
    return s.seen.place
      ? `Same again for the ${s.last?.t === 'place' && s.seen.right ? 'right' : 'left'} part. Tap the crate to pick a random block.`
      : 'Sort the row, small to big. Tap the crate to pick a random block.';
  }
  if (!s.flipped) {
    const x = at(s, s.pick);
    return s.pick === s.hi
      ? `Random pick: ${x}. It is already at the end, so this swap changes nothing. Tap the ${x}.`
      : `Random pick: ${x}. Tap it to swap it to the end, out of the way.`;
  }
  return `${at(s, s.hi)} waits at the end. Tap the crate to make it the pivot: the number to compare with.`;
}

export function hint(s) {
  if (s.solved) return '';
  const w = s.warn;
  if (s.mode === 'brute') {
    if (w) {
      return w.t === 'swap'
        ? `${w.x} and ${w.y} were in order. Now the bigger one comes first. Undo that swap.`
        : `${w.x} is bigger than ${w.y}, but you left it in front. Undo and swap them.`;
    }
    const x = at(s, s.j), y = at(s, s.j + 1);
    const todo = x > y
      ? `${x} is bigger than ${y}. Tap the ${x} to swap them.`
      : `${x} and ${y} are in order. Tap the j-penguin to walk on.`;
    return s.checks === 0
      ? `Sort the row, small to big. ${todo}`
      : todo;
  }
  if (w) {
    return w.t === 'swap'
      ? `${w.x} is bigger than ${w.y}, so it does not belong with the smaller blocks. Undo that swap.`
      : `${w.x} is smaller than ${w.y}, but it was left among the bigger blocks. Undo and swap it.`;
  }
  if (!s.pivot) return setup(s);
  const p = at(s, s.hi);
  if (s.j === s.hi) return `All compared. Tap the ${p} block to put it between the smaller and the bigger ones.`;
  const x = at(s, s.j);
  return x < p
    ? `${x} is smaller than the pivot ${p}. Tap the ${x} to send it to the split-penguin.`
    : `${x} is not smaller than the pivot ${p}. Tap the j-penguin to walk on.`;
}

export function summary(s) {
  return {
    title: 'The door is open',
    lines: s.mode === 'brute'
      ? [`Bubble sort: ${s.checks} checks.`,
        'Each walk only carries one block to its place, so every extra block adds another whole walk.']
      : [`Quicksort: ${s.checks} checks.`,
        'Each pivot lands in its final place and splits the rest, so the parts shrink fast. Picking it at random makes a slow O(n²) run very unlikely.'],
  };
}

export function explain(s) {
  const wrong = s.warn?.t === 'swap';
  return {
    's.fori': 'Outer loop: each walk puts the next biggest block in place.',
    's.forj': 'Loop: the j-penguin walks along the row.',
    's.forj2': 'Inner loop: one walk, skipping blocks already in place.',
    's.if': wrong ? 'Is this block smaller than the next? Wrong way round: undo it.' : 'Is this block bigger than the next?',
    's.swap': 'Swap them, so the bigger one moves right.',
    's.stay': 'A note: these two stay.',
    'q.small': 'One block or none? Already sorted.',
    'q.done': 'Stop here.',
    'q.pick': 'Pick a random position for the pivot.',
    'q.toend': 'Move that block to the end, out of the way.',
    'q.pivot': 'Its number is the pivot.',
    'q.i': 'The first smaller block will go here.',
    'q.for': 'Loop: the j-penguin visits every block before the pivot.',
    'q.if': wrong ? 'Is this block bigger than the pivot? Wrong way round: undo it.' : 'Is this block smaller than the pivot?',
    'q.swap': 'Move it to the smaller side.',
    'q.inc': 'Move split one place right.',
    'q.stay': 'A note: this block stays.',
    'q.place': 'Put the pivot in the middle, its final place.',
    'q.left': 'Sort the left part the same way. This is recursion.',
    'q.right': 'Sort the right part the same way.',
  };
}
export const words = mode => (mode === 'brute' ? { i: 'How many walks are done.' } : {});

// What every variable holds right now. at: the loop counters the penguins are acting
// out at this moment, such as { i: 1, j: 4 }. null = no value yet.
export const values = s => ({
  numbers: s.order.map(k => NUMS[k]), i: s.i, temp: s.temp,
  ...(s.mode === 'brute' ? { j: s.j } : { j: s.pivot ? Math.min(s.j, s.hi) : null, split: s.pivot ? s.i : null, start: s.lo, end: s.hi, pick: s.pick, pivot: s.pivotNum }),
});

// The right next move in the smart approach. Played to the end it gives the full code
// that a player can then try to write from memory.
export const next = s => (s.mode === 'brute' ? { t: at(s, s.j) > at(s, s.j + 1) ? 'swap' : 'leave' }
  : s.pick === null ? { t: 'pick', at: Math.floor((s.lo + s.hi) / 2) }       // in the room this is random
  : !s.flipped ? { t: 'flip' }
  : !s.pivot ? { t: 'pivot' }
  : s.j === s.hi ? { t: 'place' }
  : { t: at(s, s.j) < at(s, s.hi) ? 'swap' : 'leave' });

// Rows for testing a typed solution: [what it tests, ...arguments]. They are the follow-up
// questions of an interviewer, so that a solution which only works on this room's row is caught.
// random: makes more rows. big: a long row, to see how the work grows. trap: a long row that is
// slow for a poor choice of pivot, such as always the last number.
export const tests = {
  cases: [
    ["this room's row", NUMS, 0, N - 1],
    ['only two blocks', [2, 1], 0, 1],
    ['already sorted', [1, 2, 3, 4], 0, 3],
    ['sorted backwards', [5, 4, 3, 2, 1], 0, 4],
    ['the smallest number is last', [5, 3, 4, 1], 0, 3],
    ['the biggest number is last', [3, 1, 2, 9], 0, 3],
    ['the same number several times', [4, 1, 4, 2, 4], 0, 4],
    ['all numbers are the same', [2, 2, 2, 2], 0, 3],
    ['negative numbers and 0', [0, -3, 10, -7], 0, 3],
    ['only one block', [9], 0, 0],
    ['an empty row', [], 0, -1],
    ['only the middle part', [9, 3, 7, 1, 5], 1, 3],
    ['only the last part', [8, 9, 2, 6, 4], 2, 4],
  ],
  random: rand => { const list = row(rand, { from: -9, to: 12 }); return [list, 0, list.length - 1]; },
  big: [Array.from({ length: 100 }, (_, k) => (k * 77) % 211), 0, 99],
  trap: { what: 'an already sorted row', way: 'A random pivot', row: [Array.from({ length: 100 }, (_, k) => k * 2), 0, 99] },
};
