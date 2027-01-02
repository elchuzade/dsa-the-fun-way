// Room 12: the nesting tree. The k-th smallest number in a search tree (in-order walk).

import { tapeRoom, P } from '../shared/tape.js';

const LEVELS = [8, 4, 12, 2, 6, 10, 14], K = 3;
const SPOT = [[0, -.5], [-1.9, 1.05], [1.9, 1.05], [-2.85, 2.6], [-.95, 2.6], [.95, 2.6], [2.85, 2.6]];
const kid = (i, side) => { const k = 2 * i + side; return k < LEVELS.length ? k : null; };
const on = i => [SPOT[i][0], .92, SPOT[i][1]];
const PLATE = [0, 0, 4.5];
const f = (name, o = 'current') => ['.', o, name], d = name => ['dot', 'current', name];
const show = l => `[${l.map(i => LEVELS[i]).join(', ')}]`;

function plant(t) {
  LEVELS.forEach((v, i) => { t.w.items[`b${i}`] = { v, at: [SPOT[i][0], 0, SPOT[i][1]] }; });
  LEVELS.forEach((_, i) => { if (i) t.w.links[`b${i}`] = { to: `b${(i - 1) >> 1}`, edge: true }; });
  t.w.birds = { current: null };
}
// The stack lies on its plate: small copies of the tree blocks, side by side, top on the right.
function pile(t, stack) {
  for (const id of Object.keys(t.w.items)) if (id[0] === 's') delete t.w.items[id];
  stack.forEach((i, n) => { t.w.items[`s${i}`] = { v: LEVELS[i], at: [(n - (stack.length - 1) / 2) * .68, .16, PLATE[2]], s: .62, from: `b${i}` }; });
  t.v.stack = show(stack);
}

const treeList = { of: 'tree', stack: true };
const bruteTree = [
  P.list('t.vals', 'values', 'int', 'A list for all the numbers.'),
  P.node('list')('t.stack', 'A stack of blocks still to visit.', { name: 'stack', ...treeList }),
  P.push('t.root', 'root', 'Start with the root, the block at the top.', { as: { rust: 'stack.push(root.unwrap());', swift: 'stack.append(root!)', kotlin: 'stack.addLast(root!!)' } }),
  P.while('t.while', ['filled'], 'Loop: repeat while blocks are waiting.', [
    P.pop('t.pop', 'current', 'Take the top one.', { ty: 'tree' }),
    P.add('t.add', 'values', d('value'), 'Write down its number.'),
    P.if('t.ifl', ['t.hasl', ['some', d('left')], 'Is there a block on its left?', [P.push('t.pushl', d('left'), 'Visit it later.', { as: { swift: 'stack.append(current.left!)', kotlin: 'stack.addLast(current.left!!)', rust: 'stack.push(left);' } })], { as: { rust: 'if let Some(left) = current.left.as_deref() {' } }]),
    P.if('t.ifr', ['t.hasr', ['some', d('right')], 'Is there a block on its right?', [P.push('t.pushr', d('right'), 'Visit it later.', { as: { swift: 'stack.append(current.right!)', kotlin: 'stack.addLast(current.right!!)', rust: 'stack.push(right);' } })], { as: { rust: 'if let Some(right) = current.right.as_deref() {' } }]),
  ]),
  P.node('sortnums')('t.sort', 'Sort all the numbers.', { list: 'values' }),
  P.back('t.ret', ['li', 'values', ['-', 'k', 1]], 'Return the k-th one. Positions start at 0.'),
];
function brute(t) {
  const { w, v } = t, stack = [0], values = [];
  plant(t);
  t.tap('b0', `Collect every number, then sort them. Tap the ${LEVELS[0]}, the root of the tree.`);
  t.run('t.vals'); v.values = '[]';
  t.beat('stack');
  t.run('t.stack'); pile(t, []);
  t.beat('b0');
  t.run('t.root'); pile(t, stack);
  while (stack.length) {
    const i = stack.at(-1);
    t.tap([`s${i}`, `b${i}`], `Tap the ${LEVELS[i]} on top of the stack to visit it.`);
    stack.pop(); t.run('t.while', 't.pop'); pile(t, stack); v.current = LEVELS[i]; t.n++;
    w.birds.current = { at: on(i) };
    t.beat(`b${i}`);
    values.push(LEVELS[i]); v.values = `[${values.join(', ')}]`; w.items[`b${i}`].glow = true;
    t.run('t.add');
    t.beat();
    const l = kid(i, 1), r = kid(i, 2);
    const look = (k, side, has, push) => {
      t.run(has);
      if (k === null) { t.ask(`nothing ${side}`, false, SPOT[i][0], 2.6, SPOT[i][1]); return; }
      stack.push(k); t.run(push); t.ask(`${LEVELS[k]} waits`, true, SPOT[i][0], 2.6, SPOT[i][1]); pile(t, stack);
    };
    look(l, 'left', 't.hasl', 't.pushl');
    t.beat();
    look(r, 'right', 't.hasr', 't.pushr');
  }
  values.sort((a, b) => a - b);
  t.tap('stack', 'Every number is collected. Tap the plate to sort them.');
  t.run('t.sort'); v.values = `[${values.join(', ')}]`; w.birds.current = null;
  const at = LEVELS.indexOf(values[K - 1]);
  t.ask(values.join(' '), null);
  t.tap(`b${at}`, `Sorted, number ${K} is ${values[K - 1]}. Tap it to return it.`);
  t.run('t.ret');
}

const smartTree = [
  P.node('list')('t.stack', 'A stack of blocks to come back to.', { name: 'stack', ...treeList }),
  P.let('t.cur', 'current', 'root', 'Start at the root, the block at the top.', { ty: 'tree' }),
  P.let('t.count', 'count', 0, 'How many numbers we have passed.'),
  P.while('t.while', ['or', ['some', 'current'], ['filled']], 'Loop: repeat while there is a block to go to or to come back to.', [
    P.while('t.down', ['some', 'current'], 'Loop: go left as far as possible. Smaller numbers are on the left.', [
      P.push('t.push', 'current', 'Come back to this block later.', { as: { swift: 'stack.append(current!)', rust: 'stack.push(node);' } }),
      P.put('t.left', 'current', f('left'), 'Go to the left.', { as: { rust: 'current = node.left.as_deref();' } }),
    ], { as: { rust: 'while let Some(node) = current {' } }),
    P.pop('t.pop', 'current', 'Nothing smaller is left, so the top of the stack is next.', { as: { rust: 'let node = stack.pop().unwrap();' } }),
    P.inc('t.inc', 'count', 'Count it.'),
    P.if('t.if', ['t.hit', ['==', 'count', 'k'], 'Is it the k-th one?', [P.back('t.ret', f('value'), 'Return its number and stop.', { as: { rust: 'return node.value;' } })]]),
    P.put('t.right', 'current', f('right'), 'Then look on its right.', { as: { rust: 'current = node.right.as_deref();' } }),
  ], { watch: ['count'] }),
];
function smart(t) {
  const { w, v } = t, stack = [];
  plant(t);
  let cur = 0;
  t.tap('b0', `Smaller numbers are always on the left. Tap the ${LEVELS[0]}, the root, to start there.`);
  t.run('t.stack'); pile(t, stack);
  t.beat();
  t.run('t.cur'); v.current = LEVELS[0]; w.birds.current = { at: on(0) };
  t.beat();
  t.run('t.count'); v.count = 0;
  for (;;) {
    let first = true;
    while (cur !== null) {
      const l = kid(cur, 1);
      t.tap(`b${cur}`, `Smaller numbers come first, so ${LEVELS[cur]} has to wait. Tap it to put it on the stack.`);
      if (first) t.run('t.while');
      first = false;
      t.run('t.down', 't.push'); stack.push(cur); pile(t, stack); t.n++;
      t.tap(l === null ? `b${cur}` : `b${l}`, l === null ? `Nothing is left of ${LEVELS[cur]}. Tap it to see.` : `Go left for smaller numbers. Tap the ${LEVELS[l]}.`);
      t.run('t.left'); cur = l; v.current = l === null ? 'nothing' : LEVELS[l];
      if (l !== null) w.birds.current = { at: on(l) };
    }
    const top = stack.at(-1);
    t.tap([`s${top}`, `b${top}`], `Nothing smaller is left. Tap the ${LEVELS[top]} on top of the stack: it is next in order.`);
    if (first) t.run('t.while');
    stack.pop(); cur = top; v.current = LEVELS[top]; pile(t, stack); w.birds.current = { at: on(top) };
    t.run('t.pop');
    t.beat(`b${top}`);
    v.count++; t.run('t.inc'); w.items[`b${top}`].glow = true; w.items[`b${top}`].tag = `#${v.count}`; w.items[`b${top}`].lit = true;
    t.beat();
    t.run('t.hit'); t.ask(`number ${v.count}`, v.count === K, SPOT[top][0], 1.9, SPOT[top][1]);
    if (v.count === K) {
      t.tap(`b${top}`, `${LEVELS[top]} is number ${K} in order. Tap it to return it.`);
      t.run('t.ret');
      return;
    }
    const r = kid(top, 2);
    t.tap(r === null ? `b${top}` : `b${r}`, r === null ? `Nothing is right of ${LEVELS[top]}. Tap it to go back to the stack.` : `Next come the numbers right of ${LEVELS[top]}. Tap the ${LEVELS[r]}.`);
    t.run('t.right'); cur = r; v.current = r === null ? 'nothing' : LEVELS[r];
    if (r !== null) w.birds.current = { at: on(r) };
  }
}

const stage = { sign: '3rd smallest', pitch: 50, birds: { current: { name: 'current', tone: 'left' } }, plates: { stack: { name: 'stack', at: PLATE, wide: true } } };
export default tapeRoom({
  question: 'In a search tree, smaller numbers are on the left and bigger ones on the right. Given its root and k, return the k-th smallest number.',
  meta: { fn: ['kth', 'smallest'], shape: 'own', params: [['root', 'tree'], ['k', 'slot']], ret: 'int', inputs: { root: '8 (4 (2, 6), 12 (10, 14))', k: K } },
  words: { root: 'The top block. Each block has a value, a left and a right.', k: 'Which one to find: 1 is the smallest.', current: 'The block we are at.', stack: 'Blocks we still have to come back to.', values: 'All the numbers.', count: 'How many numbers we have passed, in order.' },
  modes: [
    { id: 'brute', title: 'Brute force', blurb: 'Visit every block, collect the numbers, sort them.', time: 'O(n log n)', space: 'O(n)', room: 380,
      tree: bruteTree, play: brute, vars: ['values', 'stack', 'current'], unit: 'visits',
      end: 'It ignores that the tree is already in order, so it visits every block and then sorts.', stage },
    { id: 'walk', title: 'In-order walk', blurb: 'Go left first. The numbers come out sorted, so stop at the k-th.', time: 'O(h + k)', space: 'O(h)', room: 380, 
      meta: { fn: ['kth', 'smallest'], shape: 'own', open: true, params: [['root', 'tree'], ['k', 'slot']], ret: 'int', inputs: { root: '8 (4 (2, 6), 12 (10, 14))', k: K } },
      tree: smartTree, play: smart, vars: ['stack', 'current', 'count'], unit: 'visits',
      end: 'Left, then the block, then right: that visits a search tree in sorted order. h is the height of the tree, and most of it was never touched.', stage },
  ],
  tests: {
    long: 'a tree of 127 blocks',
    cases: [
      ["this room's tree", LEVELS, K], ['k is 1: the smallest', [5, 3, 8, 1], 1], ['k is the last one', [5, 3, 8, 1], 4], ['the root is the answer', [5, 3, 8], 2],
      ['no block has a left side', [1, null, 2, null, 3], 3], ['no block has a right side', [3, 2, null, 1], 2], ['the answer is on the right of a left block', [5, 2, 7, 1, 3], 3],
      ['negative numbers', [0, -3, 4], 1], ['only one block', [7], 1],
    ],
    random(rand) {
      // Random numbers dropped into a search tree one after the other, written level by level.
      const vals = [...new Set(Array.from({ length: 1 + rand(9) }, () => rand(40) - 5))], tree = {};
      for (const v of vals) { let i = 1; while (tree[i] !== undefined) i = 2 * i + (v > tree[i] ? 1 : 0); tree[i] = v; }
      const out = [], queue = [1];
      while (queue.length) { const i = queue.shift(); out.push(tree[i] ?? null); if (tree[i] !== undefined) queue.push(2 * i, 2 * i + 1); }
      while (out.at(-1) === null) out.pop();
      return [out, 1 + rand(vals.length)];
    },
    big: [(() => { const a = []; const put = (i, lo, hi) => { if (lo > hi) return; const m = (lo + hi) >> 1; a[i] = m; put(2 * i + 1, lo, m - 1); put(2 * i + 2, m + 1, hi); }; put(0, 1, 127); return a; })(), 2],
  },
});
