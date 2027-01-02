// Room 6: the frozen library. Binary search in a sorted row.

import { tapeRoom, P, X, TOP } from '../shared/tape.js';
import { row } from '../shared/rows.js';

const NUMS = [3, 6, 9, 14, 18, 21, 27], TARGET = 18, N = NUMS.length;
const at = (i, dx = 0) => [X(i, N) + dx, TOP, 0];
const num = i => ['in', 'numbers', i];

const bruteTree = [
  P.for('b.i', 'i', 0, ['size', 'numbers'], 'Loop: look at every block from the left.', [
    P.if('b.if', ['b.same', ['==', num('i'), 'target'], 'Is this the number we want?', [
      P.back('b.ret', 'i', 'Found it. Return its position and stop.', { as: { rust: 'return i as i32;' } })]]),
  ]),
  P.back('b.none', -1, 'Every block was checked and it is not there.', { tail: true }),
];
function brute(t) {
  const { w, v } = t;
  t.row(NUMS);
  w.birds = { i: null };
  for (let i = 0; ; i++) {
    t.tap(`b${i}`, i ? `Not ${TARGET}. Tap the next block.` : `Find ${TARGET}. Check the blocks one by one: tap the first.`);
    t.run('b.i'); v.i = i; w.birds.i = { at: at(i) }; t.n++;
    t.beat();
    const hit = NUMS[i] === TARGET;
    t.ask(`${NUMS[i]} = ${TARGET} ?`, hit, X(i, N));
    t.run('b.same');
    if (hit) { t.run('b.ret'); w.items[`b${i}`].glow = true; return; }
    w.items[`b${i}`].dim = true;
  }
}

const smartTree = [
  P.let('b.left', 'left', 0, 'The part to search starts at the first block.'),
  P.let('b.right', 'right', ['-', ['size', 'numbers'], 1], 'It ends at the last block.', { as: { rust: 'let mut right = numbers.len() as i32 - 1;' } }),
  P.while('b.while', ['<=', 'left', 'right'], 'Loop: repeat while there are blocks left to search.', [
    P.fix('b.mid', 'middle', ['mid', 'left', 'right'], 'Stand on the block in the middle.'),
    P.if('b.if', ['b.same', ['==', num('middle'), 'target'], 'Is it the number we want?', [
      P.back('b.ret', 'middle', 'Found it. Return its position.')], { as: { rust: 'if numbers[middle as usize] == target {' } }]),
    P.if('b.if2', ['b.less', ['<', num('middle'), 'target'], 'Is it too small?', [
      P.put('b.setl', 'left', ['+', 'middle', 1], 'Then the left half is too small as well. Drop it.')], { as: { rust: 'if numbers[middle as usize] < target {' } }],
    ['b.else', null, 'It is too big.', [
      P.put('b.setr', 'right', ['-', 'middle', 1], 'The right half is too big as well. Drop it.')]]),
  ], { watch: ['left', 'right'] }),
  P.back('b.none', -1, 'Nothing is left: the number is not there.', { tail: true }),
];
function smart(t) {
  const { w, v } = t;
  t.row(NUMS);
  w.birds = { left: null, right: null, middle: null };
  t.tap('b0', `The row is sorted, so you can skip most of it. Tap the first block to place left.`);
  t.run('b.left'); v.left = 0; w.birds.left = { at: at(0) };
  t.tap(`b${N - 1}`, 'Tap the last block to place right.');
  t.run('b.right'); v.right = N - 1; w.birds.right = { at: at(N - 1) };
  for (;;) {
    const m = Math.floor((v.left + v.right) / 2), x = NUMS[m];
    t.tap(`b${m}`, `Look in the middle of what is left. Tap the ${x}.`);
    t.run('b.while', 'b.mid'); v.middle = m; t.n++;
    const both = v.left === v.right, l = v.left;
    w.birds.middle = { at: at(m, m === l ? .3 : 0) };
    if (both) w.birds.right = null;
    if (m === l) w.birds.left = { at: at(l, -.3) };
    t.beat();
    const hit = x === TARGET, less = x < TARGET;
    t.ask(hit ? `${x} = ${TARGET}` : `${x} ${less ? '<' : '>'} ${TARGET}`, hit, X(m, N));
    t.run('b.same');
    if (hit) { t.run('b.ret'); w.items[`b${m}`].glow = true; return; }
    t.run('b.less');
    if (!less) t.run('b.else');
    const to = less ? m + 1 : m - 1;
    t.tap(`b${to}`, less ? `${x} is too small, and so is everything before it. Tap the ${NUMS[to]} to move left there.` : `${x} is too big, and so is everything after it. Tap the ${NUMS[to]} to move right there.`);
    t.run(less ? 'b.setl' : 'b.setr'); v[less ? 'left' : 'right'] = to;
    w.birds.middle = null;
    const one = v.left === v.right;
    w.birds.left = { at: at(v.left, one ? -.28 : 0) }; w.birds.right = { at: at(v.right, one ? .28 : 0) };
    for (let k = 0; k < N; k++) w.items[`b${k}`].dim = k < v.left || k > v.right;
  }
}

export default tapeRoom({
  question: 'Given a sorted list of numbers and a target, return the position of the target, or -1 if it is not there. Do better than looking at every number.',
  meta: { fn: ['search'], shape: 'own', params: [['numbers', 'arr'], ['target', 'int']], ret: 'int', inputs: { numbers: NUMS, target: TARGET } },
  words: { target: 'The number to find.', left: 'First position still to search.', right: 'Last position still to search.', middle: 'The position halfway between left and right.' },
  modes: [
    { id: 'brute', title: 'Brute force', blurb: 'Look at every block from the left.', time: 'O(n)', space: 'O(1)', room: 250,
      tree: bruteTree, play: brute, vars: ['i'], unit: 'checks', words: { i: 'Position of the penguin. Positions start at 0.' },
      end: 'It works without the row being sorted. But with a million blocks it can take a million checks.',
      stage: { sign: TARGET, pitch: 27, birds: { i: { name: 'i', tone: 'left' } } } },
    { id: 'binary', title: 'Binary search', blurb: 'Look in the middle and drop half of the row every time.', time: 'O(log n)', space: 'O(1)', room: 250,
      tree: smartTree, play: smart, vars: ['left', 'right', 'middle'], unit: 'checks',
      end: 'Every check throws away half of what is left. A million blocks need only about 20 checks.',
      stage: { sign: TARGET, pitch: 27, birds: { left: { name: 'left', tone: 'left' }, right: { name: 'right', tone: 'right' }, middle: { name: 'middle', tone: 'left' } } } },
  ],
  tests: {
    cases: [
      ["this room's row", NUMS, TARGET], ['the target is the first block', [1, 4, 7, 9], 1], ['the target is the last block', [1, 4, 7, 9], 9],
      ['the target is not there', [1, 4, 7, 9], 5], ['the target is smaller than every block', [3, 5], 1], ['the target is bigger than every block', [3, 5], 8],
      ['only one block, and it is the target', [5], 5], ['only one block, and it is not the target', [5], 6], ['two blocks, the target is second', [2, 6], 6],
      ['negative numbers', [-9, -4, 0, 3], -4], ['an empty row', [], 3],
    ],
    random: rand => { const list = [...new Set(row(rand, { from: -9, to: 30 }))].sort((a, b) => a - b); return [list, rand(3) ? list[rand(list.length)] : rand(40) - 9]; },
    big: [Array.from({ length: 100 }, (_, k) => k * 2), 198],
  },
});
