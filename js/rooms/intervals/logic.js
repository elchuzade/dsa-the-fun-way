// Room 9: the overlapping floes. Merge intervals.

import { tapeRoom, P } from '../shared/tape.js';

const LIST = [[5, 7], [1, 3], [2, 4], [9, 10], [6, 8]], N = LIST.length;
const Z = k => -.75 + k * .62;
// A bar on the number line from 1 to 10.
const bar = ([a, b], z, more) => ({ v: `${a}–${b}`, w: (b - a) * .78, at: [((a + b) / 2 - 5.5) * .78, z > 2.5 ? .16 : 0, z], ...more });
const show = l => JSON.stringify(l).replace(/,/g, ', ');
const cell = (i, k) => ['in', ['li', 'intervals', i], k];

const bruteTree = [
  P.let('m.i', 'i', 0, 'Start with the first interval.'),
  P.while('m.w1', ['<', 'i', ['size', 'intervals', true]], 'Outer loop: take every interval in turn.', [
    P.let('m.j', 'j', ['+', 'i', 1], 'Compare it with the ones after it.'),
    P.while('m.w2', ['<', 'j', ['size', 'intervals', true]], 'Inner loop: compare it with each later one.', [
      P.if('m.if', ['m.touch', ['and', ['<=', cell('i', 0), cell('j', 1)], ['<=', cell('j', 0), cell('i', 1)]], 'Do the two overlap?', [
        P.put('m.lo', cell('i', 0), ['min', cell('i', 0), cell('j', 0)], 'Start at the earlier start.'),
        P.put('m.hi', cell('i', 1), ['max', cell('i', 1), cell('j', 1)], 'End at the later end.'),
        { k: 'm.drop', op: 'drop', list: 'intervals', i: 'j', x: 'Remove the one that was swallowed.' },
        P.put('m.again', 'j', ['+', 'i', 1], 'It grew, so compare it with all of them again.'),
      ]], ['m.else', null, 'They do not overlap.', [P.inc('m.nextj', 'j', 'Go to the next one.')]]),
    ], { watch: ['j'] }),
    P.inc('m.nexti', 'i', 'This one is done. Take the next.'),
  ], { watch: ['i'] }),
  P.back('m.ret', 'intervals', 'Return what is left.', { as: { rust: 'return intervals.clone();' } }),
];
function brute(t) {
  const { w, v } = t, list = LIST.map((iv, id) => ({ iv: [...iv], id: `b${id}` }));
  const lay = () => { w.items = Object.fromEntries(list.map((x, k) => [x.id, bar(x.iv, Z(k), { glow: k < (v.i ?? 0), ring: k === v.i ? 'left' : k === v.j ? 'right' : null })])); v.intervals = show(list.map(x => x.iv)); };
  lay();
  t.tap(list[0].id, `Merge the floes that overlap. Tap ${w.items[list[0].id].v} to compare it with all the others.`);
  t.run('m.i'); v.i = 0; lay();
  t.tap(list[1].id, `Compare it with the ones after it. Tap ${w.items[list[1].id].v}.`);
  t.run('m.w1', 'm.j'); v.j = 1; lay();
  for (;;) {
    while (v.j < list.length) {
      const a = list[v.i], b = list[v.j];
      t.tap(b.id, `Does ${w.items[b.id].v} overlap with ${w.items[a.id].v}? Tap it to check.`);
      const touch = a.iv[0] <= b.iv[1] && b.iv[0] <= a.iv[1];
      t.run('m.w2', 'm.touch'); t.n++;
      t.ask(touch ? 'overlap' : 'no overlap', touch);
      t.beat(touch ? a.id : b.id);
      if (touch) {
        t.run('m.lo'); a.iv[0] = Math.min(a.iv[0], b.iv[0]); lay();
        t.beat(a.id);
        t.run('m.hi'); a.iv[1] = Math.max(a.iv[1], b.iv[1]); lay();
        t.beat(b.id);
        t.run('m.drop'); list.splice(v.j, 1); lay();
        t.beat(a.id);
        t.run('m.again'); v.j = v.i + 1;
      } else { v.j++; t.run('m.else', 'm.nextj'); }
      lay();
    }
    const more = v.i + 1 < list.length, done = list[v.i], next = list[v.i + 1] ?? done;
    t.tap(next.id, `${w.items[done.id].v} is done. Tap ${w.items[next.id].v} to ${more ? 'take it next' : 'finish'}.`);
    t.run('m.nexti'); v.i++; v.j = null; lay();
    if (!more) break;
    const after = list[v.i + 1]?.id ?? next.id;
    t.tap(after, list[v.i + 1] ? `Compare it with the ones after it. Tap ${w.items[after].v}.` : `Nothing comes after it. Tap ${w.items[after].v}.`);
    t.run('m.w1', 'm.j'); v.j = v.i + 1; lay();
  }
  t.tap(list[0].id, 'Nothing overlaps any more. Tap the first floe to return them all.');
  t.run('m.ret');
}

const last = k => ['in', ['last', 'answer'], k];
const smartTree = [
  P.node('sortpairs')('m.sort', 'Sort them by where they start.', { list: 'intervals' }),
  P.list('m.ans', 'answer', 'pair', 'An empty list for the merged ones.'),
  P.for('m.for', 'i', 0, ['size', 'intervals', true], 'Loop: visit each interval once.', [
    P.fix('m.start', 'start', cell('i', 0), 'Where this one starts.'),
    P.fix('m.end', 'end', cell('i', 1), 'Where it ends.'),
    P.if('m.if', ['m.gap', ['or', ['bare', 'answer'], ['>', 'start', last(1)]], 'Is it the first one, or does it start after the last one ended?', [
      P.add('m.add', 'answer', ['pair', 'start', 'end'], 'No overlap: add it as a new one.')]],
    ['m.else', null, 'It overlaps with the last one.', [
      P.put('m.grow', last(1), ['max', last(1), 'end'], 'Make the last one longer, if needed.', { as: { rust: ['let last = answer.len() - 1;', 'answer[last][1] = answer[last][1].max(end);'] } })]]),
  ]),
  P.back('m.ret', 'answer', 'Return the merged intervals.'),
];
function smart(t) {
  const { w, v } = t;
  LIST.forEach((iv, k) => { w.items[`b${k}`] = bar(iv, Z(k)); });
  v.intervals = show(LIST);
  t.tap(LIST.map((_, k) => `b${k}`).sort((a, b) => LIST[+a[1]][0] - LIST[+b[1]][0]), 'First sort the floes by where they start. Tap the one that starts first.');
  const order = LIST.map((iv, k) => ({ iv, id: `b${k}` })).sort((a, b) => a.iv[0] - b.iv[0]);
  order.forEach((x, k) => { w.items[x.id] = bar(x.iv, Z(k)); });
  t.run('m.sort'); v.intervals = show(order.map(x => x.iv));
  t.beat('answer');
  t.run('m.ans'); v.answer = '[]';
  const answer = [];
  order.forEach(({ iv: [a, b], id }, i) => {
    t.tap(id, `Tap ${a}–${b}, the next one.`);
    t.run('m.for'); v.i = i; t.n++; w.items[id].ring = 'left';
    t.beat();
    t.run('m.start'); v.start = a;
    t.beat();
    t.run('m.end'); v.end = b;
    t.beat();
    const top = answer.at(-1), gap = !top || a > top.iv[1];
    t.ask(!top ? 'the first one' : gap ? `${a} > ${top.iv[1]}` : `${a} ≤ ${top.iv[1]}`, gap);
    t.run('m.gap');
    t.tap(gap ? id : [top.id, id], gap ? (top ? `It starts after ${top.iv[1]}, so nothing overlaps. Tap ${a}–${b} to add it to the answer.` : `Tap ${a}–${b} again to start the answer with it.`)
      : `It starts at ${a}, before ${top.iv[1]}: they overlap. Tap ${top.iv[0]}–${top.iv[1]} to make it longer.`);
    if (gap) {
      answer.push({ iv: [a, b], id });
      w.items[id] = bar([a, b], 2.9, { glow: true });
      t.run('m.add');
    } else {
      top.iv[1] = Math.max(top.iv[1], b);
      delete w.items[id];
      w.items[top.id] = bar(top.iv, 2.9, { glow: true });
      t.run('m.else', 'm.grow');
    }
    v.answer = show(answer.map(x => x.iv));
  });
  t.tap(answer[0].id, 'All done. Tap the first merged floe to return the answer.');
  t.run('m.ret');
}

export default tapeRoom({
  question: 'Given a list of intervals, each with a start and an end, merge all that overlap and return what is left.',
  meta: { fn: ['merge', 'intervals'], shape: 'own', params: [['intervals', 'pairs']], ret: 'rpairs', inputs: { intervals: LIST } },
  words: { intervals: 'The floes. Each is [start, end].', answer: 'The merged floes.', start: 'Where this floe starts.', end: 'Where this floe ends.', last: 'Position of the last merged floe.' },
  modes: [
    { id: 'brute', title: 'Brute force', blurb: 'Compare every floe with every other one and merge as you go.', time: 'O(n²)', space: 'O(1)', room: 290,
      tree: bruteTree, play: brute, vars: ['intervals', 'i', 'j'], unit: 'checks', words: { i: 'Position of the floe we compare.', j: 'Position of the floe it is compared with.' },
      end: 'Without an order, any two floes could overlap, so all pairs have to be checked.',
      stage: { sign: 'merge', pitch: 46, line: [1, 10, .78] } },
    { id: 'sort', title: 'Sort and sweep', blurb: 'Sort by start. Then each floe only has to look at the last one.', time: 'O(n log n)', space: 'O(n)', room: 320,
      tree: smartTree, play: smart, vars: ['intervals', 'answer', 'i', 'start', 'end'], unit: 'floes', words: { i: 'Position of this floe.' },
      end: 'Once they are sorted, a floe can only overlap with the last one. The sorting takes most of the time.',
      stage: { sign: 'merge', pitch: 46, line: [1, 10, .78], plates: { answer: { name: 'answer', at: [0, 0, 2.9], flat: true } } } },
  ],
  tests: {
    cases: [
      ["this room's floes", LIST], ['nothing overlaps', [[1, 2], [4, 5]]], ['they only touch', [[1, 4], [4, 5]]], ['one is inside another', [[1, 9], [2, 3]]],
      ['one is inside, then another overlaps', [[1, 9], [2, 3], [8, 12]]], ['they are not sorted', [[6, 8], [1, 3], [2, 5]]], ['all become one', [[1, 3], [2, 6], [5, 9]]],
      ['the same one twice', [[2, 4], [2, 4]]], ['negative numbers', [[-5, -1], [-2, 3]]], ['only one', [[1, 5]]], ['none at all', []],
    ],
    random: rand => [Array.from({ length: 1 + rand(7) }, () => { const a = rand(20); return [a, a + 1 + rand(5)]; })],
    big: [Array.from({ length: 100 }, (_, k) => [k * 3, k * 3 + 1])],
  },
});
