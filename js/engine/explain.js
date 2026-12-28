// Explains a line of the generated code to someone new to data structures.
//
// The room says what each line is for (explain(state), by line key). This file
// adds what the parts of the line mean, read from the same language-neutral node
// the line was written from, so the parts always match the chosen language.

import { expr } from './codegen.js';

// What each variable holds. A room can override these with words(mode).
const WORDS = {
  i: 'The position of the block the i-penguin stands on. i is short for "index", another word for position. Positions start at 0.',
  j: 'The position of the block the j-penguin stands on: the block being compared with block i.',
  numbers: 'The row of blocks, as a list of numbers. numbers[0] is the first block.',
  target: 'The number on the door that the two blocks must add up to.',
  left: 'The position of the left penguin.',
  right: 'The position of the right penguin.',
  total: 'The sum of the two blocks the penguins stand on.',
  seen: 'The wall of cubbyholes. For every number that came by, it holds the position where it stood.',
  partner: 'The number that would bring the current block up to the target.',
  current: 'The number on the block the penguin stands on.',
  start: 'The position where the part being sorted begins.',
  end: 'The position where the part being sorted ends.',
  pivot: 'The number the other blocks are compared with.',
  split: 'The position of the split-penguin. Everything before it is smaller than the pivot.',
  answer: 'The list of results, one for each block.',
  stack: 'The pile of blocks still waiting for a bigger number, stored as positions.',
  temp: 'Holds one number for a moment, so it is not lost while the other one is copied over it.',
  found: 'True if the wall has a cubby filled for that number.',
};

export const wordsFor = (room, mode) => ({ ...WORDS, ...room.words?.(mode.id) });

const place = x => (x === 0 ? 'the first block' : x === 1 ? 'the second block' : null);

function walk(x, L, words, add) {
  if (typeof x === 'number') return;
  if (typeof x === 'string') {
    if (x !== 'num') add(x, words[x], x);
    else if (L.num === 'current') add('current', words.current, 'current');
    else { add(L.num, words.current); add('i', words.i, 'i'); }
    return;
  }
  const [op, a, b] = x, code = expr(x, L);
  switch (op) {
    case 'len': add(code, 'How many blocks are in the row.'); return;
    case 'at':
      add(code, a[0] === 'top' ? 'The number of the block on top of the stack.' : `The number on ${place(a) ?? `the block at position ${expr(a, L)}`}.`);
      break;
    case 'has': add(code, 'True if that number is already on the wall.'); break;
    case 'get': add(code, 'Looks up the position stored for that number.'); break;
    case 'filled': add(code, 'True while at least one block is on the stack.'); return;
    case 'top': add(code, 'The position stored on top of the stack.'); return;
    case 'and': walk(a, L, words, add); add(L.and, 'Both sides must be true.'); walk(b, L, words, add); return;
    case '==': add('==', 'Asks whether both sides are equal. A single = stores a value instead.'); break;
    case '>=': add('>=', 'Bigger than or equal to.'); break;
    case '-':
      if (a[0] === 'len' && b === 1) add(code, 'The position of the last block. Positions start at 0, so it is one less than the number of blocks.');
      break;
  }
  walk(a, L, words, add);
  if (b !== undefined) walk(b, L, words, add);
}

// The counting part of a loop's first line.
function counting(head, n, L, add) {
  const c = head.match(/^for \(?(.*?); (.*?); (.*?)\)? \{$/);
  if (c) {
    add(c[1], 'Where the count starts.');
    add(c[2], 'Checked before every round. When it is no longer true, the loop ends.');
    add(c[3], 'Adds 1 after every round.');
    return;
  }
  const rest = head.match(/ (?:in|of|:=) (.*)$/)?.[1].replace(L.id === 'kotlin' ? /\) \{$/ : L.paren === false || L.id === 'python' ? /( \{|:)$/ : /\) \{$/, '');
  if (!rest) return;
  if (n.op === 'enum') add(rest, 'Goes through the row and gives each number together with its position.');
  else add(rest, `Counts up one by one from ${expr(n.from, L)} and stops just before ${n.to === undefined ? L.len : expr(n.to, L)}.`);
}

function partsOf(line, L, words) {
  const out = [], n = line.node;
  const add = (code, text, name) => { if (text && !out.some(p => p.code === code)) out.push({ code, text, name }); };
  const go = x => walk(x, L, words, add);
  const word = w => add(w, words[w], w);
  switch (n.op) {
    case 'decl':
      if (n.type) word({ map: 'seen', stack: 'stack', res: 'answer' }[n.type]);
      else { word(n.name); go(n.e); }
      break;
    case 'mapset': word('seen'); go(n.key); go(n.val); break;
    case 'inc': case 'dec':
      add(line.t.trim().replace(/;$/, ''), `Short for: ${n.op === 'inc' ? 'add 1 to' : 'take 1 away from'} ${n.name}.`);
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
      add(L.fnName(n.fn), 'This same function, now used on a smaller part of the row.');
      n.args.forEach(a => {
        if (L.before && a[0] === '-') add(L.before(expr(a[1], L)), `${expr(a[1], L)} minus 1, but never below 0.`);
        go(a);
      });
      break;
    case 'retres': word('answer'); break;
    case 'while':
      if (L.id === 'go') add('for', 'Go has no word "while". A for with only a question repeats as long as the answer is yes.');
      go(n.cond);
      break;
    case 'for': counting(line.t.trim(), n, L, add); word(n.v); go(n.from); go(n.to ?? ['len']); break;
    case 'enum': counting(line.t.trim(), n, L, add); word('i'); go('num'); break;
    default: if (n.cond) go(n.cond);        // a branch of an if
  }
  return out;
}

// line: one entry from render(). texts: the room's explain(state).
// -> { text, parts: [{ code, text, name? }] }
export function explainLine(line, L, texts, words) {
  if (line.k === 'frame.ret') {
    return { text: `${L.name} wants every function to hand something back. This line only runs if the loop ends without finding a pair. It is not something you built.`, parts: [] };
  }
  if (line.end) return { text: `This bracket closes the ${line.end === 'loop' ? 'loop' : '"if"'} above: its indented lines end here.`, parts: [] };
  let text = texts[line.k.split('~')[0]] ?? '';
  if (line.branch > 0) {
    text = line.node.cond
      ? `Only checked if the question above it was answered no. ${text}`
      : 'Runs when none of the questions above was answered yes.';
  }
  return { text, parts: partsOf(line, L, words) };
}

// The lines above the code: the function and what it is given.
export function explainContext(i, inputs, words) {
  const names = Object.keys(inputs);
  if (i === 0) {
    return { text: 'The first line of the function: its name, and in brackets the things it is given to work with.',
      parts: names.map(n => ({ code: n, text: words[n], name: n })) };
  }
  const n = names[i - 1];
  return n
    ? { text: 'The value the function is given in this room.', parts: [{ code: n, text: words[n], name: n }] }
    : { text: 'The way of solving the room that you picked.', parts: [] };
}

export const explainQuestion = () => ({
  text: 'The question an interviewer would ask you. The code below is your answer to it. It is written as a comment: a note for people that the computer skips.',
  parts: [],
});
