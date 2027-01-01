// Runs JavaScript or TypeScript typed by the player, on real inputs, in a worker that is
// stopped when it takes too long. The finished code of the room runs on the same inputs,
// so the two can be compared. Works offline; the code never leaves the device.

export const canRun = L => L.id === 'javascript' || L.id === 'typescript';

// ---- TypeScript: take the types out --------------------------------------

const PAIRS = { '<': '>', '[': ']', '{': '}', '(': ')' };

// Where the type that starts at i ends, or -1 if there is none.
function typeEnd(s, i) {
  const space = () => { while (/\s/.test(s[i] ?? '')) i++; };
  const group = () => {
    const open = s[i], close = PAIRS[open];
    let d = 0;
    for (; i < s.length; i++) {
      if (s[i] === open) d++;
      else if (s[i] === close && s[i - 1] !== '=' && !--d) { i++; return true; }
    }
    return false;
  };
  for (;;) {
    space();
    const inputs = s[i] === '(';           // (a: number) => number is one type
    const word = s.slice(i).match(/^(readonly\s+|keyof\s+)?[A-Za-z_$][\w$.]*/);
    if (word) i += word[0].length;
    else if (!'[{('.includes(s[i] ?? ' ') || !group()) return -1;
    if (s[i] === '<' && !group()) return -1;
    while (/^\[\s*\]/.test(s.slice(i))) i = s.indexOf(']', i) + 1;
    const more = s.slice(i).match(/^\s*(\||&(?!&)|=>)/);
    if (!more || (more[1] === '=>' && !inputs) || (more[1] === '|' && s.slice(i).trimStart().startsWith('||'))) return i;
    i += more[0].length;
  }
}

export function stripTypes(code) {
  let s = code.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, m => m.replace(/[^\n]/g, ' '));
  // Each rule finds a spot where a type may follow; `after` says what must come next.
  const cut = (spot, after) => {
    for (let from = 0; ;) {
      spot.lastIndex = from;
      const m = spot.exec(s);
      if (!m) return;
      const at = m.index + m[1].length, end = typeEnd(s, m.index + m[0].length);
      if (end > 0 && after.test(s.slice(end))) { s = s.slice(0, at) + s.slice(end); from = at; } else from = m.index + m[0].length;
    }
  };
  cut(/(\b(?:let|const|var)\s+(?:[\w$]+|\[[^\]]*\]|\{[^}]*\})\s*)!?:/g, /^\s*(=(?!=)|;|,|\n|$|of\b|in\b)/);     // let x: number =
  cut(/(\))\s*:/g, /^\s*(=>|\{)/);                                                                              // (...): number =>
  cut(/([(,]\s*(?:\.\.\.)?[\w$]+)\s*\??\s*:(?=\s*(?:number|string|boolean|any|unknown|Array|Map|Set|Record|\[))/g, /^\s*(,|\)|=(?!=))/);   // (a: number)
  cut(/([\w$)\]}])\s+as\b/g, /^/);                                                                              // x as number
  s = s.replace(/^\s*(?:type|interface)\s+[A-Z]\w*.*$/gm, '');
  // new Map<number, number>()
  for (let from = 0; ;) {
    const m = /\b(?:new\s+[\w$.]+|Array\.from|Array)\s*</g, hit = (m.lastIndex = from, m.exec(s));
    if (!hit) break;
    const at = hit.index + hit[0].length - 1;
    let d = 0, i = at;
    for (; i < s.length; i++) { if (s[i] === '<') d++; else if (s[i] === '>' && !--d) break; }
    if (/^>\s*\(/.test(s.slice(i))) s = s.slice(0, at) + s.slice(i + 1);
    from = at + 1;
  }
  return s.replace(/([\w$)\]])!(?!=)/g, '$1');                                                                   // stack.pop()!
}

// ---- the worker ----------------------------------------------------------

// Runs inside the worker. Inputs are [numbers, ...rest].
function work() {
  const NONE = 'none';
  const show = v => {
    if (v === undefined) return 'nothing';
    try { return JSON.stringify(v, (_, x) => (x instanceof Map || x instanceof Set ? [...x] : Number.isNaN(x) ? 'NaN' : x === undefined ? null : x)).replace(/,/g, ', ').replace(/"NaN"/g, 'NaN'); } catch { return String(v); }
  };
  self.onmessage = ({ data }) => {
    const { code, model, name, params, shape, strict, inputs, big } = data;
    const build = body => new Function(`"use strict";\nfunction ${name}(${params.join(', ')}) {\n${body}\n}\nreturn ${name};`)();
    let fn;
    try { fn = build(code); } catch (e) { postMessage({ type: 'end', error: String(e), syntax: true }); return; }
    const right = build(model);
    // What counts as the answer: the changed list when sorting, otherwise what is returned.
    const answer = (f, args) => {
      const numbers = [...args[0]], out = f(numbers, ...args.slice(1));
      if (shape === 'range' || shape === 'sort') return numbers;
      return out;
    };
    const plain = v => {
      if (shape !== 'pair' && shape !== undefined) return show(v);
      const list = Array.isArray(v) ? v : null;
      if (strict ? list && (!list.length || show(list) === '[-1, -1]') : v === undefined || v === null || (list && (!list.length || show(list) === '[-1, -1]'))) return NONE;
      return list && list.length === 2 ? show([...list].sort((a, b) => a - b)) : show(v);       // either order is fine
    };
    for (let i = 0; i < inputs.length; i++) {
      postMessage({ type: 'at', i });
      const want = answer(right, inputs[i]);
      let got;
      try { got = answer(fn, inputs[i]); } catch (e) { postMessage({ type: 'end', i, error: String(e) }); return; }
      const wanted = want === undefined ? NONE : plain(want);
      if (plain(got) !== wanted) { postMessage({ type: 'end', i, got: show(got), want: wanted === NONE ? null : show(want) }); return; }
    }
    // How often are the numbers looked at in a long row?
    const reads = f => {
      let n = 0;
      const list = new Proxy([...big[0]], { get: (t, k, r) => { if (typeof k === 'string' && k >= '0' && k <= '9999') n++; return Reflect.get(t, k, r); } });
      f(list, ...big.slice(1));
      return n;
    };
    postMessage({ type: 'at', i: -1 });
    try { postMessage({ type: 'end', ok: true, reads: reads(fn), usual: reads(right) }); } catch (e) { postMessage({ type: 'end', i: -1, error: String(e) }); }
  };
}

let source = '';

// job: { code, model, name, params, shape, strict, inputs, big }
// -> { ok: true, reads, usual } | { i, got, want } | { i, error, syntax? } | { i, endless: true }
//    | null when it could not be run at all
export function runCode(job, ms = 1500) {
  return new Promise(done => {
    let w, at = 0, timer = 0;
    const end = r => { clearTimeout(timer); w?.terminate(); done(r); };
    try {
      source ||= URL.createObjectURL(new Blob([`(${work})()`], { type: 'text/javascript' }));
      w = new Worker(source);
    } catch { end(null); return; }
    w.onerror = () => end(null);
    w.onmessage = ({ data }) => { if (data.type === 'at') at = data.i; else end(data); };
    w.postMessage(job);
    timer = setTimeout(() => end({ i: at, endless: true }), ms);
  });
}

// ---- judging an answer ---------------------------------------------------

const SORT = /\.\s*(sort|toSorted)\s*\(/;

// What an interviewer would stop you for even though the answers are right.
function objection(code, r, { shape, space }) {
  if ((shape === 'range' || shape === 'sort') && SORT.test(code)) return 'sort';
  if (!r.ok) return null;
  if (r.reads > r.usual * 4) return 'slow';
  if (space === 'O(1)' && /\bnew\s+(Map|Set|Array)\b|=\s*(\{\s*\}|\[\s*\])/.test(code)) return 'memory';
  return null;
}

// body: the typed function body. found: what check() says about it.
// job: everything runCode needs except the code, plus space, ts and tail (the last line the
// editor shows below the code).
// -> null if it could not run, else { ok, r, objection, culprits: [problems that really break it] }
export async function judge(body, found, { ts, tail, space, ...job }) {
  const clean = c => (ts ? stripTypes(c) : c) + (tail ? `\n${tail}` : '');
  const test = async (text, ms) => {
    const code = clean(text), r = await runCode({ ...job, code }, ms);
    const no = r?.ok || SORT.test(code) ? objection(code, r, { ...job, space }) : null;
    return r && { ok: !!r.ok && !no, r, objection: no };
  };
  const res = await test(body);
  if (!res) return null;
  // Which of the differences matter? Put everything right except one, and see if it still breaks.
  let culprits = null;
  if (!res.ok && found.problems.length && found.problems.length <= 12) {
    const all = await test(found.repair(() => true), 600);
    if (all?.ok) {
      const each = await Promise.all(found.problems.map(p => test(found.repair(q => q !== p), 600)));
      culprits = found.problems.filter((_, i) => !each[i]?.ok);
    }
  }
  return { ...res, culprits };
}
