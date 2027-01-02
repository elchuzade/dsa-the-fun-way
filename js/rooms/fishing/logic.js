// Room 11: the fishing holes. No two neighbours (house robber, dynamic programming).

import { tapeRoom, P, X } from '../shared/tape.js';
import { row } from '../shared/rows.js';

const FISH = [5, 1, 2, 9], N = FISH.length;
const x = i => X(i, N + 2, 1.15);                                     // two free places after the last hole
const on = (i, dx = 0) => [x(i) + dx, i < N ? .92 : 0, 0];
const lay = t => FISH.forEach((v, i) => { t.w.items[`b${i}`] = { v, at: [x(i), 0, 0], tag: String(i) }; });

const fn = ['most', 'fish'];
const bruteTree = [
  P.if('f.if', ['f.out', ['>=', 'i', ['size', 'fish']], 'Are we past the last hole?', [P.back('f.zero', 0, 'Nothing left to catch.')]]),
  P.fix('f.take', 'take', ['+', ['in', 'fish', 'i'], ['self', fn, 'fish', ['+', 'i', 2]]], 'Fish here, then ask for the best from two holes on.'),
  P.fix('f.skip', 'skip', ['self', fn, 'fish', ['+', 'i', 1]], 'Or skip it, and ask for the best from the next hole.'),
  P.back('f.ret', ['max', 'take', 'skip'], 'Return the better of the two.'),
];
function brute(t) {
  const { w, v } = t, asked = Array(N + 2).fill(0);
  lay(t);
  w.birds = { i: null };
  const go = (i, hint) => {
    t.tap(w.birds.i ? 'i' : 'b0', hint);
    asked[i]++; t.n++; v.i = i; v.take = v.skip = null; w.crates.take = w.crates.skip = null;
    w.birds.i = { at: on(i) };
    FISH.forEach((_, k) => { const it = w.items[`b${k}`]; it.tag = asked[k] ? `asked ${asked[k]}×` : String(k); it.lit = k === i; it.ring = k === i ? 'left' : null; });
    t.run('f.out');
    if (i >= N) { t.run('f.zero'); t.ask('0 fish', null, x(i)); return 0; }
    if (asked[i] > 1) t.ask('asked before!', false, x(i));
    const take = FISH[i] + go(i + 2, `At hole ${i}. If you fish here, you skip hole ${i + 1}. Tap the penguin to ask from ${i + 2} on.`);
    t.tap('take', `${FISH[i]} here and ${take - FISH[i]} from hole ${i + 2} on. Tap the take crate to keep ${take}.`);
    Object.assign(v, { i, take, skip: null }); w.crates.take = take; w.crates.skip = null; w.birds.i = { at: on(i) };
    t.run('f.take');
    const skip = go(i + 1, `Back at hole ${i}: fishing here gives ${take}. Tap the penguin to ask what skipping it gives.`);
    t.tap('skip', `Skipping hole ${i} gives ${skip}. Tap the skip crate to keep it.`);
    Object.assign(v, { i, take, skip }); w.crates.take = take; w.crates.skip = skip; w.birds.i = { at: on(i) };
    FISH.forEach((_, k) => { w.items[`b${k}`].ring = k === i ? 'left' : null; w.items[`b${k}`].lit = k === i; });
    t.run('f.skip');
    t.tap('i', `${take} or ${skip}? Tap the penguin to return the better one.`);
    t.run('f.ret'); t.ask(`best: ${Math.max(take, skip)}`, null, x(i));
    return Math.max(take, skip);
  };
  go(0, `At each hole: fish and skip the next, or move on. Tap the ${FISH[0]} to ask for the best from hole 0 on.`);
}

const smartTree = [
  P.let('f.older', 'older', 0, 'The best catch up to two holes back.'),
  P.let('f.last', 'last', 0, 'The best catch up to the hole before.'),
  P.for('f.for', 'i', 0, ['size', 'fish'], 'Loop: visit each hole once.', [
    P.fix('f.best', 'best', ['max', 'last', ['+', 'older', ['in', 'fish', 'i']]], 'Skip this hole, or fish here on top of the catch from two back?'),
    P.put('f.slide', 'older', 'last', 'Move on: the last one becomes the older one.'),
    P.put('f.keep', 'last', 'best', 'And this one becomes the last.'),
  ]),
  P.back('f.ret', 'last', 'Return the best catch.'),
];
function smart(t) {
  const { w, v } = t;
  lay(t);
  w.birds = { i: null };
  t.tap('older', 'Two numbers are enough to remember. Tap the older crate: it starts at 0.');
  t.run('f.older'); v.older = w.crates.older = 0;
  t.beat('last');
  t.run('f.last'); v.last = w.crates.last = 0;
  for (let i = 0; i < N; i++) {
    t.tap(`b${i}`, `${i ? 'Next' : 'First'} hole. Tap the ${FISH[i]}.`);
    t.run('f.for'); v.i = i; t.n++; w.birds.i = { at: on(i) };
    for (let k = 0; k < N; k++) w.items[`b${k}`].ring = k === i ? 'left' : null;
    t.ask(`skip ${v.last} or fish ${v.older} + ${FISH[i]}`, null, x(i));
    const take = v.older + FISH[i], better = take > v.last;
    t.tap('best', `Skipping gives ${v.last}, fishing gives ${v.older} + ${FISH[i]} = ${take}. Tap the best crate to keep the ${better ? take : v.last}.`);
    t.run('f.best'); v.best = w.crates.best = Math.max(v.last, take);
    if (better) w.items[`b${i}`].glow = true;
    t.beat('older');
    t.run('f.slide'); v.older = w.crates.older = v.last;
    t.beat('last');
    t.run('f.keep'); v.last = w.crates.last = v.best; w.crates.best = null;
    w.items[`b${i}`].glow = false; w.items[`b${i}`].dim = true;
  }
  t.tap('last', `Every hole is decided. Tap the last crate to return ${v.last}.`);
  t.run('f.ret');
}

const inputs = { fish: FISH };
const crate = (name, px) => ({ name, at: [px, 0, 2.5] });
export default tapeRoom({
  question: 'Each fishing hole holds some fish. If you fish at one hole, you cannot fish at its neighbours. Return the most fish you can catch.',
  meta: { fn, shape: 'own', params: [['fish', 'view']], ret: 'int', inputs },
  words: { fish: 'How many fish each hole has.', best: 'The best catch up to this hole.', last: 'The best catch up to the hole before.', older: 'The best catch up to two holes back.', take: 'The catch if we fish here.', skip: 'The catch if we leave this hole.' },
  modes: [
    { id: 'brute', title: 'Brute force', blurb: 'At every hole, try both: fish here or skip it.', time: 'O(2ⁿ)', space: 'O(n)', room: 300,
      meta: { fn, shape: 'own', params: [['fish', 'view'], ['i', 'slot']], ret: 'int', inputs: { ...inputs, i: 0 } },
      tree: bruteTree, play: brute, vars: ['i', 'take', 'skip'], unit: 'calls', words: { i: 'The hole we start from.' },
      end: 'It asks the same question over and over. Every extra hole nearly doubles the work.',
      stage: { sign: 'most fish', birds: { i: { name: 'i', tone: 'left' } }, crates: { take: crate('take', -1.3), skip: crate('skip', 1.3) } } },
    { id: 'dp', title: 'Remember the best', blurb: 'One walk. The last two answers are all you need (dynamic programming).', time: 'O(n)', space: 'O(1)', room: 300,
      tree: smartTree, play: smart, vars: ['older', 'last', 'i', 'best'], unit: 'holes', words: { i: 'The hole the penguin is at.' },
      end: 'This is dynamic programming: solve the small question once, keep the answer, and build the next one on it.',
      stage: { sign: 'most fish', birds: { i: { name: 'i', tone: 'left' } }, crates: { older: crate('older', -2), last: crate('last', 0), best: crate('best', 2) } } },
  ],
  tests: {
    memory: false,
    cases: [
      ["this room's holes", FISH], ['taking every second hole is not enough', [9, 1, 1, 9]], ['skipping two holes in a row is best', [8, 1, 1, 9, 1]], ['all holes are the same', [3, 3, 3, 3]],
      ['the biggest hole is between two good ones', [6, 8, 6]], ['the middle one beats both neighbours', [2, 9, 3]], ['empty holes', [0, 0, 5, 0]], ['two holes', [2, 7]], ['two holes, the first is better', [7, 2]], ['only one hole', [4]], ['no holes', []],
    ],
    random: rand => [row(rand, { from: 0, to: 12 })],
    big: [Array.from({ length: 100 }, (_, k) => 1 + (k * 7) % 10)],
  },
});
