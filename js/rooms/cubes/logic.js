// Room 3: the cube shelf. Sort the row by swapping blocks.
// Brute force is bubble sort, the smart way is quicksort. Pure logic, no DOM.
//
// Every comparison is the player's call: swap the blocks or leave them. A wrong
// call is carried out so it can be seen, and has to be undone before going on.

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
    warn: null, solved: false, ran: [],
    i: null, j: null,                 // where the penguins stand (i is split in quicksort); null = not yet
    did: null,                        // 'swap': the blocks traded places. 'inc': then split stepped on
    final: [],                        // places that already hold the right block
    // quicksort only
    lo: 0, hi: N - 1, pivot: false, pivotNum: null, pick: null, flipped: false, placed: false, side: null, todo: [],
    seen: { pick: false, flip: false, pivot: false, split: false, loop: false, inc: false, place: false, left: false, right: false, base: false },
  };
}

export const solved = s => s.solved;
export const counter = s => ({ label: 'checks', value: s.checks });
export const at = (s, k) => NUMS[s.order[k]];

const swap = (s, a, b) => { s.temp = at(s, a); [s.order[a], s.order[b]] = [s.order[b], s.order[a]]; };

// The step that has to come next, whatever the player thinks; null when it is their call.
export function due(s) {
  if (s.solved || s.warn) return null;
  if (s.mode === 'brute') {
    return s.i === null || s.j === N - 1 - s.i ? 'i' : s.j === null ? 'j' : s.did === 'swap' ? 'step' : null;
  }
  return s.placed ? 'call' : !s.pivot ? null : s.i === null ? 'split' : s.j === null ? 'j'
    : s.did === 'swap' ? 'inc' : s.did === 'inc' ? 'step' : null;
}

export function apply(prev, a) {
  if (prev.solved) return { reject: null };
  if (prev.warn) return { reject: 'That last move went wrong. Tap Undo to take it back.' };
  const s = structuredClone(prev), step = due(prev), brute = s.mode === 'brute';
  if (brute) s.temp = null;      // in quicksort it lasts for the whole call
  if (step) {
    if (a.t !== 'tick') return { reject: hint(prev) };
    if (brute) bubbleTick(s, step); else quickTick(s, step);
    return { state: s, fx: { tick: step } };
  }
  const r = brute ? bubble(s, a) : quick(s, a);
  return r.fx ? { state: s, fx: r.fx } : r;
}

function bubbleTick(s, step) {
  if (step === 'i') { s.i = s.i === null ? 0 : s.i + 1; s.j = null; s.ran = ['s.fori']; return; }
  s.ran = ['s.forj'];
  if (step === 'j') { s.j = 0; s.seen.loop = true; } else walk(s);
}
// j steps on. At the end of a walk the biggest block is in place.
function walk(s) {
  s.did = null;
  s.j++;
  if (s.j !== N - 1 - s.i) return;
  s.final.push(s.j);
  if (s.i === N - 2) { s.solved = true; s.final.push(0); }
}

// a.t: 'swap' the two blocks, or 'leave' them and walk on
function bubble(s, a) {
  if (a.t !== 'swap' && a.t !== 'leave') return { reject: null };
  const x = at(s, s.j), y = at(s, s.j + 1), wrong = (x > y) !== (a.t === 'swap');
  const fx = { [a.t]: [s.j, s.j + 1] };
  s.checks++;
  if (a.t === 'swap') { swap(s, s.j, s.j + 1); s.swapped = true; s.did = 'swap'; }
  s.ran = ['s.if', ...(a.t === 'swap' ? ['s.swap'] : s.swapped ? [] : ['s.stay'])];
  if (wrong) s.warn = { t: a.t, x, y };
  else if (a.t === 'leave') { walk(s); s.ran.push('s.forj'); }
  return { fx };
}

// a.t: first 'pick' the random place a.at, 'flip' that block to the end, and 'pivot' takes
//      its number. Then 'swap' / 'leave' the block under j,
//      'place' put the pivot between the smaller and the bigger blocks
function pick(s, k) {
  if (!(k >= s.lo && k <= s.hi)) return false;
  s.pick = k;
  s.ran = ['q.pick'];
  return s.seen.pick = true;
}
function flip(s) {
  swap(s, s.pick, s.hi);
  s.flipped = s.seen.flip = true;
  s.ran = ['q.toend'];
}

function quickTick(s, step) {
  if (step === 'split') { s.i = s.lo; s.seen.split = true; s.ran = ['q.i']; }
  else if (step === 'j') { s.j = s.lo; s.seen.loop = true; s.ran = ['q.for']; }
  else if (step === 'inc') { s.i++; s.did = 'inc'; s.seen.inc = true; s.ran = ['q.inc']; }
  else if (step === 'step') { s.j++; s.did = null; s.ran = ['q.for']; }
  else descend(s);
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
    s.ran = ['q.pivot'];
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
    s.placed = true;
    s.ran = ['q.place'];
    return { fx };
  }
  if (a.t !== 'swap' && a.t !== 'leave') return { reject: null };
  if (checked) return { reject: `Every block has been compared. Tap ${p} to put it in the middle.` };
  const x = at(s, s.j), wrong = (x < p) !== (a.t === 'swap');
  const fx = { [a.t]: [s.i, s.j] };
  s.checks++;
  if (a.t === 'swap') { swap(s, s.i, s.j); s.swapped = true; s.did = 'swap'; }
  s.ran = a.t === 'swap' ? ['q.if', 'q.swap'] : s.swapped ? ['q.if'] : ['q.stay'];      // until a swap there is no "if" yet
  if (wrong) s.warn = { t: a.t, x, y: p };
  else if (a.t === 'leave') { s.j++; s.ran.push('q.for'); }
  return { fx };
}

// Go to the next part that still needs sorting, the way the two calls would.
function descend(s) {
  s.ran = [];
  while (s.todo.length) {
    const [lo, hi, side] = s.todo.pop();
    s.seen[side] = true;
    s.ran = [`q.${side}`];
    if (lo < hi) {
      Object.assign(s, { lo, hi, side, i: null, j: null, pivot: false, pivotNum: null, pick: null, flipped: false, placed: false });
      return;
    }
    s.seen.base = true;               // one block or none: already sorted
    if (lo === hi) s.final.push(lo);
  }
  s.solved = true;
}

// ---- the program, derived from what the player has done -------------------

const stay = { k: 's.stay', op: 'say', text: 'leave them' };

function bubbleCode(s) {
  if (s.i === null) return [];
  const last = ['-', ['len'], 1], next = ['+', 'j', 1];
  const test = { k: 's.test', op: 'if',
    branches: [{ k: 's.if', cond: [s.warn?.t === 'swap' ? '<' : '>', ['at', 'j'], ['at', next]],
      body: [s.swapped ? { k: 's.swap', op: 'swap', a: 'j', b: next } : stay] }] };
  return [{ k: 's.fori', op: 'for', v: 'i', from: 0, body: !s.seen.loop ? [] : [
    { k: 's.forj', op: 'for', v: 'j', from: 0, to: ['-', last, 'i'], body: s.checks ? [test] : [] }] }];
}

function quickCode(s) {
  const tree = [], { seen } = s;
  if (seen.base) tree.push({ k: 'q.base', op: 'if', branches: [{ k: 'q.small', cond: ['>=', 'start', 'end'], body: [{ k: 'q.done', op: 'done' }] }] });
  if (seen.pick) tree.push({ k: 'q.pick', op: 'decl', name: 'pick', e: ['rand', 'start', 'end'] });
  if (seen.flip) tree.push({ k: 'q.toend', op: 'swap', a: 'pick', b: 'end' });
  if (seen.pivot) tree.push({ k: 'q.pivot', op: 'decl', name: 'pivot', e: ['at', 'end'] });
  if (seen.split) tree.push({ k: 'q.i', op: 'decl', name: 'split', mut: true, e: 'start' });
  if (seen.loop) {
    // Lucky pivots can sort the row without a single swap; the finished code has it anyway.
    const all = s.solved;
    const body = !s.checks ? [] : [s.swapped || all
      ? { k: 'q.test', op: 'if', branches: [{ k: 'q.if', cond: [s.warn?.t === 'swap' ? '>' : '<', ['at', 'j'], 'pivot'],
          body: [{ k: 'q.swap', op: 'swap', a: 'split', b: 'j', again: true }, ...(seen.inc || all ? [{ k: 'q.inc', op: 'inc', name: 'split' }] : [])] }] }
      : { k: 'q.stay', op: 'say', text: 'numbers[j] stays where it is' }];
    tree.push({ k: 'q.for', op: 'for', v: 'j', from: 'start', to: 'end', body });
  }
  if (seen.place) tree.push({ k: 'q.place', op: 'swap', a: 'split', b: 'end', again: true });
  if (seen.left) tree.push({ k: 'q.left', op: 'call', fn: quickFn, args: ['start', ['-', 'split', 1]] });
  if (seen.right) tree.push({ k: 'q.right', op: 'call', fn: quickFn, args: [['+', 'split', 1], 'end'] });
  return tree;
}

export const code = s => (s.mode === 'brute' ? bubbleCode(s) : quickCode(s));

// Live values, written behind the loops.
export const notes = s => (s.mode === 'brute' ? { 's.fori': `i = ${s.i}`, 's.forj': `j = ${s.j ?? '–'}` }
  : { 'q.for': `j = ${s.j ?? '–'}`, 'q.i': `split = ${s.i ?? '–'}` });

// ---- words ----------------------------------------------------------------

// The steps before the comparing starts, one tap each.
function setup(s) {
  if (s.pick === null) {
    return s.side
      ? `Same again for this ${s.side} part. Tap the crate to pick a random block.`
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
  const w = s.warn, step = due(s);
  if (s.mode === 'brute') {
    if (w) {
      return w.t === 'swap'
        ? `${w.x} and ${w.y} were in order. Now the bigger one comes first. Undo that swap.`
        : `${w.x} is bigger than ${w.y}, but you left it in front. Undo and swap them.`;
    }
    if (step === 'i') {
      return s.i === null ? 'Sort the row, small to big. Tap the j-penguin to start the first walk: i = 0.'
        : `${at(s, s.j)} is in its final place. Tap the j-penguin to end this walk: i = ${s.i + 1}.`;
    }
    if (step === 'j') return `${s.i ? 'The next walk starts at the front again' : 'Each walk starts at the front'}. Tap the j-penguin: j = 0.`;
    if (step === 'step') return `Swapped. Tap the j-penguin to step on: j = ${s.j + 1}.`;
    const x = at(s, s.j), y = at(s, s.j + 1);
    return x > y
      ? `${x} is bigger than ${y}. Tap the ${x} to swap them.`
      : `${x} and ${y} are in order. Tap the j-penguin to walk on.`;
  }
  if (w) {
    return w.t === 'swap'
      ? `${w.x} is bigger than ${w.y}, so it does not belong with the smaller blocks. Undo that swap.`
      : `${w.x} is smaller than ${w.y}, but it was left among the bigger blocks. Undo and swap it.`;
  }
  if (step === 'call') {
    const part = s.todo.findLast(([lo, hi]) => lo < hi);
    return part
      ? `${s.pivotNum} is in its final place. Tap the crate to sort the ${part[2]} part the same way.`
      : `${s.pivotNum} is in its final place, and single blocks are already sorted. Tap the crate to finish.`;
  }
  if (!s.pivot) return setup(s);
  if (step === 'split') return `The first smaller block will go to the front. Tap the split-penguin: split = ${s.lo}.`;
  if (step === 'j') return `Now look at the blocks one by one. Tap the j-penguin: j = ${s.lo}.`;
  if (step === 'inc') return `${at(s, s.i)} is on the smaller side now. Tap the split-penguin to step on: split = ${s.i + 1}.`;
  if (step === 'step') return `Tap the j-penguin to step on: j = ${s.j + 1}.`;
  const p = at(s, s.hi);
  if (s.j === s.hi) return `All compared. Tap the ${p} block to put it between the smaller and the bigger ones.`;
  const x = at(s, s.j);
  return x < p
    ? `${x} is smaller than the pivot ${p}. Tap the ${x} ${s.i === s.j ? 'to swap it with itself: it is already in the right place' : `to swap it with the ${at(s, s.i)}`}.`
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
    's.forj': 'Inner loop: one walk, skipping blocks already in place.',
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

// What every variable holds right now. null = no value yet.
export const values = s => ({
  numbers: s.order.map(k => NUMS[k]), i: s.i, j: s.j, temp: s.temp,
  ...(s.mode === 'brute' ? {} : { split: s.i, start: s.lo, end: s.hi, pick: s.pick, pivot: s.pivotNum }),
});

// The right next move in the smart approach. Played to the end it gives the full code
// that a player can then try to write from memory.
export const next = s => (due(s) ? { t: 'tick' }
  : s.mode === 'brute' ? { t: at(s, s.j) > at(s, s.j + 1) ? 'swap' : 'leave' }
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
