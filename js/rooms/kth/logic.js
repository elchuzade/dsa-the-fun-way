// Room 10: the podium. The k-th largest number (quickselect).

import { tapeRoom, P, X, TOP } from '../shared/tape.js';
import { row } from '../shared/rows.js';

const NUMS = [6, 2, 9, 4, 7, 3], K = 2, N = NUMS.length;
const at = (i, dx = 0) => [X(i, N) + dx, TOP, 0];
const num = i => ['at', i];

// The row keeps its blocks; order[place] = which block stands there.
function setup(t) {
  t.row(NUMS, { tag: false });
  const order = NUMS.map((_, i) => i), { w, v } = t;
  const lay = () => { order.forEach((id, k) => { Object.assign(w.items[`b${id}`], { at: [X(k, N), 0, 0], tag: String(k) }); }); v.numbers = order.map(id => NUMS[id]); };
  lay();
  return { get: k => NUMS[order[k]], id: k => `b${order[k]}`, item: k => w.items[`b${order[k]}`], swap(a, b) { v.temp = NUMS[order[a]]; [order[a], order[b]] = [order[b], order[a]]; lay(); } };
}

const bruteTree = [
  P.for('k.i', 'i', 0, 'k', 'Outer loop: find the biggest, k times.', [
    P.let('k.big', 'biggest', 'i', 'Take the first block that is left as the biggest.'),
    P.for('k.j', 'j', ['+', 'i', 1], ['size', 'numbers'], 'Inner loop: look at every block after it.', [
      P.if('k.if', ['k.more', ['>', num('j'), num('biggest')], 'Is this one bigger?', [P.put('k.set', 'biggest', 'j', 'Remember its position.')]]),
    ]),
    P.swap('k.swap', 'i', 'biggest', 'Move the biggest one to the front.'),
  ]),
  P.back('k.ret', num(['-', 'k', 1]), 'The last one we moved is the k-th largest. Return it.'),
];
function brute(t) {
  const { w, v } = t, r = setup(t);
  w.birds = { i: { at: at(0) }, j: null };
  for (let i = 0; i < K; i++) {
    t.tap(r.id(i), i ? `Once more, for what is left. Tap the ${r.get(i)}.` : `Move the biggest to the front, ${K} times. Tap the ${r.get(0)} to start.`);
    t.run('k.i'); v.i = i; v.j = null; w.birds.i = { at: at(i) }; w.birds.j = null;
    t.beat();
    t.run('k.big'); v.biggest = i; r.item(i).ring = 'left';
    for (let j = i + 1; j < N; j++) {
      t.tap(r.id(j), `The biggest so far is ${r.get(v.biggest)}. Tap the ${r.get(j)} to compare.`);
      t.run('k.j'); v.j = j; t.n++; w.birds.j = { at: at(j) };
      t.beat();
      const more = r.get(j) > r.get(v.biggest);
      t.ask(`${r.get(j)} > ${r.get(v.biggest)} ?`, more, X(j, N));
      t.run('k.more');
      if (more) { t.run('k.set'); r.item(v.biggest).ring = null; v.biggest = j; r.item(j).ring = 'left'; }
    }
    t.tap(r.id(v.biggest), `${r.get(v.biggest)} is the biggest. Tap it to move it to the front.`);
    t.run('k.swap'); r.item(v.biggest).ring = null; r.item(v.biggest).glow = true; r.swap(i, v.biggest);
  }
  t.tap(r.id(K - 1), `${r.get(K - 1)} is the ${K}nd largest. Tap it to return it.`);
  t.run('k.ret');
}

const smartTree = [
  P.fix('k.goal', 'goal', ['-', ['size', 'numbers'], 'k'], 'Where the answer would stand if the row were sorted.'),
  P.let('k.start', 'start', 0, 'Search the whole row at first.'),
  P.let('k.end', 'end', ['-', ['size', 'numbers'], 1], 'The last position still in play.'),
  P.while('k.while', ['<', 'start', 'end'], 'Loop: repeat until one block is left.', [
    P.fix('k.pick', 'pick', ['rand', 'start', 'end'], 'Pick a random block.'),
    P.swap('k.toend', 'pick', 'end', 'Move it to the end, out of the way.'),
    P.fix('k.pivot', 'pivot', num('end'), 'Its number is the pivot.'),
    P.let('k.split', 'split', 'start', 'Smaller blocks will go here.'),
    P.for('k.for', 'j', 'start', 'end', 'Loop: compare every block with the pivot.', [
      P.if('k.if', ['k.less', ['<', num('j'), 'pivot'], 'Is it smaller than the pivot?', [
        P.swap('k.swap', 'split', 'j', 'Move it to the smaller ones.', { again: true }),
        P.inc('k.inc', 'split', 'One more smaller block.')]]),
    ]),
    P.swap('k.place', 'split', 'end', 'Put the pivot after the smaller ones. Now it stands where it belongs.', { again: true }),
    P.if('k.if1', ['k.hit', ['==', 'split', 'goal'], 'Is that the place we are looking for?', [{ k: 'k.brk', op: 'break', x: 'Then we are done.' }]]),
    P.if('k.if2', ['k.low', ['<', 'split', 'goal'], 'Is the answer further right?', [P.put('k.right', 'start', ['+', 'split', 1], 'Keep only the right side.')]],
      ['k.high', null, 'The answer is further left.', [P.put('k.leftside', 'end', ['-', 'split', 1], 'Keep only the left side.')]]),
  ], { watch: ['start', 'end'] }),
  P.back('k.ret', num('goal'), 'Return the number that stands there.'),
];
const PICKS = [4, 9, 7];        // the "random" blocks, the same every time so undo works
function smart(t) {
  const { w, v } = t, r = setup(t);
  w.birds = { split: null, j: null };
  const dim = () => { for (let k = 0; k < N; k++) r.item(k).dim = k < v.start || k > v.end; };
  const stand = () => { const one = v.split === v.j; w.birds.split = { at: at(v.split, one ? -.27 : 0) }; w.birds.j = v.j === null ? null : { at: at(v.j, one ? .27 : 0) }; };
  t.tap('pivot', `Sorted, the ${K}nd largest would stand at position ${N} - ${K}. Tap the crate to work it out.`);
  t.run('k.goal'); v.goal = N - K;
  t.beat('b0');
  t.run('k.start'); v.start = 0;
  t.beat(`b${N - 1}`);
  t.run('k.end'); v.end = N - 1;
  for (let round = 0; ; round++) {
    t.tap('pivot', round ? 'Only this side is left. Tap the crate to pick a new pivot.' : 'Tap the crate to pick a random pivot.');
    t.run('k.while', 'k.pick'); v.pick = v.numbers.indexOf(PICKS[round]); v.pivot = w.crates.pivot = null;
    const p = PICKS[round], id = r.id(v.pick);
    w.items[id].ring = 'right'; w.birds = { split: null, j: null };
    t.beat(id);
    t.run('k.toend'); r.swap(v.pick, v.end);
    t.beat('pivot');
    t.run('k.pivot'); v.pivot = w.crates.pivot = p;
    t.beat(r.id(v.start));
    t.run('k.split'); v.split = v.start; v.j = null; stand();
    for (let j = v.start; j < v.end; j++) {
      const x = r.get(j), less = x < p;
      t.tap(r.id(j), `Next block. Tap the ${x}.`);
      t.run('k.for'); v.j = j; t.n++; stand();
      t.beat();
      t.ask(`${x} < ${p} ?`, less, X(j, N));
      t.run('k.less');
      if (!less) continue;
      const mine = r.id(j);
      t.tap(mine, `${x} is smaller. Tap it to swap it to the split penguin.`);
      t.run('k.swap'); r.swap(v.split, j);
      t.tap('split', 'One more smaller block. Tap the split penguin to move it on.');
      t.run('k.inc'); v.split++; stand();
    }
    t.tap(id, `Every block is compared. Tap the ${p} to put it at the split.`);
    t.run('k.place'); w.birds.j = null; r.swap(v.split, v.end);
    w.birds.split = { at: at(v.split) };
    t.beat();
    w.items[id].ring = null;
    t.run('k.hit');
    if (v.split === v.goal) { t.run('k.brk'); w.items[id].glow = true; t.ask(`position ${v.goal}`, true, X(v.goal, N)); break; }
    t.ask(`${v.split} = ${v.goal} ?`, false, X(v.split, N));
    const low = v.split < v.goal, keep = low ? v.split + 1 : v.split - 1;
    t.beat();
    t.run('k.low'); if (!low) t.run('k.high');
    t.ask(`${v.split} ${low ? '<' : '>'} ${v.goal}`, null, X(v.split, N));
    t.tap(r.id(keep), `${p} stands at position ${v.split}, and we need ${v.goal}. Tap the ${r.get(keep)} to keep only the ${low ? 'right' : 'left'} side.`);
    t.run(low ? 'k.right' : 'k.leftside'); v[low ? 'start' : 'end'] = keep; dim();
    w.birds.split = null; v.pivot = w.crates.pivot = null;
  }
  t.tap(r.id(v.goal), `The pivot stands at position ${v.goal}. Tap the ${r.get(v.goal)} to return it.`);
  t.run('k.ret');
}

export default tapeRoom({
  question: 'Given a list of numbers and k, return the k-th largest number without sorting the whole list.',
  meta: { fn: ['kth', 'largest'], shape: 'own', params: [['numbers', 'marr'], ['k', 'slot']], ret: 'int', inputs: { numbers: NUMS, k: K } },
  words: { k: 'Which one to find: 1 is the largest.', biggest: 'Position of the biggest block so far.', goal: 'Where the answer stands in a sorted row.', start: 'First position still in play.', end: 'Last position still in play.', split: 'Where the next smaller block goes.' },
  modes: [
    { id: 'brute', title: 'Brute force', blurb: 'Find the biggest, move it away, and repeat k times.', time: 'O(n · k)', space: 'O(1)', room: 250,
      tree: bruteTree, play: brute, vars: ['numbers', 'i', 'biggest', 'j', 'temp'], unit: 'checks', words: { i: 'How many are already found.', j: 'Position of the block we compare.' },
      end: 'Fine for a small k. For the middle of a long row it walks over nearly everything, again and again.',
      stage: { sign: '2nd largest', pitch: 27, birds: { i: { name: 'i', tone: 'right' }, j: { name: 'j', tone: 'left' } } } },
    { id: 'select', title: 'Quickselect', blurb: 'Split around a random pivot like quicksort, but keep only one side.', time: 'O(n)', space: 'O(1)', room: 300,
      tree: smartTree, play: smart, vars: ['numbers', 'goal', 'start', 'end', 'pick', 'pivot', 'split', 'j', 'temp'], unit: 'checks', words: { j: 'Position of the block we compare.' },
      end: 'Each round drops a part of the row, so it is O(n) on average. Unlucky pivots can make it O(n²), which is why the pivot is random.',
      stage: { sign: '2nd largest', birds: { split: { name: 'split', tone: 'right' }, j: { name: 'j', tone: 'left' } }, crates: { pivot: { name: 'pivot', at: [0, 0, 2.5] } } } },
  ],
  tests: {
    noSort: true,
    cases: [
      ["this room's row", NUMS, K], ['k is 1: the largest', [3, 9, 5], 1], ['k is the length: the smallest', [3, 9, 5], 3], ['the same number twice counts twice', [5, 5, 3], 2],
      ['all numbers are the same', [4, 4, 4], 2], ['already sorted', [1, 2, 3, 4], 2], ['sorted backwards', [4, 3, 2, 1], 3], ['negative numbers', [-3, -1, -2], 2],
      ['only one block', [7], 1], ['two blocks', [2, 8], 2],
    ],
    random: rand => { const l = row(rand, { from: -5, to: 20 }); return [l, 1 + rand(l.length)]; },
    big: [Array.from({ length: 100 }, (_, k) => (k * 37) % 101), 50],
  },
});
