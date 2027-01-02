// Room 14: the vending machine. Fewest coins (dynamic programming with a table).

import { tapeRoom, P, X, TOP } from '../shared/tape.js';

const COINS = [1, 3, 4], AMOUNT = 6, N = AMOUNT + 1;
const at = i => [X(i, N), TOP, 0];
const fn = ['fewest', 'coins'];
const coinItems = (t, z) => COINS.forEach((v, i) => { t.w.items[`c${i}`] = { v, at: [X(i, COINS.length, 1.3), 0, z], s: .72, coin: true }; });

const bruteTree = [
  P.if('c.if', ['c.zero', ['==', 'amount', 0], 'Is there nothing left to pay?', [P.back('c.none', 0, 'Then no coins are needed.')]]),
  P.let('c.best', 'best', 'amount', 'At worst, pay with coins of 1 only.'),
  P.each('c.each', 'coin', 'coins', 'Loop: try every coin as the first one.', [
    P.if('c.iff', ['c.fits', ['<=', 'coin', 'amount'], 'Is the coin small enough?', [
      P.put('c.min', 'best', ['min', 'best', ['+', ['self', fn, 'coins', ['-', 'amount', 'coin']], 1]], 'Pay it, then ask the same question for the rest.')]]),
  ]),
  P.back('c.ret', 'best', 'Return the fewest coins.'),
];
function brute(t) {
  const { w, v } = t, asked = Array(N).fill(0), name = k => (k === 1 ? '1 coin' : `${k} coins`);
  for (let i = 0; i < N; i++) w.items[`b${i}`] = { v: i, at: [X(i, N), 0, 0] };
  coinItems(t, 2.3);
  w.birds = { amount: null };
  const stand = (a, best) => { v.amount = a; v.best = best; w.crates.best = best; w.birds.amount = { at: at(a) }; for (let k = 0; k < N; k++) Object.assign(w.items[`b${k}`], { ring: k === a ? 'left' : null, lit: k === a }); };
  const light = c => COINS.forEach((x, i) => { w.items[`c${i}`].glow = x === c; });
  const go = (a, want, hint) => {
    t.tap(want, hint);
    asked[a]++; t.n++; light(null);
    w.items[`b${a}`].tag = `${asked[a]}×`;
    stand(a, null); v.coin = null;
    t.run('c.zero');
    if (!a) { t.run('c.none'); t.ask('0 coins', null, X(0, N)); return 0; }
    if (asked[a] > 1) t.ask('asked before!', false, X(a, N));
    let best = a;
    t.run('c.best'); stand(a, best);
    for (const [i, c] of COINS.entries()) {
      if (c > a) { t.run('c.each', 'c.fits'); continue; }
      const rest = go(a - c, `c${i}`, `${a} left to pay. Tap the coin ${c} to try it first.`);
      t.tap('best', `${a - c} needs ${name(rest)}, so ${a} with a ${c} first needs ${rest + 1}. Tap the crate to keep the best.`);
      best = Math.min(best, rest + 1);
      t.run('c.each', 'c.fits', 'c.min'); stand(a, best); v.coin = c; light(c);
      t.ask(`${a} with a ${c} first: ${name(rest + 1)}`, null, X(a, N));
    }
    t.run('c.ret'); light(null);
    return best;
  };
  const best = go(AMOUNT, `b${AMOUNT}`, `Pay ${AMOUNT} with as few coins as possible. Try every coin first, every time. Tap the ${AMOUNT}.`);
  t.tap('best', `Every way is tried. Tap the crate to return ${best}.`);
  t.run('c.ret');
}

const cell = i => ['in', 'fewest', i];
const smartTree = [
  P.zeros('c.table', 'fewest', ['+', 'amount', 1], 'One answer for every amount from 0 up. Paying 0 needs 0 coins.'),
  P.for('c.for', 'total', 1, ['+', 'amount', 1], 'Loop: solve every amount, smallest first.', [
    P.put('c.worst', cell('total'), 'total', 'At worst, pay with coins of 1 only.'),
    P.each('c.each', 'coin', 'coins', 'Loop: try every coin as the last one.', [
      P.if('c.iff', ['c.fits', ['<=', 'coin', 'total'], 'Is the coin small enough?', [
        P.put('c.min', cell('total'), ['min', cell('total'), ['+', cell(['-', 'total', 'coin']), 1]], 'The rest is already solved. Add one coin to it.')]]),
    ]),
  ]),
  P.back('c.ret', cell('amount'), 'Return the answer for the whole amount.'),
];
function smart(t) {
  const { w, v } = t, fewest = Array(N).fill(0);
  for (let i = 0; i < N; i++) w.items[`b${i}`] = { v: i ? '' : 0, at: [X(i, N), 0, 0], tag: `pay ${i}` };
  coinItems(t, 2.3);
  w.birds = { total: null };
  const set = (i, x) => { fewest[i] = x; w.items[`b${i}`].v = x; v.fewest = [...fewest]; };
  const clear = () => { COINS.forEach((_, i) => { w.items[`c${i}`].glow = false; }); for (let i = 0; i < N; i++) w.items[`b${i}`].ring = null; };
  t.tap('b0', 'Solve the small amounts first and keep the answers. Tap the 0: paying nothing needs 0 coins.');
  t.run('c.table'); set(0, 0);
  for (let total = 1; total <= AMOUNT; total++) {
    t.tap(`b${total}`, `${total === 1 ? 'First' : 'Next'} amount: tap the block for ${total}.`);
    clear();
    t.run('c.for'); v.total = total; v.coin = null; w.birds.total = { at: at(total) }; w.items[`b${total}`].ring = 'left';
    t.tap(`b${total}`, `At worst, pay ${total} with coins of 1 only. Tap the block to write down ${total}.`);
    t.run('c.worst'); set(total, total);
    COINS.forEach((c, i) => {
      if (c > total) { t.run('c.each', 'c.fits'); return; }
      t.tap(`c${i}`, `Pay ${total} with a ${c}: the rest is ${total - c}, and that answer is known. Tap the coin ${c}.`);
      clear(); w.items[`b${total}`].ring = 'left'; w.items[`b${total - c}`].ring = 'right'; w.items[`c${i}`].glow = true;
      t.run('c.each', 'c.fits', 'c.min'); v.coin = c; t.n++;
      const now = fewest[total - c] + 1;
      t.ask(`${fewest[total - c]} + 1 = ${now}`, now < fewest[total], X(total, N));
      set(total, Math.min(fewest[total], now));
    });
  }
  t.tap(`b${AMOUNT}`, `The whole table is filled. Tap the last block to return ${fewest[AMOUNT]}.`);
  clear(); t.run('c.ret'); w.items[`b${AMOUNT}`].glow = true;
}

export default tapeRoom({
  question: 'Given the coins you can use and an amount, return the fewest coins that add up to it. You can use each coin as often as you like, and there is always a coin of 1.',
  meta: { fn, shape: 'own', params: [['coins', 'slots'], ['amount', 'slot']], ret: 'count', inputs: { coins: COINS, amount: AMOUNT } },
  words: { coins: 'The coins you can use.', amount: 'How much to pay.', coin: 'The coin we try.', best: 'The fewest coins so far.', fewest: 'The answer for every amount.', total: 'The amount we are solving.' },
  modes: [
    { id: 'brute', title: 'Brute force', blurb: 'Try every coin first, then ask again for the rest.', time: 'O(coins^amount)', space: 'O(amount)', room: 300,
      tree: bruteTree, play: brute, vars: ['best', 'coin'], unit: 'calls',
      end: 'It solves the same small amounts again and again. A slightly bigger amount takes many times longer.',
      stage: { sign: 'pay 6', birds: { amount: { name: 'amount', tone: 'left' } }, crates: { best: { name: 'best', at: [0, 0, 3.9] } } } },
    { id: 'table', title: 'Fill a table', blurb: 'Solve every amount from small to big and reuse the answers (dynamic programming).', time: 'O(amount × coins)', space: 'O(amount)', room: 290,
      tree: smartTree, play: smart, vars: ['fewest', 'total', 'coin'], unit: 'checks',
      end: 'Each amount is solved once. Taking the biggest coin first would pay 4 + 1 + 1, but the table finds 3 + 3.',
      stage: { sign: 'pay 6', birds: { total: { name: 'total', tone: 'left' } } } },
  ],
  tests: {
    long: 'an amount of 90',
    cases: [
      ["this room's amount", COINS, AMOUNT], ['nothing to pay', [1, 2], 0], ['the biggest coin first is wrong', [1, 5, 6], 10], ['one coin is exactly the amount', [1, 7], 7], ['every coin but 1 is too big', [1, 9], 4],
      ['only the coin of 1', [1], 5], ['the coins are not sorted', [5, 1, 2], 9], ['the same coin many times', [1, 4], 12],
    ],
    random: rand => [[1, ...new Set(Array.from({ length: 1 + rand(3) }, () => 2 + rand(7)))], rand(13)],
    big: [[1, 3, 4], 90],
  },
});
