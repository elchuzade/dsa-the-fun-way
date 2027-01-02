// "Write it from memory": an empty function the player fills in. It is compared line by line
// with the finished code of the room (engine/check.js). JavaScript, TypeScript and Python also run on
// real inputs (engine/run.js), and then only the results count. Nothing typed leaves the device.

import { h, wording } from './dom.js';
import { check, bodyOf } from './check.js';
import { judge } from './run.js';

const TAB = '    ';

export function createWriter(root, { sfx }) {
  const $ = s => root.querySelector(s);
  const area = $('textarea'), nums = $('.w-nums'), keys = $('.keys'), msg = $('.w-msg');
  const sig = $('.w-sig'), tail = $('.w-tail');
  const checkBtn = $('#w-check'), hintBtn = $('#w-hint');
  let job = null;          // what is being written, see open()
  let marks = new Map();
  let hint = null;         // { want, shown }: the line a hint was given for
  let done = false;
  let turn = 0;            // goes up with every edit and check, so an old result is dropped

  const say = (kind, ...parts) => {
    msg.className = `w-msg ${kind}`;
    msg.replaceChildren(...parts.map(p => (typeof p === 'string' ? h('p', '', wording(p)) : p)));
  };

  function paint() {
    const n = Math.max(area.value.split('\n').length, 1);
    nums.replaceChildren(...Array.from({ length: n }, (_, i) => h('div', marks.get(i) ?? '', String(i + 1))));
    nums.scrollTop = area.scrollTop;
  }

  // Goes through the browser, so its own undo keeps working.
  let busy = false;
  function insert(text) {
    const p = area.selectionStart, before = area.value.slice(lineStart(p), p);
    // A closing brace moves back to the line that opened the block.
    if (text === '}' && p === area.selectionEnd && before.endsWith(TAB) && !before.trim()) area.setSelectionRange(p - 4, p);
    busy = true;
    if (!document.execCommand('insertText', false, text)) {
      area.setRangeText(text, area.selectionStart, area.selectionEnd, 'end');
      area.dispatchEvent(new Event('input'));
    }
    busy = false;
  }
  const lineStart = p => area.value.lastIndexOf('\n', p - 1) + 1;

  function shift(out) {
    const a = area.selectionStart, b = area.selectionEnd, from = lineStart(a);
    if (!out && a === b) { insert(TAB); return; }
    const next = area.value.indexOf('\n', b), to = next < 0 ? area.value.length : next;
    const old = area.value.slice(from, to);
    const text = old.split('\n').map(l => (out ? l.replace(/^( {1,4}|\t)/, '') : TAB + l)).join('\n');
    if (text === old) return;
    area.setSelectionRange(from, to);
    insert(text);
    if (a === b) { const p = Math.max(from, a + text.length - old.length); area.setSelectionRange(p, p); }
    else area.setSelectionRange(from, from + text.length);
  }

  let free = false;        // after Escape, Tab leaves the editor as usual
  area.addEventListener('keydown', e => {
    if (e.isComposing) return;
    const p = area.selectionStart, alone = p === area.selectionEnd;
    if (e.key === 'Escape') { free = true; return; }
    if (e.key === 'Tab' && !free) { e.preventDefault(); shift(e.shiftKey); }
    else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); run(); }
    else if (e.key === 'Backspace' && alone) {
      const before = area.value.slice(lineStart(p), p);
      if (before && !before.trim() && before.length % 4 === 0 && before.endsWith(TAB)) {
        e.preventDefault();
        area.setSelectionRange(p - 4, p);
        document.execCommand('delete') || area.setRangeText('', p - 4, p, 'end');
      }
    }
    if (e.key !== 'Tab') free = false;
  });
  // Not in keydown: phone keyboards do not say which key it was.
  area.addEventListener('beforeinput', e => {
    if (busy || e.isComposing) return;
    if (e.inputType === 'insertLineBreak') {
      e.preventDefault();
      const p = area.selectionStart, line = area.value.slice(lineStart(p), p);
      insert('\n' + line.match(/^\s*/)[0] + (/[:{]\s*$/.test(line) ? TAB : ''));
    } else if (e.inputType === 'insertText' && e.data === '}') {
      e.preventDefault();
      insert('}');
    }
  });

  area.addEventListener('input', () => {
    if (!job) return;
    turn++;
    if (marks.size) { marks = new Map(); hint = null; say('', 'Check again when you are ready.'); }
    if (done) { done = false; buttons(); }
    job.save(area.value);
    paint();
  });
  area.addEventListener('scroll', () => { nums.scrollTop = area.scrollTop; });
  area.addEventListener('focus', () => root.classList.add('typing'));
  area.addEventListener('blur', () => root.classList.remove('typing'));

  const compare = () => check(area.value, job.lines.map(l => l.t), job.L, job.given);

  function describe(p) {
    const n = p.line + 1;
    return {
      wrong: job.runs ? `Line ${n} needs another look.` : `Line ${n} is different from the game's code.`,
      indent: `Line ${n} is right, but its indentation is not.`,
      extra: `Line ${n} is not needed.`,
      missing: n ? `Something is missing after line ${n}.` : 'The first line is missing.',
      unknown: `Line ${n} uses "${p.name}", but you called it "${p.yours}".`,
    }[p.kind];
  }

  // What happened when the code ran, in words.
  function story({ r, objection }) {
    const { runs } = job;
    if (objection) return {
      sort: 'It uses the built-in sort. The question rules that out.',
      slow: `The answers are right, but it is slow: ${r.what ? `in ${r.what} of ${runs.big[0].length} blocks` : runs.long ? `with ${runs.long}` : `in a row of ${runs.big[0].length} blocks`} it looks at a number ${Number.isFinite(r.reads) ? r.reads.toLocaleString('en') : 'far too many'} times. ${r.what ? runs.trap.way : `The ${runs.usual} way`} needs ${r.usual.toLocaleString('en')}.`,
      memory: `The answers are right, but it keeps an extra list. The ${runs.usual} way needs no extra memory.`,
    }[objection];
    const fault = `${/^(Key|Assertion)Error|^\w+$/.test(r.error ?? '') ? r.error : r.error?.replace(/^\w+: /, '').replace(/^Maximum call stack.*/, 'the function calls itself too many times')}${r.line === null || r.line === undefined ? '' : ` (line ${r.line + 1})`}`;
    if (r.syntax) return `It cannot start: ${fault}.`;
    const args = r.i < 0 ? runs.long ?? 'a long row' : runs.inputs[r.i].map((v, k) => `${runs.params[k]} = ${JSON.stringify(v).replace(/,/g, ', ')}`).join(', ');
    const why = runs.why[r.i], score = `${r.passed} of ${runs.inputs.length} tests pass.${r.i > 0 && why ? ` Missed edge case: ${why}.` : ''}`;
    const tell = what => (r.i < 0 ? [`With ${args} ${what}`] : [score, `With ${args} ${what}`]);
    if (r.endless && r.i < 0) return [`The answers are right, but it is far too slow: with ${runs.long ?? `${runs.big[0].length} blocks`} it does not finish.`];
    if (r.endless) return r.i > 0 ? tell('it never stops.') : [`With ${args} it never stops.`];
    if (r.error) return tell(`it stops with an error: ${fault}.`);
    const sorts = runs.shape === 'range';
    if (r.want !== null) return tell(`it ${sorts ? 'leaves' : 'returns'} ${r.got}, not ${r.want}.`);
    const twice = r.got.match(/^[[(](\d+), (\d+)[\])]$/);
    return tell(`it returns ${r.got}${twice && twice[1] === twice[2] ? ', the same block twice' : ''}. It should return ${runs.strict ? 'an empty list' : 'nothing or an empty list'}.`);
  }

  // Compare, and run the code if this language allows it.
  // -> { ok, found, ran, first } or null when the player typed on in the meantime
  async function examine() {
    const mine = ++turn, found = compare();
    let ran = null;
    if (job.runs) {
      checkBtn.disabled = hintBtn.disabled = true;
      const wait = setTimeout(() => { if (mine === turn) say('', 'Running the tests…'); }, 250);
      ran = await judge(bodyOf(area.value, job.L, job.given), found, job.runs);
      clearTimeout(wait);
      checkBtn.disabled = hintBtn.disabled = false;
      if (mine !== turn || !job) return null;
    }
    marks = found.marks;
    let first = found.first;
    if (ran?.ok) for (const k of marks.keys()) marks.set(k, 'ok');
    else if (ran?.culprits) {
      // Only what really breaks it is marked; the other differences are the player's own way.
      for (const p of found.problems) for (const at of p.mine) marks.set(at, ran.culprits.includes(p) ? 'bad' : 'ok');
      first = ran.culprits[0] ?? null;
    }
    paint();
    // The same code as the game's is right, even if this browser could not run it.
    return { ok: ran ? ran.ok || (found.pass && ran.r.syntax) : found.pass, found, ran, first };
  }

  async function run() {
    if (!job || done) return;
    if (!area.value.trim()) { say('', 'Write the first line, then check it. Stuck? Ask for a hint.'); return; }
    const x = await examine();
    if (!x) return;
    const { ok, found, ran, first } = x;
    hint = null;
    if (ok) {
      done = true;
      const n = job.hints;
      sfx.win();
      area.blur();
      say('good', h('h2', '', found.pass ? 'You wrote it from memory' : 'Your code works'),
        ...(ran?.ok ? [`It passes all ${job.runs.inputs.length} tests, ${job.runs.edge - 1} of them edge cases${found.pass ? '' : ', written your own way'}.`] : []),
        n ? `With ${n} ${n === 1 ? 'hint' : 'hints'}. Try it once more without.` : 'No hints. You know this one.');
      job.won(n);
    } else {
      sfx.bad();
      const what = first && !ran?.objection ? [describe(first)] : [];
      if (ran) say('bad', ...what, ...[story(ran)].flat());
      else say('bad', ...what, `${found.right} of ${found.of} steps match. ${job.runs ? 'Your code could not be run here' : `The game cannot run ${job.L.name}`}, so a different solution that works may not match.`);
    }
    buttons();
  }

  // First the idea of the line, then, if asked again, the line itself.
  async function help() {
    if (!job || done) return;
    const x = await examine();
    if (!x) return;
    if (x.ok) { run(); return; }
    const first = x.first ?? x.found.first;
    if (!first) { say('bad', ...[story(x.ran)].flat()); return; }
    const what = describe(first), { want, kind } = first;
    if (want === null || kind === 'indent' || kind === 'unknown') { say('bad', what); return; }
    const line = job.lines[want];
    const again = hint?.want === want && !hint.shown;
    hint = { want, shown: again };
    job.hint();
    say('', what, again ? h('code', '', x.found.inOwnWords(want).trim()) : `It should do this: ${job.explain(line)}`);
    hintBtn.textContent = again ? 'Hint' : 'Show line';
  }

  function buttons() {
    hintBtn.textContent = 'Hint';
    checkBtn.hidden = hintBtn.hidden = done;
    $('#w-again').hidden = $('#w-next').hidden = !done;
  }

  checkBtn.addEventListener('click', run);
  hintBtn.addEventListener('click', help);
  $('#w-again').addEventListener('click', () => {
    area.value = '';
    done = false; marks = new Map(); hint = null;
    job.restart();
    buttons(); paint(); intro();
    area.focus();
  });
  // Keep the phone's keyboard open while using these.
  for (const el of [keys, hintBtn, checkBtn]) el.addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); });
  keys.addEventListener('click', e => {
    const k = e.target.closest('button')?.dataset.key;
    if (!k) return;
    area.focus();
    if (k === 'in' || k === 'out') shift(k === 'out'); else insert(k);
  });

  const intro = () => say('', job.runs ? 'Write the body of the function your own way. Check runs it on real numbers, edge cases included.' : 'Write the body of the function. Your own variable names are fine.');

  return {
    // { lines: render() output, L, given, runs: what judge() needs or false, draft, hints, explain(line), save(text), hint(), restart(), won(hints) }
    open(next) {
      job = next;
      turn++;
      checkBtn.disabled = hintBtn.disabled = false;
      done = false; marks = new Map(); hint = null;
      const { L, given } = job;
      sig.textContent = given.signature + (L.close ? ' {' : '');
      tail.textContent = [given.fallback && TAB + given.fallback, L.close].filter(Boolean).join('\n');
      tail.hidden = !tail.textContent;
      area.value = job.draft;
      const signs = L.close ? ['{', '}', '(', ')', '[', ']', '=', '<', '>', '+', '-', ';', '.', ',', '!', '&', ':', '_'] : [':', '(', ')', '[', ']', '=', '<', '>', '+', '-', '.', ',', '{', '}', '_'];
      keys.replaceChildren(...[['out', '⇤'], ['in', '⇥'], ...signs.map(s => [s, s])].map(([k, t]) => {
        const b = h('button', '', t);
        b.type = 'button';
        b.dataset.key = k;
        if (t !== k) b.setAttribute('aria-label', k === 'in' ? 'Indent' : 'Unindent');
        return b;
      }));
      buttons(); intro(); paint();
      area.scrollTop = 0;
    },
    close() { job = null; turn++; area.blur(); },
  };
}
