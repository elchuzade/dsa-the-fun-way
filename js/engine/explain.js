// Explains a line of the generated code to someone new to data structures.
//
// The room says what each line is for (explain(state), by line key). This file
// adds what the parts of the line mean, read from the same language-neutral node
// the line was written from, so the parts always match the chosen language.

import { expr } from './codegen.js';

// What each variable holds. A room can override these with words(mode).
const WORDS = {
  i: 'Position of the i-penguin. Positions start at 0.',
  j: 'Position of the j-penguin.',
  numbers: 'The row of blocks.',
  target: 'The number on the door.',
  left: 'Position of the left penguin.',
  right: 'Position of the right penguin.',
  total: 'The two blocks added up.',
  seen: 'The wall: each number and its position.',
  partner: 'The number this block needs to reach the target.',
  current: 'The number on this block.',
  start: 'Where this part begins.',
  end: 'Where this part ends.',
  pick: 'The random position.',
  pivot: 'The number we compare with.',
  split: 'Position of the split-penguin. Smaller blocks go before it.',
  answer: 'The list of results.',
  stack: 'Positions of the waiting blocks.',
  temp: 'Keeps one number safe during the swap.',
  found: 'True if it is on the wall.',
};

export const wordsFor = (room, mode) => ({ ...WORDS, ...room.words?.(mode.id) });

const place = x => (x === 0 ? 'the first block' : 'the second block');

function walk(x, L, words, add) {
  if (typeof x === 'number' || typeof x === 'boolean') return;
  if (typeof x === 'string') {
    if (x !== 'num') add(x, words[x], x);
    else if (L.num === 'current') add('current', words.current, 'current');
    else { add(L.num, words.current); add('i', words.i, 'i'); }
    return;
  }
  const [op, a, b] = x, code = expr(x, L);
  // Names inside a part that is already explained only show when tapped.
  const quiet = (c, text, name) => name && add(c, text, name, true);
  switch (op) {
    case 'len': add(code, 'The number of blocks.'); return;
    case 'at':
      add(code, a[0] === 'top' ? 'The number on the top block.' : a === 0 || a === 1 ? `The number on ${place(a)}.` : `The number at position ${expr(a, L)}.`);
      walk(a, L, words, quiet);
      return;
    case 'get': add(code, 'The position saved for it.'); walk(a, L, words, quiet); return;
    case 'rand':
      add(code, `Any position from ${expr(a, L)} to ${expr(b, L)}, both included.${L.randNote ? ` ${L.randNote}` : ''}`);
      walk(a, L, words, quiet); walk(b, L, words, quiet);
      return;
    case 'filled': add(code, 'Is anything on the stack?'); return;
    case 'top': add(code, 'The position on top of the stack.'); return;
    case 'in': case 'li':
      add(code, `${typeof a === 'string' ? `What ${a} has at` : 'The number at'} position ${expr(b, L)}${Array.isArray(a) ? ' of it' : ''}.`);
      walk(a, L, words, quiet); walk(b, L, words, quiet);
      return;
    case 'size': add(code, `How many ${a} there are.`); walk(a, L, words, quiet); return;
    case '.': case 'dot':
      add(code, { value: 'The number on that block.', next: 'The block its arrow points to.', left: 'The block below it on the left.', right: 'The block below it on the right.' }[b]);
      walk(a, L, words, quiet);
      return;
    case 'self':
      add(`${L.fnName(a)}(${x.slice(2).map(e => expr(e, L)).join(', ')})`, 'This same function, asked a smaller question.');
      x.slice(2).forEach(e => walk(e, L, words, quiet));
      return;
    case 'full': add(code, 'Is anything in it?'); walk(a, L, words, quiet); return;
    case 'bare': add(code, 'Is it still empty?'); walk(a, L, words, quiet); return;
    case 'some': if (code !== expr(a, L)) add(code, 'Is there a block?'); walk(a, L, words, add); return;
    case 'not': case 'yes': case 'no': case 'none': if (a) walk(a, L, words, add); return;
    case 'last': add(code, 'The last one in it.'); walk(a, L, words, quiet); return;
    case 'max': case 'min': add(code, `The ${op === 'max' ? 'bigger' : 'smaller'} of the two.`); walk(a, L, words, add); walk(b, L, words, add); return;
    case 'mid': add(code, 'Halfway between them, rounded down.'); walk(a, L, words, add); walk(b, L, words, add); return;
    case 'or': walk(a, L, words, add); walk(b, L, words, add); return;
    case 'and': walk(a, L, words, add); add(L.and, 'Both sides must be true.'); walk(b, L, words, add); return;
    case '-':
      if (a[0] === 'len' && b === 1) add(code, 'The last position, because positions start at 0.');
      else break;
      return;
  }
  walk(a, L, words, add);
  if (b !== undefined) walk(b, L, words, add);
}

// The counting part of a loop's first line.
function counting(head, n, L, add) {
  const c = head.match(/^for \(?(.*?); (.*?); (.*?)\)? \{$/);
  if (c) {
    add(c[1], 'Start here.');
    add(c[2], 'Repeat while this is true.');
    add(c[3], 'Add 1 after each round.');
    return;
  }
  const rest = head.match(/ (?:in|of|:=) (.*)$/)?.[1].replace(L.id === 'kotlin' ? /\) \{$/ : L.paren === false || L.id === 'python' ? /( \{|:)$/ : /\) \{$/, '');
  if (!rest) return;
  if (n.op === 'each') return;
  if (n.op === 'enum') add(rest, 'Gives each position and its number.');
  else add(rest, `Counts from ${expr(n.from, L)} up to, but not including, ${n.to === undefined ? L.len : expr(n.to, L)}.`);
}

function partsOf(line, L, words) {
  const out = [], n = line.node;
  const add = (code, text, name, quiet = false) => {
    const same = out.find(p => p.code === code);
    if (same) same.quiet &&= quiet;
    else if (text) out.push({ code, text, name, quiet });
  };
  const quietly = x => walk(x, L, words, (c, t, name) => name && add(c, t, name, true));
  const go = x => walk(x, L, words, add);
  const word = w => add(w, words[w], w);
  switch (n.op) {
    case 'decl':
      if (n.type) word({ map: 'seen', stack: 'stack', res: 'answer' }[n.type]);
      else { word(n.name); go(n.e); }
      break;
    case 'mapset': word('seen'); go(n.key); go(n.val); break;
    case 'inc': case 'dec':
      word(n.name);
      break;
    case 'ret': go(n.a); go(n.b); break;
    case 'swap':
      if (/\btemp\b/.test(L.swap('a', 'b', 'a', 'b').join())) word('temp');
      go(['at', n.a]); go(['at', n.b]);
      break;
    case 'set': word('answer'); go(n.i); go(n.e); break;
    case 'push': word('stack'); go(n.e); break;
    case 'popset': word('answer'); word('stack'); go(n.e); break;
    case 'call':
      add(L.fnName(n.fn), 'This same function.');
      n.args.forEach(a => {
        if (L.before && a[0] === '-') add(L.before(expr(a[1], L)), `${expr(a[1], L)} minus 1, never below 0.`);
        go(a);
      });
      break;
    case 'retres': word('answer'); break;
    case 'put': go(n.to); go(n.e); break;
    case 'back': go(n.e); break;
    case 'list': case 'zeros': word(n.name); if (n.size) go(n.size); break;
    case 'nil': word(n.name); break;
    case 'add': go(n.list); go(n.e); break;
    case 'drop': go(n.list); go(n.i); break;
    case 'sortnums': case 'sortpairs': word(n.list); break;
    case 'pop': go(n.to); word('stack'); break;
    case 'each': word(n.v); go(n.list); break;
    case 'while':
      if (L.id === 'go') add('for', 'Go writes while loops with "for".');
      go(n.cond);
      break;
    case 'for': counting(line.t.trim(), n, L, add); word(n.v); quietly(n.from); if (n.to) quietly(n.to); else go(['len']); break;
    case 'enum': counting(line.t.trim(), n, L, add); word('i'); go('num'); break;
    default: if (n.cond) go(n.cond);        // a branch of an if
  }
  // A line that is written differently in this language may not have every part.
  return n.as?.[L.id] ? out.filter(p => line.t.includes(p.code)) : out;
}

// line: one entry from render(). texts: the room's explain(state).
// -> { text, parts: [{ code, text, name?, quiet? }] }   quiet: only shown when tapped
export function explainLine(line, L, texts, words) {
  if (line.k === 'frame.ret') {
    return { text: `Only runs if nothing is found. ${L.name} requires it.`, parts: [] };
  }
  if (line.end) return { text: `End of the ${line.end === 'loop' ? 'loop' : '"if"'}.`, parts: [] };
  let text = texts[line.k.split('~')[0]] ?? '';
  if (line.branch > 0) {
    text = line.node.cond
      ? `If not: ${text[0].toLowerCase()}${text.slice(1)}`
      : texts[`${line.k}.else`] ?? 'Otherwise.';
  }
  const parts = partsOf(line, L, words);
  // Any other variable on the line still answers when tapped.
  for (const w of new Set(line.t.match(/[A-Za-z_]\w*/g))) {
    if (Object.hasOwn(words, w) && !parts.some(p => p.name === w)) parts.push({ code: w, text: words[w], name: w, quiet: true });
  }
  return { text, parts };
}

// The lines above the code: the function and what it is given.
export function explainContext(i, inputs, words) {
  const names = Object.keys(inputs);
  if (i === 0) {
    return { text: 'The function: its name and what it is given.',
      parts: names.map(n => ({ code: n, text: words[n], name: n })) };
  }
  const n = names[i - 1];
  return n
    ? { text: 'The value in this room.', parts: [{ code: n, text: words[n], name: n }] }
    : { text: 'The approach you picked.', parts: [] };
}

export const explainQuestion = () => ({
  text: 'The interview question. The code below answers it.',
  parts: [],
});
