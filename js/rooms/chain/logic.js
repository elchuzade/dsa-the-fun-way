// Room 7: the penguin chain. Reverse a linked list.

import { tapeRoom, P, X, TOP } from '../shared/tape.js';

const NUMS = [4, 7, 2, 9], N = NUMS.length, GAP = 1.75;
const x = i => X(i, N, GAP), at = (i, dx = 0) => [x(i) + dx, i < 0 || i >= N ? 0 : TOP, 0];
const f = (o, name) => ['.', o, name];

const bruteTree = [
  { k: 'l.stack', op: 'decl', type: 'stack', x: 'An empty stack for the numbers.', as: { rust: 'let mut stack: Vec<i32> = Vec::new();' } },
  P.let('l.cur', 'current', 'head', 'Start at the first block.', { ty: 'node', as: { rust: 'let mut current = &head;' } }),
  P.while('l.w1', ['some', 'current'], 'Loop: follow the arrows to the end.', [
    P.push('l.push', f('current', 'value'), 'Put a copy of its number on the stack.', { as: { rust: 'stack.push(node.value);' } }),
    P.put('l.go1', 'current', f('current', 'next'), 'Go to the next block.', { as: { rust: 'current = &node.next;' } }),
  ], { watch: ['current'], as: { rust: 'while let Some(node) = current {' } }),
  P.put('l.back', 'current', 'head', 'Go back to the first block.', { as: { rust: ['let mut head = head;', 'let mut current = head.as_mut();'] } }),
  P.while('l.w2', ['some', 'current'], 'Loop: walk the chain again.', [
    { k: 'l.write', op: 'pop', to: f('current', 'value'), x: 'Take the top number and write it here. The last one comes first.', as: { rust: 'node.value = stack.pop().unwrap();' } },
    P.put('l.go2', 'current', f('current', 'next'), 'Go to the next block.', { as: { rust: 'current = node.next.as_mut();' } }),
  ], { watch: ['current'], as: { rust: 'while let Some(node) = current {' } }),
  P.back('l.ret', 'head', 'Return the first block of the chain.'),
];
const chain = (w, list = NUMS) => list.forEach((v, i) => {
  w.items[`b${i}`] = { v, at: [x(i), 0, 0], ...(i === 0 && { tag: 'head' }) };
  w.links[`b${i}`] = { to: i < N - 1 ? `b${i + 1}` : null };
});
const name = i => (i < N && i >= 0 ? String(NUMS[i]) : 'nothing');
function brute(t) {
  const { w, v } = t, stack = [];
  chain(w);
  w.birds = { current: null };
  t.tap('b0', `Copy the numbers to a stack, then write them back. Tap the ${NUMS[0]}, the head of the chain.`);
  t.run('l.stack'); v.stack = [];
  t.beat();
  t.run('l.cur'); w.birds.current = { at: at(0) }; v.current = NUMS[0]; v.head = NUMS[0];
  for (let i = 0; i < N; i++) {
    t.tap(`b${i}`, `Tap the ${NUMS[i]} to copy it to the stack.`);
    t.run('l.w1', 'l.push'); stack.push(NUMS[i]); v.stack = [...stack]; t.n++;
    w.items[`s${i}`] = { v: NUMS[i], at: [0, .16 + i * .55, 2.7], s: .6, from: `b${i}` };
    t.beat();
    t.run('l.go1'); w.birds.current = { at: at(i + 1) }; v.current = i + 1 < N ? NUMS[i + 1] : 'nothing';
  }
  t.tap('b0', `The end of the chain. Tap the ${NUMS[0]} to go back to the head.`);
  t.run('l.back'); w.birds.current = { at: at(0) }; v.current = NUMS[0];
  for (let i = 0; i < N; i++) {
    const top = stack.length - 1, num = stack[top];
    t.tap([`s${top}`, `b${i}`], `Tap the ${num} on top of the stack to write it here.`);
    t.run('l.w2', 'l.write'); stack.pop(); v.stack = [...stack]; t.n++;
    delete w.items[`s${top}`];
    Object.assign(w.items[`b${i}`], { v: num, glow: true });
    if (!i) v.head = num;
    v.current = num;
    t.beat(`b${i}`);
    t.run('l.go2'); w.birds.current = { at: at(i + 1) }; v.current = i + 1 < N ? NUMS[i + 1] : 'nothing';
  }
  t.tap('b0', 'The numbers are reversed. Tap the head to return it.');
  t.run('l.ret');
}

const smartTree = [
  P.node('nil')('l.prev', 'Nothing comes before the first block.', { name: 'previous', ty: 'node' }),
  P.let('l.cur', 'current', 'head', 'Start at the first block.', { ty: 'node' }),
  P.while('l.while', ['some', 'current'], 'Loop: repeat until the chain ends.', [
    P.fix('l.next', 'following', f('current', 'next'), 'Remember the next block, or the rest of the chain is lost.', { ty: 'node', as: { rust: 'let following = node.next.take();', typescript: 'const following: ListNode | null = current.next;' } }),
    P.put('l.turn', f('current', 'next'), 'previous', 'Turn the arrow around: it now points back.', { as: { rust: 'node.next = previous;' } }),
    P.put('l.step', 'previous', 'current', 'This block is now the one before.', { as: { rust: 'previous = Some(node);' } }),
    P.put('l.go', 'current', 'following', 'Move on to the block we remembered.'),
  ], { watch: ['previous', 'current'], as: { rust: 'while let Some(mut node) = current {' } }),
  P.back('l.ret', 'previous', 'The last block is the new first one. Return it.'),
];
function smart(t) {
  const { w, v } = t;
  chain(w);
  w.birds = { previous: null, current: null, following: null };
  t.tap('b0', `Turn every arrow around. Tap the ${NUMS[0]}, the head of the chain.`);
  t.run('l.prev'); v.previous = 'nothing'; w.birds.previous = { at: at(-1, .55) };
  t.beat();
  t.run('l.cur'); v.current = NUMS[0]; w.birds.current = { at: at(0) };
  const spot = i => at(i, i < 0 ? .55 : i >= N ? -.55 : 0);
  for (let i = 0; i < N; i++) {
    const next = i + 1 < N ? `b${i + 1}` : 'current';
    t.tap(next, i + 1 < N ? `First remember the next block: tap the ${NUMS[i + 1]}.` : 'There is no next block. Tap the current penguin to remember that.');
    t.run('l.while', 'l.next'); v.following = name(i + 1); w.birds.following = { at: spot(i + 1) };
    t.tap(`b${i}`, `Now it is safe to turn the arrow of the ${NUMS[i]}. Tap it.`);
    t.run('l.turn'); t.n++;
    w.links[`b${i}`] = { to: i ? `b${i - 1}` : null, lit: true };
    Object.assign(w.items[`b${i}`], { glow: true });
    t.tap('previous', `Tap the previous penguin to step onto the ${NUMS[i]}.`);
    t.run('l.step'); v.previous = NUMS[i]; w.birds.previous = { at: at(i, -.28) }; w.birds.current = { at: at(i, .28) };
    t.tap('current', i + 1 < N ? `Tap the current penguin to move on to the ${NUMS[i + 1]}.` : 'Tap the current penguin to move on. The chain ends there.');
    t.run('l.go'); v.current = name(i + 1);
    w.birds.previous = { at: at(i) }; w.birds.current = { at: spot(i + 1) }; w.birds.following = null;
  }
  t.tap(`b${N - 1}`, `Every arrow is turned. Tap the ${NUMS[N - 1]}, the new head, to return it.`);
  t.run('l.ret'); w.items[`b${N - 1}`].tag = 'head'; delete w.items.b0.tag;
}

const show = list => list.join(' -> ');
export default tapeRoom({
  question: 'Given the first block of a linked list, reverse the list and return its new first block. Do it without copying the list.',
  meta: { fn: ['reverse', 'list'], shape: 'own', params: [['head', 'node']], ret: 'node', inputs: { head: show(NUMS) } },
  words: { head: 'The first block. Each block has a value and next, an arrow to the block after it.', current: 'The block we are at.', previous: 'The block before it.', following: 'The block after it, kept safe.', stack: 'Copies of the numbers.' },
  modes: [
    { id: 'brute', title: 'Brute force', blurb: 'Copy every number to a stack, then write them back in reverse.', time: 'O(n)', space: 'O(n)', room: 320,
      tree: bruteTree, play: brute, vars: ['stack', 'current'], unit: 'moves',
      end: 'It works, but it walks the chain twice and needs room for a copy of every number.',
      stage: { sign: 'reverse', pitch: 34, birds: { current: { name: 'current', tone: 'left' } }, plates: { stack: { name: 'stack', at: [0, 0, 2.7] } } } },
    { id: 'pointers', title: 'Turn the arrows', blurb: 'One walk. Turn each arrow around as you pass.', time: 'O(n)', space: 'O(1)', room: 270,
      tree: smartTree, play: smart, vars: ['previous', 'current', 'following'], unit: 'arrows',
      end: 'One walk and three names, however long the chain is. Nothing is copied.',
      stage: { sign: 'reverse', pitch: 30, birds: { previous: { name: 'previous', tone: 'right' }, current: { name: 'current', tone: 'left' }, following: { name: 'following', tone: 'right' } } } },
  ],
  tests: {
    cases: [["this room's chain", NUMS], ['two blocks', [1, 2]], ['only one block', [7]], ['an empty chain', []], ['the same number twice', [3, 3, 5]], ['it reads the same both ways', [1, 2, 1]], ['negative numbers and zero', [-2, 0, 4]]],
    random: rand => [Array.from({ length: 1 + rand(8) }, () => rand(30) - 5)],
    big: [Array.from({ length: 100 }, (_, k) => k)],
  },
});
