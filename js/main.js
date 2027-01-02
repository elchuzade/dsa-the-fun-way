// App shell: room list, choosing an approach, moves, undo, saving.
//
// Addresses (see engine/address.js):
//   (nothing)                           all rooms
//   language                            choose the language the projector writes in
//   two-sum-sorted-array                choose an approach for that room
//   two-sum-sorted-array/brute-force    play that room with that approach
//   two-sum-sorted-array/two-pointers/from-memory   write its code, once solved

import { rooms, upcoming } from './rooms/index.js';
import { createProjector } from './engine/projector.js';
import { LANGS, langById, render, signature, contextLines, needsFallback } from './engine/codegen.js';
import { explainLine, explainContext, explainQuestion, wordsFor } from './engine/explain.js';
import { load, save } from './engine/store.js';
import { sfx, setSound, buzz } from './engine/sound.js';
import { h, desk, wording } from './engine/dom.js';
import { createWriter } from './engine/writer.js';
import { canRun, rowsOf } from './engine/run.js';
import { track } from './engine/track.js';
import { here, setAddress, isAt } from './engine/address.js';

const $ = sel => document.querySelector(sel);
const homeEl = $('#home'), pickEl = $('#pick'), langEl = $('#lang'), playEl = $('#play'), writeEl = $('#write'), roomEl = $('#room');
const hintEl = $('#hint'), resultEl = $('#result');
const undoBtn = $('#undo'), restartBtn = $('#restart'), counterEl = $('#counter');
const soundBtn = $('#sound'), langBtn = $('#lang-btn');

const data = load();
const projector = createProjector($('#projector'));
const writer = createWriter(writeEl, { sfx });
let cur = null;               // { room, mode, rec, state, view }
let hintText = '', sayTimer = 0, resultTimer = 0, restartTimer = 0;

const persist = () => save(data);
const lang = () => langById(data.lang);

// Each approach to a room keeps its own moves, so both can be in progress.
function record(room, mode) {
  const r = data.rooms[room.id] ??= {};
  return r[mode.id] ??= { history: [], solved: false, count: null };
}
const metaOf = (room, mode) => mode.meta ?? room.meta;     // an approach may have its own function
const peek = (room, mode) => data.rooms[room.id]?.[mode.id];

function show(el) {
  for (const s of [homeEl, pickEl, langEl, playEl, writeEl]) s.hidden = s !== el;
}

// ---- messages ------------------------------------------------------------

function setHint(text) {
  text = wording(text);
  hintText = text;
  if (!hintEl.classList.contains('warn')) hintEl.textContent = text;
}

function say(text) {
  hintEl.textContent = wording(text);
  hintEl.classList.remove('warn');
  void hintEl.offsetWidth;
  hintEl.classList.add('warn');
  clearTimeout(sayTimer);
  sayTimer = setTimeout(clearSay, 3600);
}

function clearSay() {
  clearTimeout(sayTimer);
  hintEl.classList.remove('warn');
  hintEl.textContent = hintText;
}

// ---- playing a room ------------------------------------------------------

// State is never stored: it is rebuilt by replaying the saved moves.
function replay(room, mode, history) {
  let state = room.initial(mode.id);
  const kept = [];
  for (const a of history) {
    const r = room.apply(state, a);
    if (!r.state) break;
    state = r.state;
    kept.push(a);
  }
  return { state, kept };
}

const countText = (room, state) => {
  const c = room.counter(state);
  return `${c.value} ${c.value === 1 ? c.label.replace(/s$/, '') : c.label}`;
};

let rendering = false;

// What every variable holds at this moment of the act, for the strip under the code.
function showValues(b) {
  const at = {};
  for (const note of Object.values(b?.notes ?? {})) {
    for (const [, name, v] of note.matchAll(/(\w+) = ([^\s,]+)/g)) at[name] = v === '–' ? null : +v;
  }
  projector.values(cur.room.values(b?.pending ? cur.before ?? cur.state : cur.state, at));
}

function refresh(opts = {}, fx = {}) {
  const { room, state, view, rec } = cur;
  cur.beat = null;
  rendering = true;
  view.render(state, fx);
  rendering = false;
  projector.paint(render(room.code(state, cur.beat ?? {}), lang(), metaOf(room, cur.mode)), opts);
  if (cur.beat) projector.mark(cur.beat, opts);
  showValues(cur.beat);
  setHint(room.hint(state));
  counterEl.textContent = countText(room, state);
  undoBtn.disabled = rec.history.length === 0;
  // A move that went the wrong way: the hint asks about it and Undo lights up.
  hintEl.classList.toggle('ask', !!state.warn);
  undoBtn.classList.toggle('ask', !!state.warn);
}

const about = () => ({ room: cur.room.id, approach: cur.mode.id, language: lang().id });

const api = {
  say,
  // What the room is acting out right now: { lit: [line keys], notes: { key: 'i = 1' }, after }
  beat(b) {
    if (!cur) return;
    cur.beat = b;
    if (rendering) return;            // refresh() paints it
    projector.update(render(cur.room.code(cur.state, b), lang(), metaOf(cur.room, cur.mode)));
    projector.mark(b);
    showValues(b);
  },
  act(action) {
    if (!cur) return false;
    const r = cur.room.apply(cur.state, action);
    if (!r.state) {
      if (r.reject) { say(r.reject); sfx.bad(); buzz(30); }
      if (r.flash) projector.flash(r.flash);
      return false;
    }
    clearSay();
    if (!cur.played) { cur.played = true; track('dsa_played', about()); }
    cur.rec.history.push(action);
    const had = cur.state.warn;
    cur.before = cur.state;
    cur.state = r.state;
    const won = cur.room.solved(cur.state);
    if (won) { cur.rec.solved = true; cur.rec.count = countText(cur.room, cur.state); track('dsa_solved', { ...about(), result: cur.rec.count }); }
    persist();
    refresh({}, r.fx || {});
    buzz(8);
    if (won) { sfx.win(); showResult(2300);    // time to see the penguins cheer
      } else if (cur.state.warn && JSON.stringify(cur.state.warn) !== JSON.stringify(had)) sfx.bad(); else sfx.tick();
    return true;
  },
};

let visit = 0;                // so a slow 3D load cannot open a room already left

async function enter(room, mode) {
  leave();
  const mine = ++visit;
  const rec = record(room, mode);
  const { state, kept } = replay(room, mode, rec.history);
  rec.history = kept;
  show(playEl);
  const L = lang();
  const meta = metaOf(room, mode);
  // Size the projector for the finished code, but never squeeze the room.
  const asked = Math.ceil((room.question.length + 3) / 44);     // the question wraps above the code
  playEl.style.setProperty('--lines', asked + mode.lines + (L.close ? mode.braces : 0) + (needsFallback(meta, L) ? 1 : 0));
  playEl.style.setProperty('--room-min', mode.room + 'px');
  const words = wordsFor(room, mode);
  projector.reset({
    words,
    inputs: Object.keys(meta.inputs),
    question: room.question,
    explain: at => (at === 'ask' ? explainQuestion() : typeof at === 'number' ? explainContext(at, meta.inputs, words) : explainLine(at, L, room.explain(cur.state), words)),
    title: signature(meta, L),
    comment: L.comment,
    ctx: [
      signature(meta, L),
      ...contextLines(meta.inputs, L),
      `${L.comment} approach: ${mode.title.toLowerCase()}`,
    ],
  });
  $('#bigo-time').textContent = mode.time;
  $('#bigo-space').textContent = mode.space;
  roomEl.replaceChildren(h('p', 'loading', 'Getting the ice ready…'));
  counterEl.textContent = '';
  setHint('');
  undoBtn.disabled = true;
  let view;
  try {
    const { mount } = await room.view();
    if (mine !== visit) return;
    const host = h('div', 'stage3d');
    roomEl.replaceChildren(host);
    view = await mount(host, api, mode.id);
  } catch (e) {
    console.error(e);
    if (mine === visit) roomEl.replaceChildren(h('p', 'loading', 'The room could not open. This browser may have 3D graphics (WebGL) turned off, or the connection dropped. Go back and try again.'));
    return;
  }
  if (mine !== visit) { view.destroy(); return; }
  cur = { room, mode, rec, state, view };
  persist();
  refresh({ silent: true });
  if (room.solved(state)) showResult(0);
}

function leave() {
  writer.close();
  hintEl.classList.remove('ask');
  undoBtn.classList.remove('ask');
  visit++;
  hideResult();
  clearSay();
  if (cur) { cur.view.destroy(); cur = null; }
}

function undo() {
  if (!cur || !cur.rec.history.length) return;
  hideResult();
  clearSay();
  cur.rec.history.pop();
  cur.state = replay(cur.room, cur.mode, cur.rec.history).state;
  persist();
  refresh({}, { undo: true });
  sfx.tick();
}

function restart() {
  if (!cur) return;
  hideResult();
  clearSay();
  cur.rec.history = [];
  cur.state = cur.room.initial(cur.mode.id);
  persist();
  projector.paint([], { silent: true });
  refresh({ silent: true });
}

// ---- the open door -------------------------------------------------------

function hideResult() {
  clearTimeout(resultTimer);
  resultEl.classList.remove('show');
  resultEl.hidden = true;
}

function showResult(delay) {
  clearTimeout(resultTimer);
  resultTimer = setTimeout(() => {
    if (!cur) return;
    const { room, mode } = cur;
    const sum = room.summary(cur.state);
    const next = rooms[rooms.indexOf(room) + 1];
    resultEl.innerHTML = '';
    resultEl.append(h('h2', '', sum.title));
    sum.lines.slice(1).forEach(l => resultEl.append(h('p', '', wording(l))));

    // Every approach to this room, side by side.
    const list = h('ul', 'compare');
    for (const m of room.modes) {
      const li = h('li', m === mode ? 'here' : '');
      const r = peek(room, m);
      li.append(h('b', '', m.title), h('i', '', `${m.time} time, ${m.space} space`), h('span', '', r?.solved ? r.count : 'not tried yet'));
      list.append(li);
    }
    resultEl.append(list);

    const others = room.modes.filter(m => m !== mode);
    const other = others.find(m => !peek(room, m)?.solved) || others[0];
    const fresh = other && !peek(room, other)?.solved;
    const row = h('div', 'row');
    // The smart way is solved: now see if it stuck.
    const test = canWrite(room, mode);
    if (test) {
      const b = h('button', 'btn primary wide', 'Write it from memory');
      b.addEventListener('click', () => go(pathOf(room, mode, true)));
      row.append(b);
    }
    if (other) {
      const b = h('button', fresh && !test ? 'btn primary' : 'btn', (fresh ? 'Try ' : 'See ') + other.title.toLowerCase());
      b.addEventListener('click', () => go(pathOf(room, other)));
      row.append(b);
    }
    const onward = h('button', fresh || test ? 'btn' : 'btn primary', next ? 'Next room' : 'All rooms');
    onward.addEventListener('click', () => go(next ? next.slug : ''));
    row.append(onward);
    resultEl.append(row);

    resultEl.hidden = false;
    void resultEl.offsetWidth;
    resultEl.classList.add('show');
  }, delay);
}

// ---- lists ---------------------------------------------------------------

function card(tag, badge, title, sub, status, done) {
  const b = h(tag, 'card');
  const n = h('span', 'n', badge);
  const what = h('span', 'what');
  what.append(h('b', '', title), h('small', '', sub));
  b.append(n, what, h('span', 'status' + (done ? ' done' : ''), status));
  return b;
}

function showHome() {
  leave();
  show(homeEl);
  langBtn.textContent = `Language: ${lang().name}`;
  const list = $('#rooms');
  list.innerHTML = '';
  rooms.forEach((room, n) => {
    const done = room.modes.filter(m => peek(room, m)?.solved).length;
    const begun = room.modes.some(m => peek(room, m)?.history.length);
    const status = done ? `${done} of ${room.modes.length} solved` : begun ? 'In progress' : '';
    const b = card('button', n + 1, room.title, room.teaches, status, done === room.modes.length);
    b.dataset.track = `room: ${room.title}`;
    b.addEventListener('click', () => go(room.slug));
    list.append(b);
  });
  upcoming.forEach((room, n) => {
    const d = card('div', rooms.length + n + 1, room.title, room.teaches, 'Soon', false);
    d.classList.add('soon');
    list.append(d);
  });
}

function showPick(room) {
  leave();
  show(pickEl);
  $('#pick-kicker').textContent = `Room ${rooms.indexOf(room) + 1}`;
  $('#pick-title').textContent = room.title;
  $('#pick-question').textContent = room.question;
  const list = $('#pick-list');
  list.innerHTML = '';
  room.modes.forEach((mode, n) => {
    const r = peek(room, mode);
    const status = r?.solved ? r.count : r?.history.length ? 'In progress' : '';
    const b = card('button', 'ABCD'[n], mode.title, mode.blurb, status, !!r?.solved);
    b.dataset.track = `approach: ${mode.title}`;
    b.addEventListener('click', () => go(pathOf(room, mode)));
    list.append(b);
  });
  const smart = room.modes.find(m => m.id !== 'brute');
  const open = canWrite(room, smart), best = peek(room, smart)?.written?.[lang().id];
  const status = best === undefined ? '' : best ? `${best} ${best === 1 ? 'hint' : 'hints'}` : 'No hints';
  const b = card('button', 'ABCD'[room.modes.length], 'Write it from memory', open ? `Type the ${smart.title.toLowerCase()} code yourself.` : `Opens when you have solved ${smart.title.toLowerCase()}.`, status, best !== undefined);
  b.dataset.track = 'write from memory';
  b.disabled = !open;
  b.addEventListener('click', () => go(pathOf(room, smart, true)));
  list.append(b);
}

// ---- writing it from memory ----------------------------------------------

const canWrite = (room, mode) => mode.id !== 'brute' && !!peek(room, mode)?.solved;

// The full code of the smart approach, whatever moves the player happened to make.
function finished(room, mode) {
  let state = room.initial(mode.id);
  while (!room.solved(state)) state = room.apply(state, room.next(state)).state;
  return state;
}

function showWrite(room, mode) {
  leave();
  show(writeEl);
  const rec = record(room, mode), L = lang(), meta = metaOf(room, mode);
  const state = finished(room, mode), words = wordsFor(room, mode), texts = room.explain(state);
  const draft = (rec.draft ??= {})[L.id] ??= { text: '', hints: 0 };
  if (draft.done) Object.assign(draft, { text: '', hints: 0, done: false });       // finished last time: start blank
  $('#w-kicker').textContent = `Room ${rooms.indexOf(room) + 1}, ${mode.title.toLowerCase()}, ${L.name}`;
  $('#w-question').textContent = room.question;
  const next = rooms[rooms.indexOf(room) + 1];
  $('#w-next').textContent = next ? 'Next room' : 'All rooms';
  $('#w-next').onclick = () => go(next ? next.slug : '');
  $('#w-back').onclick = () => go(room.slug);
  $('#w-replay').onclick = () => go(pathOf(room, mode));
  writer.open({
    L,
    lines: render(room.code(state, {}), L, meta).filter(l => !l.dim),
    given: { signature: signature(meta, L), fallback: needsFallback(meta, L) ? L.fallback : null, params: Object.keys(meta.inputs), pair: (meta.shape ?? 'pair') === 'pair' },
    // TypeScript runs as JavaScript once its types are taken out. The other languages cannot run here.
    runs: canRun(L) && {
      lang: L.id, ts: L.id === 'typescript', tail: needsFallback(meta, L) ? L.fallback : '', strict: L.id === 'typescript', space: mode.space, usual: mode.title.toLowerCase(),
      model: render(room.code(state, {}), langById('javascript'), meta).map(l => l.t).join('\n'),
      modelName: langById('javascript').fnName(meta.fn), name: L.fnName(meta.fn), params: Object.keys(meta.inputs), shape: meta.shape ?? 'pair', big: room.tests.big, trap: room.tests.trap, ...rowsOf(room.tests),
    },
    draft: draft.text,
    get hints() { return draft.hints; },
    explain: line => explainLine(line, L, texts, words).text,
    save(text) { draft.text = text; draft.done = false; persist(); },
    hint() { draft.hints++; persist(); },
    restart() { Object.assign(draft, { text: '', hints: 0, done: false }); persist(); },
    won(hints) {
      draft.done = true;
      const best = (rec.written ??= {})[L.id];
      rec.written[L.id] = best === undefined ? hints : Math.min(best, hints);
      persist();
      track('dsa_written', { room: room.id, approach: mode.id, language: L.id, hints });
    },
  });
  if (desk.matches) writeEl.querySelector('textarea').focus();
}

// A phone's keyboard covers the page: keep the editor in the part still visible.
const vv = window.visualViewport;
function fitWrite() {
  const small = vv && !desk.matches && vv.height < innerHeight - 80;
  writeEl.style.height = small ? `${vv.height}px` : '';
  writeEl.style.top = small ? `${vv.offsetTop}px` : '';
}
vv?.addEventListener('resize', fitWrite);
vv?.addEventListener('scroll', fitWrite);

// Shown before anything else on a first visit, and again from the room list.
function showLang() {
  leave();
  show(langEl);
  const list = $('#lang-list');
  list.innerHTML = '';
  for (const L of LANGS) {
    const b = h('button', 'btn pick' + (L.id === data.lang ? ' on' : ''), L.name);
    b.dataset.track = `language: ${L.name}`;
    b.addEventListener('click', () => {
      data.lang = L.id;
      persist();
      if (here() === 'language') go(''); else route();      // on to the room the link was for
    });
    list.append(b);
  }
}

const modeSlug = mode => mode.title.toLowerCase().replace(/ /g, '-');
const pathOf = (room, mode, write) => room.slug + (mode ? '/' + modeSlug(mode) + (write ? '/from-memory' : '') : '');

function go(path) {
  if (!isAt(path)) setAddress(path);
  route();
}

function route() {
  const [first, second, third] = here().split('/');
  const wantsLang = first === 'language' || first === 'lang';
  const room = rooms.find(r => r.slug === first || r.id === first);
  const mode = room?.modes.find(m => modeSlug(m) === second || m.id === second);
  const write = !!mode && third === 'from-memory' && canWrite(room, mode);
  // Tidy the address: old links, capitals, a slash too many, rooms that do not exist.
  const path = wantsLang ? 'language' : room ? pathOf(room, mode, write) : '';
  if (!isAt(path)) setAddress(path, { replace: true });
  document.title = room ? `${room.title} · Code Rooms` : 'Code Rooms';
  document.body.dataset.screen = !data.lang || wantsLang ? 'lang' : room ? room.id + (mode ? '/' + mode.id + (write ? '/write' : '') : '') : 'home';
  if (!data.lang || wantsLang) showLang();
  else if (write) showWrite(room, mode);
  else if (mode) enter(room, mode);
  else if (room) showPick(room);
  else showHome();
}

// ---- wiring --------------------------------------------------------------

undoBtn.addEventListener('click', undo);
$('#back').addEventListener('click', () => go(here().split('/')[0]));
$('#go-home').addEventListener('click', () => go(''));
$('#pick-back').addEventListener('click', () => go(''));
langBtn.addEventListener('click', () => go('language'));

// Restart asks for a second tap, so a slip of the thumb costs nothing.
restartBtn.addEventListener('click', () => {
  if (restartBtn.classList.contains('sure')) {
    clearTimeout(restartTimer);
    restartBtn.classList.remove('sure');
    restartBtn.textContent = 'Restart';
    restart();
  } else {
    restartBtn.classList.add('sure');
    restartBtn.textContent = 'Sure?';
    restartTimer = setTimeout(() => {
      restartBtn.classList.remove('sure');
      restartBtn.textContent = 'Restart';
    }, 2500);
  }
});

function paintSound() {
  soundBtn.textContent = data.sound ? 'Sound: on' : 'Sound: off';
  soundBtn.setAttribute('aria-pressed', String(!!data.sound));
}
soundBtn.addEventListener('click', () => {
  data.sound = !data.sound;
  setSound(data.sound);
  persist();
  paintSound();
  sfx.tick();
});
paintSound();
// Browsers only allow audio after a touch, so sound wakes on the first one.
window.addEventListener('pointerdown', () => { if (data.sound) setSound(true); }, { once: true });

window.addEventListener('popstate', route);
document.addEventListener('contextmenu', e => { if (!e.target.closest('textarea')) e.preventDefault(); });
document.addEventListener('keydown', e => {
  if (cur && (e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
});
track('dsa_opened', {
  $referrer: document.referrer || '$direct',
  $referring_domain: document.referrer ? new URL(document.referrer).host : '$direct',
  home_screen: matchMedia('(display-mode: standalone)').matches,
});
route();

if ('serviceWorker' in navigator) {
  // Online the page carries a <base> (see deploy.sh) and may be opened with or
  // without the last slash. Offline mode has to cover both.
  const base = document.querySelector('base');
  const opts = base ? { scope: new URL(base.href).pathname.replace(/\/$/, '') } : {};
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js', opts).then(reg => {
    // A game left open in the background looks for a new version on return.
    // When there is one, sw.js reloads the page.
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) reg.update().catch(() => {});
    });
  }).catch(() => {}));
}
