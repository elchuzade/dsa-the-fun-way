// Runs JavaScript, TypeScript or Python typed by the player on real inputs, in a worker
// (runner.js) that is stopped when it takes too long. The finished code of the room runs on the same inputs,
// so the two can be compared. Works offline; the code never leaves the device.

export const canRun = L => ['javascript', 'typescript', 'python'].includes(L.id);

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

// ---- the test rows ---------------------------------------------------------

// A room names its edge cases and can make random rows. Random ones are the same every time,
// shortest first, so that a mistake shows up on a row that is easy to follow.
// -> { inputs: [argument lists], why: [what each one tests], edge: how many are not random }
export function rowsOf({ cases, random }, count = 40) {
  let seed = 20270102;
  const rand = n => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor((seed / 2 ** 32) * n); };
  const more = Array.from({ length: count }, () => random(rand)).sort((x, y) => x[0].length - y[0].length);
  return { inputs: [...cases.map(c => c.slice(1)), ...more], why: cases.map(c => c[0]), edge: cases.length };
}

// ---- the worker ----------------------------------------------------------

// job: { lang, code, model, modelName, name, params, types, ret, shape, strict, inputs, big, quick }
// types, ret: what the parameters and the answer are; 'node' and 'tree' are given as plain lists
// trap: optional { what, way, row }, a second long row, and the way that is quick on it
// -> { ok: true, passed, reads, usual, what } | { i, passed, got, want } | { i, passed, error, line, syntax? }
//    | { i, passed, endless: true } | null when it could not be run at all
export function runCode(job, ms = 2500) {
  return new Promise(done => {
    let w, at = {}, timer = 0;
    const end = r => { clearTimeout(timer); w?.terminate(); done(r); };
    try { w = new Worker(new URL('./runner.js', import.meta.url), { type: 'module' }); } catch { end(null); return; }
    w.onerror = e => { e.preventDefault(); end(null); };
    w.onmessage = ({ data }) => {
      if (data.type === 'at') at = data;
      // The clock starts when Python has loaded.
      else if (data.type === 'ready') { clearTimeout(timer); timer = setTimeout(() => end({ passed: 0, ...at, ...(at.first ?? { endless: true }) }), ms); }
      else end(data.broken ? null : data);
    };
    w.postMessage(job);
    timer = setTimeout(() => end(null), 20000);
  });
}

// ---- judging an answer ---------------------------------------------------

const SORT = /\.\s*(sort|toSorted)\s*\(|\bsorted\s*\(/;
const EXTRA = {
  js: /\bnew\s+(Map|Set|Array)\b|=\s*(\{\s*\}|\[\s*\])/,
  python: /\b(dict|set|list|defaultdict|Counter|OrderedDict)\s*\(|=\s*(\{|\[\s*\]|\[[^\]\n]*\bfor\b)/,
};

// What an interviewer would stop you for even though the answers are right.
function objection(code, r, { shape, space, lang, noSort }) {
  if ((noSort || shape === 'range' || shape === 'sort') && SORT.test(code)) return 'sort';
  if (!r.ok) return null;
  if (r.reads > r.usual * 4) return 'slow';
  if (space === 'O(1)' && (EXTRA[lang] ?? EXTRA.js).test(code)) return 'memory';
  return null;
}

// body: the typed function body. found: what check() says about it.
// job: everything runCode needs except the code, plus space, ts and tail (the last line the
// editor shows below the code).
// -> null if it could not run, else { ok, r, objection, culprits: [problems that really break it] }
export async function judge(body, found, { ts, tail, space, ...job }) {
  const bare = job.lang === 'python' ? c => c.replace(/#.*/g, '') : c => c.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
  const clean = c => (ts ? stripTypes(c) : c) + (tail ? `\n${tail}` : '');
  const test = async (text, quick) => {
    const code = clean(text), r = await runCode({ ...job, code, quick }, quick ? 800 : undefined);
    const no = r?.ok || SORT.test(bare(code)) ? objection(bare(code), r, { ...job, space }) : null;
    return r && { ok: !!r.ok && !no, r, objection: no };
  };
  const res = await test(body);
  if (!res) return null;
  // Which of the differences matter? Put everything right except one, and see if it still breaks.
  let culprits = null;
  if (!res.ok && found.problems.length && found.problems.length <= 12) {
    const all = await test(found.repair(() => true), true);
    if (all?.ok) {
      const each = [];
      // A few at a time, to go easy on the phone.
      for (let i = 0; i < found.problems.length; i += 4) each.push(...await Promise.all(found.problems.slice(i, i + 4).map(p => test(found.repair(q => q !== p), true))));
      culprits = found.problems.filter((_, i) => !each[i]?.ok);
    }
  }
  return { ...res, culprits };
}
