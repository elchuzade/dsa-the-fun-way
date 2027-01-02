// Room 13: the floating islands. Count the connected groups (depth-first search on a graph).

import { tapeRoom, P } from '../shared/tape.js';

const LINKS = [[5], [4], [], [5], [1], [0, 3]], N = LINKS.length;
const SPOT = [[-2.5, -.5], [0, -.5], [2.5, -.5], [-2.5, 2.3], [0, 2.3], [-1.25, .9]];
const on = (i, dx = 0) => [SPOT[i][0] + dx, .92, SPOT[i][1]];
const PLATE = [0, 0, 4.2];
function lay(t) {
  SPOT.forEach(([x, z], i) => { t.w.items[`b${i}`] = { v: i, at: [x, 0, z] }; });
  LINKS.forEach((l, i) => l.forEach(j => { if (j < i) t.w.links[`b${i}>b${j}`] = { from: `b${i}`, to: `b${j}`, edge: true }; }));
}
const COLOR = ['left', 'right', 'bad'];
const near = ['in', 'links', 'i'], size = ['size', 'links'];

const bruteTree = [
  P.zeros('g.group', 'group', size, 'One label per island.'),
  P.for('g.init', 'i', 0, size, 'Loop: give every island a label.', [P.put('g.own', ['in', 'group', 'i'], 'i', 'At first each island is its own group.')]),
  P.let('g.changed', 'changed', ['yes'], 'Assume there is something to do.', { ty: 'bool' }),
  P.while('g.while', 'changed', 'Loop: sweep over all islands until nothing changes.', [
    P.put('g.no', 'changed', ['no'], 'Nothing has changed in this sweep yet.'),
    P.for('g.for', 'i', 0, size, 'Loop: visit every island.', [
      P.each('g.each', 'neighbor', near, 'Loop: look at every island it has a bridge to.', [
        P.if('g.if', ['g.less', ['<', ['in', 'group', 'neighbor'], ['in', 'group', 'i']], 'Does the neighbour have a smaller label?', [
          P.put('g.take', ['in', 'group', 'i'], ['in', 'group', 'neighbor'], 'Take that label: they belong together.'),
          P.put('g.yes', 'changed', ['yes'], 'Something changed, so sweep again.')]]),
      ]),
    ]),
  ], { watch: ['changed'] }),
  P.let('g.groups', 'groups', 0, 'No groups counted yet.'),
  P.for('g.count', 'i', 0, size, 'Loop: visit every island once more.', [
    P.if('g.ifc', ['g.same', ['==', ['in', 'group', 'i'], 'i'], 'Does it still have its own label?', [P.inc('g.inc', 'groups', 'Then it stands for one group.')]]),
  ]),
  P.back('g.ret', 'groups', 'Return how many groups there are.'),
];
function brute(t) {
  const { w, v } = t, group = [];
  lay(t);
  w.birds = { i: null };
  const paint = () => { v.group = [...group]; group.forEach((g, i) => { w.items[`b${i}`].tag = `group ${g}`; }); };
  t.tap('b0', 'Islands with a bridge will share one label. Tap island 0 to start.');
  t.run('g.group'); v.group = Array(N).fill(0);
  t.tap('b0', 'Give every island its own label. Tap island 0.');
  for (let i = 0; i < N; i++) { group.push(i); t.run('g.init', 'g.own'); }
  paint();
  t.beat();
  t.run('g.changed'); v.changed = 'true';
  for (let sweep = 0; v.changed === 'true'; sweep++) {
    for (let i = 0; i < N; i++) {
      if (!i) {
        t.tap('b0', sweep ? 'Something changed, so sweep over all islands again. Tap island 0.' : 'Start a sweep over all islands. Tap island 0.');
        t.run('g.while', 'g.no'); v.changed = 'false';
      }
      t.tap(`b${i}`, `${i ? 'Next' : 'First'}, island ${i}. Tap it.`);
      t.run('g.for'); v.i = i; t.n++; w.birds.i = { at: on(i) };
      for (let k = 0; k < N; k++) Object.assign(w.items[`b${k}`], { lit: k === i, ring: LINKS[i].includes(k) ? 'left' : null });
      if (!LINKS[i].length) t.ask('no bridges', null, SPOT[i][0], 2.5, SPOT[i][1]);
      for (const nb of LINKS[i]) {
        t.tap(`b${nb}`, `A bridge leads to island ${nb}. Is its label smaller? Tap it.`);
        const less = group[nb] < group[i];
        t.run('g.each', 'g.less'); v.neighbor = nb;
        t.ask(`${group[nb]} < ${group[i]} ?`, less, SPOT[i][0], 2.5, SPOT[i][1]);
        if (less) { t.beat(); group[i] = group[nb]; paint(); t.run('g.take'); t.beat(); v.changed = 'true'; t.run('g.yes'); }
      }
    }
  }
  t.tap('b0', 'A whole sweep without a change. Tap island 0 to count the islands that kept their own label.');
  t.run('g.groups'); v.groups = 0; w.birds.i = null;
  for (let i = 0; i < N; i++) Object.assign(w.items[`b${i}`], { ring: null, lit: false });
  for (let i = 0; i < N; i++) {
    const own = group[i] === i;
    t.tap(`b${i}`, `Did island ${i} keep its own label? Tap it to check.`);
    v.i = i; w.birds.i = { at: on(i) }; t.run('g.count', 'g.same');
    t.ask(own ? 'its own label' : `label ${group[i]}`, own, SPOT[i][0], 2.5, SPOT[i][1]);
    if (own) { v.groups++; w.items[`b${i}`].glow = true; t.run('g.inc'); }
  }
  t.tap('b0', `${v.groups} islands kept their label. Tap island 0 to return ${v.groups}.`);
  t.run('g.ret');
}

const smartTree = [
  P.zeros('g.seen', 'visited', size, 'No island has been visited yet.', { bool: true }),
  P.let('g.groups', 'groups', 0, 'No groups counted yet.'),
  P.for('g.for', 'i', 0, size, 'Loop: look at every island.', [
    P.if('g.if', ['g.new', ['not', ['in', 'visited', 'i']], 'Has nobody been here yet?', [
      P.inc('g.inc', 'groups', 'Then it is the start of a new group.'),
      P.put('g.mark', ['in', 'visited', 'i'], ['yes'], 'Mark it as visited.'),
      { k: 'g.stack', op: 'decl', type: 'stack', x: 'A stack of islands to walk to.' },
      P.push('g.first', 'i', 'Start with this one.'),
      P.while('g.while', ['filled'], 'Loop: repeat while islands are waiting.', [
        P.pop('g.pop', 'current', 'Walk to the one on top.', { ty: 'slot' }),
        P.each('g.each', 'neighbor', ['in', 'links', 'current'], 'Loop: look across every bridge from here.', [
          P.if('g.ifn', ['g.free', ['not', ['in', 'visited', 'neighbor']], 'Is that island new?', [
            P.put('g.markn', ['in', 'visited', 'neighbor'], ['yes'], 'Mark it, so it is never added twice.'),
            P.push('g.push', 'neighbor', 'Walk there later.')]]),
        ]),
      ]),
    ]]),
  ]),
  P.back('g.ret', 'groups', 'Return how many groups there are.'),
];
function smart(t) {
  const { w, v } = t, seen = Array(N).fill(false);
  lay(t);
  w.birds = { i: null, current: null };
  let stack = [];
  const pile = () => {
    for (const id of Object.keys(w.items)) if (id[0] === 's') delete w.items[id];
    stack.forEach((i, n) => { w.items[`s${i}`] = { v: i, at: [(n - (stack.length - 1) / 2) * .68, .16, PLATE[2]], s: .62, from: `b${i}` }; });
    v.stack = [...stack];
  };
  const mark = i => { seen[i] = true; v.visited = seen.map(x => (x ? 'true' : 'false')).join(', '); Object.assign(w.items[`b${i}`], { glow: true, tag: `group ${v.groups}`, lit: true }); };
  t.tap('b0', 'Walk over every bridge until a group is complete, then look for the next. Tap island 0.');
  t.run('g.seen'); v.visited = seen.join(', ');
  t.beat();
  t.run('g.groups'); v.groups = 0;
  for (let i = 0; i < N; i++) {
    t.tap(`b${i}`, `${i ? 'Next' : 'First'}, island ${i}. Tap it.`);
    t.run('g.for'); v.i = i; w.birds.i = { at: on(i, .3) }; w.birds.current = null;
    t.beat();
    t.run('g.new');
    if (seen[i]) { t.ask('already visited', false, SPOT[i][0], 2.5, SPOT[i][1]); continue; }
    t.ask('new', true, SPOT[i][0], 2.5, SPOT[i][1]);
    t.beat();
    v.groups++; t.run('g.inc'); t.ask(`group ${v.groups}`, true, SPOT[i][0], 2.5, SPOT[i][1]);
    t.beat();
    t.run('g.mark'); mark(i);
    t.beat('stack');
    t.run('g.stack'); v.stack = [];
    t.beat(`b${i}`);
    t.run('g.first'); stack = [i]; pile();
    while (stack.length) {
      const c = stack.at(-1);
      t.tap([`s${c}`, `b${c}`], `Tap the ${c} on the stack to walk to island ${c}.`);
      stack.pop(); t.n++; t.run('g.while', 'g.pop'); pile(); v.current = c; w.birds.current = { at: on(c, c === i ? -.3 : 0) };
      if (!LINKS[c].length) t.ask('no bridges', null, SPOT[c][0], 2.5, SPOT[c][1]);
      for (const nb of LINKS[c]) {
        t.tap(`b${nb}`, `A bridge leads to island ${nb}. Is it new? Tap it.`);
        t.run('g.each', 'g.free'); v.neighbor = nb;
        t.ask(`island ${nb}: ${seen[nb] ? 'visited' : 'new'}`, !seen[nb], SPOT[c][0], 2.5, SPOT[c][1]);
        if (!seen[nb]) { t.beat(); t.run('g.markn'); mark(nb); t.beat(); t.run('g.push'); stack.push(nb); pile(); }
      }
    }
  }
  t.tap(`b${N - 1}`, `Every island is visited. Tap island ${N - 1} to return ${v.groups}.`);
  t.run('g.ret');
}

export default tapeRoom({
  question: 'Some islands are joined by bridges. links[i] lists the islands that island i has a bridge to. Return how many separate groups of islands there are.',
  meta: { fn: ['count', 'groups'], shape: 'own', params: [['links', 'links']], ret: 'int', inputs: { links: LINKS } },
  words: { links: 'For each island, the islands it has a bridge to.', groups: 'How many groups we have found.', visited: 'For each island: have we been there?', stack: 'Islands still to walk to.', current: 'The island we are on.', neighbor: 'An island at the other end of a bridge.', group: 'The label of each island.', changed: 'Did a label change in this sweep?' },
  modes: [
    { id: 'brute', title: 'Brute force', blurb: 'Copy the smaller label across every bridge until nothing changes.', time: 'O(n²)', space: 'O(n)', room: 340,
      tree: bruteTree, play: brute, vars: ['group', 'changed', 'i', 'neighbor', 'groups'], unit: 'visits', words: { i: 'The island we compare.' },
      end: 'A label moves slowly, so a long chain of islands can need a full sweep for every single one.',
      stage: { sign: 'how many?', pitch: 48, birds: { i: { name: 'i', tone: 'left' } } } },
    { id: 'dfs', title: 'Depth-first search', blurb: 'Walk a whole group at once and mark where you have been.', time: 'O(n + bridges)', space: 'O(n)', room: 380,
      tree: smartTree, play: smart, vars: ['visited', 'groups', 'i', 'stack', 'current', 'neighbor'], unit: 'visits', words: { i: 'The island we check.' },
      end: 'Every island is visited once and every bridge is looked at once from each side.',
      stage: { sign: 'how many?', pitch: 50, birds: { i: { name: 'i', tone: 'right' }, current: { name: 'current', tone: 'left' } }, plates: { stack: { name: 'stack', at: PLATE, wide: true } } } },
  ],
  tests: {
    long: 'a chain of 100 islands',
    cases: [
      ["this room's islands", LINKS], ['no bridges at all', [[], [], []]], ['all islands are joined', [[1, 2], [0, 2], [0, 1]]], ['a long chain', [[1], [0, 2], [1, 3], [2]]],
      ['a ring of islands', [[1, 3], [0, 2], [1, 3], [0, 2]]], ['two pairs', [[2], [3], [0], [1]]], ['the last island stands alone', [[1], [0], []]], ['only one island', [[]]], ['no islands', []],
    ],
    random(rand) {
      const n = 1 + rand(8), links = Array.from({ length: n }, () => []);
      for (let k = rand(n + 1); k > 0; k--) { const a = rand(n), b = rand(n); if (a !== b && !links[a].includes(b)) { links[a].push(b); links[b].push(a); } }
      return [links];
    },
    // A chain whose smallest label starts at the far end: one sweep moves it by one island.
    big: [Array.from({ length: 100 }, (_, k) => (k === 0 ? [99] : [k + 1, k - 1].filter(x => x >= 1 && x < 100).concat(k === 99 ? [0] : [])))],
  },
});
