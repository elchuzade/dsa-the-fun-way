// "Write it from memory": an empty function the player fills in, checked line by line
// against the finished code of the room (engine/check.js). Nothing typed leaves the device.

import { h, wording } from './dom.js';
import { check } from './check.js';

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
    if (marks.size) { marks = new Map(); hint = null; say('', 'Check again when you are ready.'); }
    if (done) { done = false; buttons(); }
    job.save(area.value);
    paint();
  });
  area.addEventListener('scroll', () => { nums.scrollTop = area.scrollTop; });
  area.addEventListener('focus', () => root.classList.add('typing'));
  area.addEventListener('blur', () => root.classList.remove('typing'));

  const compare = () => check(area.value, job.lines.map(l => l.t), job.L, job.given);

  function show(r) {
    marks = r.marks;
    paint();
    const n = r.first && r.first.line + 1;
    return !r.first ? '' : {
      wrong: `Line ${n} is not right yet.`,
      indent: `Line ${n} is right, but its indentation is not.`,
      extra: `Line ${n} is not needed.`,
      missing: n ? `Something is missing after line ${n}.` : 'The first line is missing.',
    }[r.first.kind];
  }

  function run() {
    if (!job || done) return;
    if (!area.value.trim()) { say('', 'Write the first line, then check it. Stuck? Ask for a hint.'); return; }
    const r = compare(), what = show(r);
    hint = null;
    if (r.pass) {
      done = true;
      const n = job.hints;
      sfx.win();
      area.blur();
      say('good', h('h2', '', 'You wrote it from memory'), n ? `With ${n} ${n === 1 ? 'hint' : 'hints'}. Try it once more without.` : 'No hints. You know this one.');
      job.won(n);
    } else {
      sfx.bad();
      say('bad', what, `${r.right} of ${r.of} steps match the game's code.`);
    }
    buttons();
  }

  // First the idea of the line, then, if asked again, the line itself.
  function help() {
    if (!job || done) return;
    const r = compare();
    if (r.pass) { run(); return; }
    const what = show(r), { want, kind } = r.first;
    if (want === null || kind === 'indent') { say('bad', what); return; }
    const line = job.lines[want];
    const again = hint?.want === want && !hint.shown;
    hint = { want, shown: again };
    job.hint();
    say('', what, again ? h('code', '', line.t.trim()) : `It should do this: ${job.explain(line)}`);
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

  const intro = () => say('', 'Write the body of the function. Your own variable names are fine.');

  return {
    // { lines: render() output, L, given, draft, hints, explain(line), save(text), hint(), restart(), won(hints) }
    open(next) {
      job = next;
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
    close() { job = null; area.blur(); },
  };
}
