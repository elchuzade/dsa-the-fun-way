// Room 8: the sliding sledge. The longest stretch without a repeat (sliding window).

import { tapeRoom, P, X, TOP } from '../shared/tape.js';
import { row } from '../shared/rows.js';

const NUMS = [2, 1, 1, 2, 3], N = NUMS.length;
const at = (i, dx = 0) => [X(i, N) + dx, TOP, 0];
const wide = ['+', ['-', 'i', 'start'], 1];
const span = (w, a, b) => { for (let k = 0; k < N; k++) Object.assign(w.items[`b${k}`], { ring: k >= a && k <= b ? 'left' : null, dim: k < a }); };
const map = o => `{${Object.entries(o).map(([a, b]) => `${a}: ${b}`).join(', ')}}`;

const bruteTree = [
  P.let('w.long', 'longest', 0, 'The longest stretch so far. Nothing yet.'),
  P.for('w.i', 'i', 0, ['size', 'numbers'], 'Outer loop: start a stretch at every block.', [
    { k: 'w.seen', op: 'decl', type: 'map', x: 'Nothing seen yet in this stretch.' },
    P.for('w.j', 'j', 'i', ['size', 'numbers'], 'Inner loop: make the stretch one block longer.', [
      P.if('w.if', ['w.dup', ['has', ['at', 'j']], 'Is this number already in the stretch?', [
        { k: 'w.brk', op: 'break', x: 'Then the stretch ends here.' }]]),
      { k: 'w.put', op: 'mapset', key: ['at', 'j'], val: 'j', x: 'Remember this number.' },
      P.put('w.max', 'longest', ['max', 'longest', ['+', ['-', 'j', 'i'], 1]], 'Keep the longest length.'),
    ]),
  ]),
  P.back('w.ret', 'longest', 'Return the longest length.', { as: { rust: 'return longest as i32;' } }),
];
function brute(t) {
  const { w, v } = t;
  t.row(NUMS);
  w.birds = { i: null, j: null };
  t.tap('longest', 'Start a stretch at every block and grow it until a number repeats. Tap the crate: it starts at 0.');
  t.run('w.long'); v.longest = w.crates.longest = 0;
  for (let i = 0; i < N; i++) {
    const seen = {};
    t.tap(`b${i}`, i ? `Start again one block further. Tap the ${NUMS[i]}.` : `Start at the first block. Tap the ${NUMS[0]}.`);
    t.run('w.i', 'w.seen'); v.i = i; v.j = null; v.seen = '{}'; w.birds.i = { at: at(i) }; w.birds.j = null; span(w, i, i);
    for (let j = i; j < N; j++) {
      t.tap(`b${j}`, j === i ? `The stretch is this one block for now. Tap the ${NUMS[j]}.` : `Make the stretch longer: tap the ${NUMS[j]}.`);
      t.run('w.j'); v.j = j; t.n++;
      w.birds.i = { at: at(i, i === j ? -.27 : 0) }; w.birds.j = { at: at(j, i === j ? .27 : 0) };
      v.seen = map(seen);
      span(w, i, j);
      t.beat();
      const dup = Object.hasOwn(seen, NUMS[j]);
      t.run('w.dup');
      if (dup) {
        t.run('w.brk'); t.ask(`${NUMS[j]} again`, false, X(j, N)); w.items[`b${j}`].ring = 'bad';
        break;
      }
      seen[NUMS[j]] = j; v.seen = map(seen);
      t.run('w.put'); t.ask(`${NUMS[j]} is new`, true, X(j, N));
      t.tap('longest', `The stretch is ${j - i + 1} long. Tap the crate to keep the longest.`);
      v.longest = w.crates.longest = Math.max(v.longest, j - i + 1);
      t.run('w.max'); t.ask(`length ${j - i + 1}`, null, (X(i, N) + X(j, N)) / 2);
    }
  }
  t.tap('longest', `Every start is tried. Tap the crate to return ${v.longest}.`);
  t.run('w.ret');
}

const smartTree = [
  { k: 'w.seen', op: 'decl', type: 'map', x: 'Where each number was last seen.' },
  P.let('w.start', 'start', 0, 'The stretch starts at the first block.'),
  P.let('w.long', 'longest', 0, 'The longest stretch so far. Nothing yet.'),
  { k: 'w.for', op: 'enum', v: 'i', x: 'Loop: the penguin visits each block once.', body: [
    P.if('w.if', ['w.dup', ['and', ['has', 'num'], ['>=', ['get', 'num'], 'start']], 'Is this number already in the stretch?', [
      P.put('w.jump', 'start', ['+', ['get', 'num'], 1], 'Start again right after the old one.')]]),
    { k: 'w.put', op: 'mapset', key: 'num', val: 'i', x: 'Remember where this number is.' },
    P.put('w.max', 'longest', ['max', 'longest', wide], 'Keep the longest length.'),
  ] },
  P.back('w.ret', 'longest', 'Return the longest length.', { as: { rust: 'return longest as i32;' } }),
];
function smart(t) {
  const { w, v } = t, seen = {};
  t.row(NUMS);
  w.birds = { start: null, i: null };
  t.tap('b0', `Keep one stretch and slide it along. First remember what you have seen: tap the ${NUMS[0]}.`);
  t.run('w.seen'); v.seen = '{}';
  t.beat();
  t.run('w.start'); v.start = 0; w.birds.start = { at: at(0) };
  t.beat('longest');
  t.run('w.long'); v.longest = w.crates.longest = 0;
  for (let i = 0; i < N; i++) {
    const num = NUMS[i];
    t.tap(`b${i}`, `${i ? 'Next' : 'First'} block. Tap the ${num}.`);
    t.run('w.for'); v.i = i; v.current = num; t.n++;
    const where = () => { const s = v.start === i; w.birds.start = { at: at(v.start, s ? -.27 : 0) }; w.birds.i = { at: at(i, s ? .27 : 0) }; };
    where(); span(w, v.start, i);
    t.beat();
    const old = seen[num], dup = old !== undefined && old >= v.start;
    t.run('w.dup');
    if (dup) {
      t.ask(`${num} again`, false, X(i, N)); w.items[`b${old}`].ring = 'bad';
      t.tap(`b${old + 1}`, `${num} is already in the stretch. Tap the ${NUMS[old + 1]}, right after the old ${num}, to start there.`);
      t.run('w.jump'); v.start = old + 1; where(); span(w, v.start, i);
    }
    else t.ask(`${num} is new`, true, X(i, N));
    const len = i - v.start + 1;
    t.beat(`b${i}`);
    seen[num] = i; v.seen = map(seen); t.run('w.put');
    t.ask(`length ${len}`, null, (X(v.start, N) + X(i, N)) / 2);
    t.tap('longest', `The stretch is ${len} long. Tap the crate to keep the longest.`);
    v.longest = w.crates.longest = Math.max(v.longest, len);
    t.run('w.max');
  }
  t.tap('longest', `That was the last block. Tap the crate to return ${v.longest}.`);
  t.run('w.ret');
}

const crates = { longest: { name: 'longest', at: [0, 0, 2.5] } };
export default tapeRoom({
  question: 'Given a list of numbers, return the length of the longest stretch of neighbours in which no number appears twice.',
  meta: { fn: ['longest', 'stretch'], shape: 'own', params: [['numbers', 'arr']], ret: 'int', inputs: { numbers: NUMS } },
  words: { longest: 'The longest length so far.', start: 'Where the stretch begins.', seen: 'Each number and the last position it was seen at.', found: 'True if the number was seen before.' },
  modes: [
    { id: 'brute', title: 'Brute force', blurb: 'Start at every block and go on until a number repeats.', time: 'O(n²)', space: 'O(n)', room: 300,
      tree: bruteTree, play: brute, vars: ['longest', 'i', 'seen', 'j'], unit: 'checks', words: { i: 'Where the stretch begins.', j: 'Where the stretch ends.' },
      end: 'Each start walks over the same blocks again.',
      stage: { sign: 'no repeats', birds: { i: { name: 'i', tone: 'right' }, j: { name: 'j', tone: 'left' } }, crates } },
    { id: 'window', title: 'Sliding window', blurb: 'One walk. When a number repeats, move the start past the old one.', time: 'O(n)', space: 'O(n)', room: 300,
      tree: smartTree, play: smart, vars: ['seen', 'start', 'longest', 'i', 'current'], unit: 'blocks', words: { i: 'Position of the penguin: where the stretch ends.' },
      end: 'Both ends only ever move to the right, so every block is visited once.',
      stage: { sign: 'no repeats', birds: { start: { name: 'start', tone: 'right' }, i: { name: 'i', tone: 'left' } }, crates } },
  ],
  tests: {
    cases: [
      ["this room's row", NUMS], ['no number repeats', [1, 2, 3, 4]], ['all numbers are the same', [2, 2, 2]], ['the repeat is from before the stretch', [1, 2, 2, 1]],
      ['the longest stretch is at the end', [1, 1, 2, 3, 4]], ['the longest stretch is at the start', [1, 2, 3, 3, 1]], ['the repeat is far away', [5, 1, 2, 3, 5, 4]],
      ['zeros', [0, 0, 1]], ['negative numbers', [-1, 1, -1, 2]], ['only one block', [7]], ['an empty row', []],
    ],
    random: rand => [row(rand, { from: 0, to: 6, max: 12 })],
    big: [Array.from({ length: 100 }, (_, k) => k)],
  },
});
