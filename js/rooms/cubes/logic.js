// Room 3: the cube shelf. Sort the row by swapping blocks.
// Brute force is bubble sort, the smart way is quicksort. Pure logic, no DOM.
//
// Every comparison is the player's call: swap the blocks or leave them. A wrong
// call is carried out so it can be seen, and has to be undone before going on.

import { markRun } from '../../engine/codegen.js';

export const NUMS = [11, 5, 14, 17, 2, 8];
const N = NUMS.length;

// What an interviewer would ask.
export const question = 'Given a list of numbers, sort it from small to big, in place, without using a built-in sort.';

export const meta = { fn: ['bubble', 'sort'], shape: 'sort', inputs: { numbers: NUMS } };
const quickFn = ['quick', 'sort'];

export const modes = [
  { id: 'brute', title: 'Brute force', blurb: 'Bubble sort: compare neighbours, swap, and walk the row again and again.',
    time: 'O(n²)', space: 'O(1)', lines: 4, braces: 3, room: 250 },
  { id: 'quick', title: 'Quicksort', blurb: 'Pick a pivot and split the row into smaller and bigger. Then split the halves.',
    time: 'O(n log n)', space: 'O(log n)', lines: 11, braces: 3, room: 320,
    meta: { fn: quickFn, shape: 'range', inputs: { numbers: NUMS, start: 0, end: N - 1 } } },
];

export function initial(mode) {
  return {
    mode,
    order: NUMS.map((_, i) => i),     // which block (by starting place) stands where
    checks: 0, swapped: false, warn: null, solved: false, last: null,
    i: 0, j: 0,
    final: [],                        // places that already hold the right block
    // quicksort only
    lo: 0, hi: N - 1, pivot: false, todo: [],
    seen: { pivot: false, place: false, left: false, right: false, base: false },
  };
}

export const solved = s => s.solved;
export const counter = s => ({ label: 'checks', value: s.checks });
export const at = (s, k) => NUMS[s.order[k]];

const swap = (s, a, b) => { [s.order[a], s.order[b]] = [s.order[b], s.order[a]]; };

export function apply(prev, a) {
  if (prev.solved) return { reject: null };
  if (prev.warn) return { reject: 'That last move went wrong. Tap Undo to take it back.' };
  const s = structuredClone(prev);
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

// a.t: 'pivot' take the last block's number, 'swap' / 'leave' the block under j,
//      'place' put the pivot between the smaller and the bigger blocks
function quick(s, a) {
  const checked = s.j === s.hi;
  if (a.t === 'pivot') {
    if (s.pivot) return { reject: null };
    s.pivot = s.seen.pivot = true;
    return { fx: { pivot: true } };
  }
  if (!s.pivot) return { reject: 'There is nothing to compare with yet. Tap the crate to pick a pivot.' };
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
      Object.assign(s, { lo, hi, i: lo, j: lo, pivot: false });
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
  if (seen.pivot) {
    tree.push({ k: 'q.pivot', op: 'decl', name: 'pivot', e: ['at', 'end'] },
      { k: 'q.i', op: 'decl', name: 'split', mut: true, e: 'start' });
  }
  if (s.checks) {
    const body = j => [s.swapped
      ? { k: 'q.test', op: 'if', branches: [{ k: 'q.if', cond: [s.warn?.t === 'swap' ? '>' : '<', ['at', j], 'pivot'],
          body: [{ k: 'q.swap', op: 'swap', a: 'split', b: j }, { k: 'q.inc', op: 'inc', name: 'split' }] }] }
      : { k: 'q.stay', op: 'say', text: `numbers[${j}] stays where it is` }];
    if (s.checks === 1) tree.push(...body('start'));
    else tree.push({ k: 'q.for', op: 'for', v: 'j', from: 'start', to: 'end', body: body('j') });
  }
  if (seen.place) tree.push({ k: 'q.place', op: 'swap', a: 'split', b: 'end' });
  if (seen.left) tree.push({ k: 'q.left', op: 'call', fn: quickFn, args: ['start', ['-', 'split', 1]] });
  if (seen.right) tree.push({ k: 'q.right', op: 'call', fn: quickFn, args: [['+', 'split', 1], 'end'] });
  return tree;
}

export function code(s, beat = {}) {
  const t = s.last?.t, brute = s.mode === 'brute';
  const run = brute
    ? { swap: ['s.if', 's.swap'], leave: ['s.if', 's.stay'] }[t]
    : { pivot: ['q.pivot', 'q.i'], swap: ['q.if', 'q.swap', 'q.inc'], leave: ['q.if', 'q.stay'], place: ['q.place'] }[t];
  return markRun(brute ? bubbleCode(s, beat.after) : quickCode(s), new Set(run));
}

// ---- words ----------------------------------------------------------------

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
    return s.checks === 0
      ? `Sort the row, small to big. ${x} and ${y}: tap a block to swap them, or tap the penguin to leave them.`
      : `${x} and ${y}: tap a block to swap them, or tap the penguin to leave them.`;
  }
  if (w) {
    return w.t === 'swap'
      ? `${w.x} is bigger than ${w.y}, so it does not belong with the smaller blocks. Undo that swap.`
      : `${w.x} is smaller than ${w.y}, but it was left among the bigger blocks. Undo and swap it.`;
  }
  if (!s.pivot) {
    return s.seen.place
      ? `Same again for the ${s.last?.t === 'place' && s.seen.right ? 'right' : 'left'} part. Tap the crate to pick its pivot.`
      : 'Sort the row, small to big. Tap the crate to pick the last block as the pivot.';
  }
  const p = at(s, s.hi);
  if (s.j === s.hi) return `All compared. Tap the ${p} block to put it between the smaller and the bigger ones.`;
  return `Is ${at(s, s.j)} smaller than ${p}? Yes: tap the block to send it to the split-penguin. No: tap the j-penguin to walk on.`;
}

export function summary(s) {
  return {
    title: 'The door is open',
    lines: s.mode === 'brute'
      ? [`Bubble sort: ${s.checks} checks.`,
        'Each walk only carries one block to its place, so every extra block adds another whole walk.']
      : [`Quicksort: ${s.checks} checks.`,
        'Each pivot lands in its final place and splits the rest, so the parts shrink fast. With unlucky pivots it can still slow down to O(n²).'],
  };
}

export function explain(s) {
  const wrong = s.warn?.t === 'swap';
  return {
    's.fori': 'The outer loop. Each round is one full walk along the row, and every walk carries the biggest remaining number to its final place.',
    's.forj': 'A loop. It walks the j-penguin along the row and compares each block with its neighbour.',
    's.forj2': 'The inner loop: one walk of the j-penguin. It stops earlier every time, because the last i blocks are already in place.',
    's.if': wrong
      ? 'Asks: is this block smaller than the one after it? That is the wrong way round for sorting small to big. Undo to change it.'
      : 'Asks: is this block bigger than the one after it? If so, the two are in the wrong order.',
    's.swap': 'Swaps the two neighbours, so the bigger number moves to the right.',
    's.stay': 'A comment: a note for people that the computer skips. These two blocks stay where they are.',
    'q.small': 'Asks: does this part have one block or none? Then there is nothing left to sort. Without this check the function would call itself forever.',
    'q.done': 'Stops here and goes back to wherever this function was called from.',
    'q.pivot': 'Picks the last block of this part as the pivot: the number every other block is compared with.',
    'q.i': 'Marks where the next smaller block should go. At the beginning that is the first place of this part.',
    'q.for': 'A loop. It walks the j-penguin over every block of this part except the pivot at the end.',
    'q.if': s.warn?.t === 'swap'
      ? 'Asks: is this block bigger than the pivot? Bigger blocks belong on the right, so this is the wrong way round. Undo to change it.'
      : 'Asks: is this block smaller than the pivot? If so, it belongs on the left side.',
    'q.swap': 'Swaps the smaller block into the place marked by split.',
    'q.inc': 'Moves the mark one place to the right, ready for the next smaller block.',
    'q.stay': 'A comment: a note for people that the computer skips. This block is not smaller than the pivot, so it stays.',
    'q.place': 'Puts the pivot between the smaller and the bigger blocks. That is its final place.',
    'q.left': 'The function calls itself to sort the part left of the pivot in the same way. This is called recursion.',
    'q.right': 'The function calls itself again, now for the part right of the pivot.',
  };
}
export const words = mode => (mode === 'brute' ? {
  i: 'How many walks are finished, which is also how many blocks at the end are already in place. i is short for "index".',
  j: 'The position of the j-penguin. It compares the block here with the next one, at j + 1.',
} : {
  j: 'The position of the j-penguin: the block being compared with the pivot. j is a common name for a position in a loop.',
});
