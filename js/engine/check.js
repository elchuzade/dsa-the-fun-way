// Compares code typed from memory with the finished code of a room.
//
// It checks that the same steps are there in the same order. It does not run the
// code. Things that make no difference are ignored: spacing, comments, brace
// placement, your own variable names, x += 1 / x++ / x = x + 1, a < b / b > a, and
// "else if" / "if" after a return.

// The variables a player may rename. Parameters are given, so those are fixed.
const LOCALS = ['left', 'right', 'total', 'partner', 'seen', 'current', 'pivot', 'split', 'answer', 'stack', 'temp', 'found', 'i', 'j'];
const WORDS = new Set('if elif else for while in of return break let const var val mut int new and or not func def fn range len true false nil null None True False'.split(' '));

const NO_SEMI = ['python', 'javascript', 'typescript', 'go', 'kotlin', 'swift'];   // ; at the end is optional
const BARE = ['python', 'go', 'rust', 'swift'];                                     // no ( ) needed around a condition
const PLUSPLUS = ['javascript', 'typescript', 'java', 'cpp', 'csharp', 'go', 'kotlin'];
const TOKEN = /[A-Za-z_]\w*|\d+|===|!==|\.\.<|==|!=|<=|>=|&&|\|\||\+\+|--|\+=|-=|:=|->|=>|\.\.|!!|\S/g;

const OPEN = '([{', CLOSE = ')]}';
const depthOf = t => (OPEN.includes(t) ? 1 : CLOSE.includes(t) ? -1 : 0);
const same = (a, b) => a.length === b.length && a.every((t, i) => t === b[i]);

// -> [{ w, at }]: every word of the code and the line it is on.
function tokens(text, L) {
  const out = [];
  text.replace(/[–—]/g, '--').split('\n').forEach((line, at) => {
    const c = line.indexOf(L.comment);
    for (const w of (c >= 0 ? line.slice(0, c) : line).match(TOKEN) ?? []) out.push({ w, at });
  });
  return out;
}

// Both readers return steps: [{ t: [words], at: line, level }]

function readPython(text, L) {
  const out = [], levels = [];
  text.split('\n').forEach((raw, at) => {
    let t = tokens(raw, L).map(x => x.w);
    if (!t.length) return;
    const indent = raw.replace(/\t/g, '    ').search(/\S/);
    while (levels.length && indent < levels.at(-1)) levels.pop();
    if (!levels.length || indent > levels.at(-1)) levels.push(indent);
    const level = levels.length - 1;
    if (['if', 'elif', 'else', 'while', 'for'].includes(t[0])) {
      let d = 0;
      const colon = t.findIndex(w => { d += depthOf(w); return w === ':' && !d; });
      if (colon >= 0 && colon < t.length - 1) {           // if x: return y
        out.push({ t: t.slice(0, colon + 1), at, level });
        out.push({ t: t.slice(colon + 1), at, level: level + 1 });
        return;
      }
    }
    out.push({ t, at, level });
  });
  out.forEach((s, i) => { if (s.t[0] === 'elif' && out[i - 1]?.t[0] === 'return') s.t[0] = 'if'; });
  return out;
}

function readBraces(text, L) {
  const all = tokens(text, L), out = [];
  const bare = BARE.includes(L.id);
  let p = 0;
  const peek = () => all[p]?.w;
  const emit = (t, at) => out.push({ t, at, level: 0 });

  // "if (x)" up to where its block starts
  function head() {
    const t = [all[p].w], at = all[p++].at;
    let d = 0;
    while (p < all.length) {
      if (!d && (peek() === '{' || (bare && all[p].at !== at))) break;
      d += depthOf(peek());
      t.push(all[p++].w);
      if (!bare && !d) break;
    }
    return { t, at };
  }
  // Returns the line its closing brace is on, or null when that is missing.
  function block() {
    if (peek() !== '{') {                                  // one statement, no braces
      if (bare || p >= all.length) return null;
      statement();
      return all[p - 1].at;
    }
    p++;
    while (p < all.length && peek() !== '}') statement();
    return p < all.length ? all[p++].at : null;
  }
  function statement() {
    const first = peek();
    if (first === 'if' || first === 'while' || first === 'for') {
      let { t, at } = head();
      emit([...t, '{'], at);
      let end = block();
      while (first === 'if' && end !== null && peek() === 'else') {
        const returned = out.at(-1).t[0] === 'return';
        at = all[p++].at;
        if (peek() === 'if') {
          const h = head();
          if (returned) { emit(['}'], end); emit([...h.t, '{'], at); } else emit(['}', 'else', ...h.t, '{'], at);
          end = block();
        } else {
          emit(['}', 'else', '{'], at);
          end = block();
          break;
        }
      }
      if (end !== null) emit(['}'], end);
      return;
    }
    const { at } = all[p], t = [];
    let d = 0;
    do {
      const x = all[p++];
      d += depthOf(x.w);
      t.push(x.w);
      if (x.w === ';' && d <= 0) break;
    } while (p < all.length && (d > 0 || (all[p].at === all[p - 1].at && peek() !== '}')));
    emit(t, at);
  }
  while (p < all.length) statement();
  return out;
}

const read = (text, L) => (L.close ? readBraces(text, L) : readPython(text, L));

// Write a step in one agreed way, so equal steps become equal words.
function tidy(t, L) {
  const js = L.id === 'javascript' || L.id === 'typescript';
  t = [...t];
  if (NO_SEMI.includes(L.id) && t.at(-1) === ';') t.pop();
  if (js) t = t.map(w => (w === '===' ? '==' : w === '!==' ? '!=' : w));
  let s = ` ${t.join(' ')} `;
  if (PLUSPLUS.includes(L.id)) {
    if (L.id !== 'go') s = s.replace(/ (\+\+|--) (\w+) /g, (_, op, x) => ` ${x} ${op[0]}= 1 `);
    s = s.replace(/ (\w+) (\+\+|--) /g, (_, x, op) => ` ${x} ${op[0]}= 1 `);
  }
  s = s.replace(/^ (\w+) = \1 ([+-]) (\w+) (;? ?)$/, ' $1 $2= $3 $4');
  if (js) s = s.replace(/ (\w+) \[ \1 \. length - 1 \] /g, ' $1 . at ( - 1 ) ').replace(/ \. length > 0 /g, ' . length ');
  if (L.id === 'python') s = s.replace(/ len \( (\w+) \) > 0 /g, ' $1 ').replace(/ (\w+) \[ len \( \1 \) - 1 \] /g, ' $1 [ - 1 ] ');
  t = s.trim().split(' ');

  const k = t.findIndex(w => ['if', 'elif', 'while'].includes(w));
  if (BARE.includes(L.id) && k >= 0 && t[k + 1] === '(') {      // if (x): is if x:
    let d = 0;
    const end = t.findIndex((w, i) => i > k && (d += depthOf(w)) === 0);
    if (end === t.length - 2) t = [...t.slice(0, k + 1), ...t.slice(k + 2, end), ...t.slice(end + 1)];
  }
  if (k >= 0 || (L.id === 'go' && t[0] === 'for' && !t.includes(';'))) {
    // Turn every comparison the same way round.
    const stop = new Set(['if', 'elif', 'while', 'for', 'and', 'or', '&&', '||', ':', ';', ',']);
    for (let i = 0; i < t.length; i++) {
      if (!['==', '!=', '>', '>='].includes(t[i])) continue;
      let a = i, b = i, d = 0;
      while (a > 0 && !(d === 0 && (stop.has(t[a - 1]) || OPEN.includes(t[a - 1])))) d -= depthOf(t[--a]);
      d = 0;
      while (b < t.length - 1 && !(d === 0 && (stop.has(t[b + 1]) || t[b + 1] === '{' || CLOSE.includes(t[b + 1])))) d += depthOf(t[++b]);
      const l = t.slice(a, i), r = t.slice(i + 1, b + 1);
      if (t[i][0] === '>' || l.join(' ') > r.join(' ')) {
        t.splice(a, b - a + 1, ...r, t[i].replace('>', '<'), ...l);
        i = b;
      }
    }
  }
  // a + b is b + a, when that is all there is
  const eq = t.findIndex(w => w === '=' || w === ':=');
  if (eq > 0 && t.filter(w => w === '+').length === 1 && !t.includes('-')) {
    const plus = t.indexOf('+'), end = t.at(-1) === ';' ? t.length - 1 : t.length;
    const l = t.slice(eq + 1, plus), r = t.slice(plus + 1, end);
    const flat = x => x.reduce((d, w) => d + depthOf(w), 0) === 0;
    if (plus > eq && flat(l) && l.join(' ') > r.join(' ')) t = [...t.slice(0, eq + 1), ...r, '+', ...l, ...t.slice(end)];
  }
  return t;
}

const DECL = /^((let|const|var|val|int|mut|auto) )*\w+ (= |:= |: )|^(Map|Deque|Stack|vector|unordered_map) </;

// Neighbouring "x = ..." lines may come in any order.
function order(steps) {
  const plain = s => DECL.test(s.t.join(' '));
  for (let i = 0; i < steps.length;) {
    let j = i;
    while (j < steps.length && plain(steps[j]) && steps[j].level === steps[i].level) j++;
    if (j - i > 1) steps.splice(i, j - i, ...steps.slice(i, j).sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)));
    i = Math.max(j, i + 1);
  }
  return steps;
}

const keyed = (steps, L) => steps.map(s => { const t = tidy(s.t, L); return { ...s, t, key: `${s.level}|${t.join(' ')}` }; });

// Longest run of steps both have, in order -> [[mine, theirs], ...]
function match(a, b) {
  const n = a.length, m = b.length, c = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) c[i][j] = a[i].key === b[j].key ? c[i + 1][j + 1] + 1 : Math.max(c[i + 1][j], c[i][j + 1]);
  const out = [];
  for (let i = 0, j = 0; i < n && j < m;) {
    if (a[i].key === b[j].key) out.push([i++, j++]);
    else if (c[i + 1][j] >= c[i][j + 1]) i++; else j++;
  }
  return out;
}

function* orders(list, k) {
  if (!k) { yield []; return; }
  for (const x of list) for (const rest of orders(list.filter(y => y !== x), k - 1)) yield [x, ...rest];
}

// "let" where the answer has "const" also works, the other way round does not.
const FIXED = { javascript: 'const', typescript: 'const', swift: 'let', kotlin: 'val' };
function relax(steps, want, L) {
  const keys = new Set(want.map(s => s.key));
  for (const s of steps) {
    if (keys.has(s.key)) continue;
    const tries = [
      s.t.map(w => (w === 'let' || w === 'var' ? FIXED[L.id] ?? w : w)),
      s.t.map(w => (w === 'var' && FIXED[L.id] === 'const' ? 'let' : w)),
      L.id === 'rust' ? s.t.filter(w => w !== 'mut') : s.t,
    ];
    const hit = tries.map(t => ({ t, key: `${s.level}|${t.join(' ')}` })).find(x => keys.has(x.key));
    if (hit) Object.assign(s, hit);
  }
  return steps;
}

// typed: what the player wrote. lines: the finished code, line by line (function body).
// given: { signature, fallback, params } shown around the editor, in case they typed those too.
// -> { pass, right, of, marks: Map(line -> 'ok' | 'bad'), first }
//    first: { kind: 'wrong' | 'missing' | 'extra' | 'indent', line, want }   the first problem;
//    line counts from 0 (for 'missing' it is the line before, or -1); want = index into lines
export function check(typed, lines, L, given) {
  const want = order(keyed(read(lines.join('\n'), L), L));

  const sig = tokens(given.signature, L).map(x => x.w), rows = typed.split('\n');
  const top = rows.findIndex(r => r.trim());
  if (top >= 0 && same(tokens(rows[top].replace(/\{\s*$/, ''), L).map(x => x.w), sig)) {
    // The whole function was typed: drop its first line and closing brace.
    rows[top] = '';
    typed = rows.join('\n');
    if (L.close) typed = typed.replace(/\}\s*$/, '');
  }
  const mine = read(typed, L);
  if (given.fallback && mine.length && same(mine.at(-1).t, tokens(given.fallback, L).map(x => x.w))) mine.pop();

  // Work out which of the player's own names stands for which variable.
  const wanted = new Set(want.flatMap(s => s.t)), used = new Set(mine.flatMap(s => s.t));
  const missing = LOCALS.filter(w => wanted.has(w) && !used.has(w) && !given.params.includes(w));
  const own = [...new Set(mine.flatMap(s => s.t.filter((w, i) => /^[A-Za-z_]\w*$/.test(w) && w !== '_' && !WORDS.has(w) && !wanted.has(w) && s.t[i - 1] !== '.' && s.t[i + 1] !== '(')))];
  const size = Math.min(missing.length, own.length);
  const renames = [{}];
  if (size && own.length <= 5 && missing.length <= 5) {
    for (const names of orders(own, size)) {
      for (const as of size < missing.length ? orders(missing, size) : [missing]) {
        const map = Object.fromEntries(names.map((n, i) => [n, as[i]]));
        renames.push(map);
        if (renames.length > 600) break;
      }
      if (renames.length > 600) break;
    }
  }
  let best = null;
  for (const map of renames) {
    const steps = mine.map(s => ({ ...s, t: s.t.map(w => (Object.hasOwn(map, w) ? map[w] : w)) }));
    const got = order(relax(keyed(steps, L), want, L));
    const pairs = match(got, want);
    if (!best || pairs.length > best.pairs.length) best = { got, pairs };
  }

  const { got, pairs } = best;
  const marks = new Map();
  const ok = new Set(pairs.map(([i]) => i));
  got.forEach((s, i) => { if (!ok.has(i)) marks.set(s.at, 'bad'); else if (!marks.has(s.at)) marks.set(s.at, 'ok'); });

  let first = null, a = 0, b = 0;
  for (const [i, j] of [...pairs, [got.length, want.length]]) {
    if (i > a || j > b) {
      if (i > a && j > b) {
        const indent = got[a].t.join(' ') === want[b].t.join(' ');
        first = { kind: indent ? 'indent' : 'wrong', line: got[a].at, want: want[b].at };
      } else if (i > a) {
        // Too much here. If something is missing further on, this is a mix-up: the next right line belongs here.
        first = pairs.length < want.length && j < want.length ? { kind: 'wrong', line: got[a].at, want: want[j].at } : { kind: 'extra', line: got[a].at, want: null };
      }
      else first = { kind: 'missing', line: a ? Math.max(...got.slice(0, a).map(s => s.at)) : -1, want: want[b].at };
      break;
    }
    a = i + 1; b = j + 1;
  }
  return { pass: !first, right: pairs.length, of: want.length, marks, first };
}
