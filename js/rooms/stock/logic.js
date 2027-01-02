// Room 5: the fish market. Buy on one day, sell on a later day (best time to buy and sell stock).

import { tapeRoom, P, X, TOP } from '../shared/tape.js';
import { row } from '../shared/rows.js';

const PRICES = [5, 2, 6, 1, 4, 3], N = PRICES.length;
const price = i => ['in', 'prices', i];
const at = i => [X(i, N), TOP, 0];

const bruteTree = [
  P.let('s.best', 'best', 0, 'The best profit so far. Nothing yet.'),
  P.for('s.i', 'i', 0, ['size', 'prices'], 'Outer loop: try buying on every day.', [
    P.for('s.j', 'j', ['+', 'i', 1], ['size', 'prices'], 'Inner loop: try selling on every later day.', [
      P.if('s.if', ['s.better', ['>', ['-', price('j'), price('i')], 'best'], 'Is this profit the best so far?', [
        P.put('s.set', 'best', ['-', price('j'), price('i')], 'Remember it.')]]),
    ]),
  ]),
  P.back('s.ret', 'best', 'Return the best profit.'),
];
function brute(t) {
  const { w, v } = t;
  t.row(PRICES);
  w.birds = { i: null, j: null };
  t.tap('best', 'Try every pair of days and keep the best profit. Tap the crate: it starts at 0.');
  t.run('s.best'); v.best = w.crates.best = 0;
  for (let i = 0; i < N - 1; i++) {
    t.tap(`b${i}`, i ? `All later days are tried. Now buy on day ${i}: tap the ${PRICES[i]}.` : `Buy on day 0 first. Tap the ${PRICES[0]}.`);
    t.run('s.i'); v.i = i; v.j = null; w.birds.i = { at: at(i) }; w.birds.j = null;
    for (let k = 0; k < N; k++) w.items[`b${k}`].dim = k < i;
    for (let j = i + 1; j < N; j++) {
      const profit = PRICES[j] - PRICES[i], first = j === i + 1;
      t.tap(`b${j}`, first ? `Sell on the day after. Tap the ${PRICES[j]}.` : `Next day. Tap the ${PRICES[j]} to sell there.`);
      v.j = j; w.birds.j = { at: at(j) }; t.n++;
      t.run('s.j').tap(`b${j}`, `Is ${PRICES[j]} - ${PRICES[i]} more than ${v.best}? Tap the ${PRICES[j]} to check.`);
      const yes = profit > v.best;
      t.ask(`${PRICES[j]} - ${PRICES[i]} = ${profit}`, yes, (X(i, N) + X(j, N)) / 2);
      t.run('s.better');
      if (yes) { t.run('s.set'); v.best = w.crates.best = profit; }
    }
  }
  t.tap('best', `Every pair is checked. Tap the crate to return ${v.best}.`);
  t.run('s.ret');
}

const smartTree = [
  P.let('s.cheap', 'cheapest', price(0), 'The cheapest day so far is the first one.'),
  P.let('s.best', 'best', 0, 'The best profit so far. Nothing yet.'),
  P.for('s.i', 'i', 1, ['size', 'prices'], 'Loop: walk through the days once.', [
    P.if('s.if',
      ['s.lower', ['<', price('i'), 'cheapest'], 'Is today cheaper than every day before?', [
        P.put('s.setc', 'cheapest', price('i'), 'Today is the new cheapest day to buy.')]],
      ['s.better', ['>', ['-', price('i'), 'cheapest'], 'best'], 'Is selling today the best profit so far?', [
        P.put('s.set', 'best', ['-', price('i'), 'cheapest'], 'Remember it.')]]),
  ]),
  P.back('s.ret', 'best', 'Return the best profit.'),
];
function smart(t) {
  const { w, v } = t;
  t.row(PRICES);
  w.birds = { i: null };
  t.tap('cheapest', `You only need the cheapest day so far. Tap the cheapest crate to put in the first price, ${PRICES[0]}.`);
  t.run('s.cheap'); v.cheapest = w.crates.cheapest = PRICES[0];
  let low = 0;
  w.items.b0.ring = 'left';
  t.tap('best', 'Nothing is sold yet. Tap the best crate: it starts at 0.');
  t.run('s.best'); v.best = w.crates.best = 0;
  for (let i = 1; i < N; i++) {
    const p = PRICES[i];
    t.tap(`b${i}`, `Next day. Tap the ${p} to look at it.`);
    t.run('s.i'); v.i = i; w.birds.i = { at: at(i) }; t.n++;
    const lower = p < v.cheapest, better = p - v.cheapest > v.best;
    t.tap(`b${i}`, `Is ${p} cheaper than ${v.cheapest}, or is selling now the best profit? Tap the ${p} to check.`);
    t.ask(lower ? `${p} < ${v.cheapest}` : `${p} - ${v.cheapest} = ${p - v.cheapest}`, lower || better, X(i, N));
    t.run('s.lower');
    if (!lower) t.run('s.better');
    if (!lower && !better) continue;
    t.tap(lower ? 'cheapest' : 'best', lower ? `${p} is cheaper than ${v.cheapest}. Tap the cheapest crate to keep it.` : `Sell today for a profit of ${p - v.cheapest}. Tap the best crate to keep it.`);
    if (lower) {
      t.run('s.setc'); v.cheapest = w.crates.cheapest = p;
      w.items[`b${low}`].ring = null; low = i; w.items[`b${i}`].ring = 'left';
    } else { t.run('s.set'); v.best = w.crates.best = p - v.cheapest; }
  }
  t.tap('best', `Every day is seen once. Tap the best crate to return ${v.best}.`);
  t.run('s.ret');
}

const crate = (name, x) => ({ name, at: [x, 0, 2.5] });
export default tapeRoom({
  question: 'Given the price of a fish on each day, buy on one day and sell on a later day. Return the biggest profit you can make, or 0 if there is none.',
  meta: { fn: ['max', 'profit'], shape: 'own', params: [['prices', 'arr']], ret: 'int', inputs: { prices: PRICES } },
  words: { prices: 'The price on each day.', best: 'The biggest profit so far.', cheapest: 'The lowest price so far.' },
  modes: [
    { id: 'brute', title: 'Brute force', blurb: 'Try every day to buy with every later day to sell.', time: 'O(n²)', space: 'O(1)', room: 300,
      tree: bruteTree, play: brute, vars: ['best', 'i', 'j'], unit: 'checks', words: { i: 'The day to buy. Days start at 0.', j: 'The day to sell.' },
      end: 'Every pair of days was tried. Twice as many days means about four times the work.',
      stage: { sign: 'most profit', birds: { i: { name: 'buy i', tone: 'right' }, j: { name: 'sell j', tone: 'left' } }, crates: { best: crate('best', 0) } } },
    { id: 'pass', title: 'One pass', blurb: 'Walk the days once and remember the cheapest one.', time: 'O(n)', space: 'O(1)', room: 300,
      tree: smartTree, play: smart, vars: ['cheapest', 'best', 'i'], unit: 'days', words: { i: 'The day of today. Days start at 0.' },
      end: 'One walk is enough: the best day to buy before today is always the cheapest one so far.',
      stage: { sign: 'most profit', birds: { i: { name: 'i', tone: 'left' } }, crates: { cheapest: crate('cheapest', -1.3), best: crate('best', 1.3) } } },
  ],
  tests: {
    cases: [
      ["this room's row", PRICES], ['the price only falls', [5, 4, 3, 1]], ['the price only rises', [1, 2, 4, 7]],
      ['the cheapest day comes after the best sale', [3, 9, 1, 4]], ['the highest price comes first', [9, 2, 5, 3]],
      ['the cheapest day is the last', [4, 6, 1]], ['all prices are the same', [3, 3, 3]], ['a better pair turns up later', [4, 6, 1, 8]],
      ['only two days', [2, 5]], ['only one day', [7]],
    ],
    random: rand => [row(rand, { from: 1, to: 20 })],
    big: [Array.from({ length: 100 }, (_, k) => 200 - k)],
  },
});
