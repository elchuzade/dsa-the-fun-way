// A worker that runs typed code on the test rows. See run.js, which starts and stops it.
// The game's own solution always runs as JavaScript; the typed one as JavaScript or, with
// MicroPython (js/vendor/micropython), as Python.

const NONE = 'none';
const show = v => {
  if (v === undefined) return 'nothing';
  try { return JSON.stringify(v, (_, x) => (x instanceof Map || x instanceof Set ? [...x] : Number.isNaN(x) ? 'NaN' : x === undefined ? null : x)).replace(/,/g, ', ').replace(/"NaN"/g, 'NaN'); } catch { return String(v); }
};

// Both return call(args, count) -> { out, numbers, reads, shown }: what came back, the list
// afterwards, and how often a number was looked at (only when count is true).

function javascript(code, name, params) {
  const fn = new Function(`"use strict";\nfunction ${name}(${params.join(', ')}) {\n${code}\n}\nreturn ${name};`)();
  return ([list, ...rest], count) => {
    let reads = 0;
    const numbers = [...list];
    const seen = count ? new Proxy(numbers, { get: (t, k, r) => { if (typeof k === 'string' && /^\d+$/.test(k)) reads++; return Reflect.get(t, k, r); } }) : numbers;
    const out = fn(seen, ...rest);
    return { out, numbers, reads, shown: show(out) };
  };
}

const PYTHON = `
import sys, json

class _Any:
    def __getitem__(self, k): return self
    def __call__(self, *a, **k): return a[-1] if a else None
class _Typing:
    def __getattr__(self, k): return _Any()
class _Module: pass

class deque:
    def __init__(self, items=(), maxlen=None): self._a = list(items)
    def append(self, x): self._a.append(x)
    def appendleft(self, x): self._a.insert(0, x)
    def pop(self): return self._a.pop()
    def popleft(self): return self._a.pop(0)
    def extend(self, xs): self._a.extend(xs)
    def clear(self): self._a[:] = []
    def __len__(self): return len(self._a)
    def __iter__(self): return iter(self._a)
    def __getitem__(self, k): return self._a[k]
    def __setitem__(self, k, v): self._a[k] = v
    def __contains__(self, x): return x in self._a

def bisect_left(a, x, lo=0, hi=None):
    hi = len(a) if hi is None else hi
    while lo < hi:
        m = (lo + hi) // 2
        if a[m] < x: lo = m + 1
        else: hi = m
    return lo
def bisect_right(a, x, lo=0, hi=None):
    hi = len(a) if hi is None else hi
    while lo < hi:
        m = (lo + hi) // 2
        if x < a[m]: hi = m
        else: lo = m + 1
    return lo

import collections as _c
_m = _Module()
for _k in dir(_c):
    if _k[0] != '_': setattr(_m, _k, getattr(_c, _k))
_m.deque = deque
sys.modules['collections'] = _m
_m = _Module()
_m.bisect_left, _m.bisect_right, _m.bisect = bisect_left, bisect_right, bisect_right
sys.modules['bisect'] = _m
sys.modules['typing'] = _Typing()

# The code picks a random pivot. Here "import random" is not needed.
class _Random(_Module):
    _s = 20270102
    def random(self):
        _Random._s = (_Random._s * 48271) % 2147483647
        return _Random._s / 2147483647
    def randrange(self, a, b=None):
        if b is None: a, b = 0, a
        if b <= a: raise ValueError('empty range for randrange()')
        return a + int(self.random() * (b - a))
    def randint(self, a, b): return self.randrange(a, b + 1)
    def choice(self, xs): return xs[self.randrange(len(xs))]
    def shuffle(self, xs):
        for i in range(len(xs) - 1, 0, -1):
            k = self.randint(0, i)
            xs[i], xs[k] = xs[k], xs[i]
    def seed(self, *a): pass
_random = _Random()
sys.modules['random'] = _random

# A list that counts how often its numbers are looked at.
class _Row:
    def __init__(self, a): self.a, self.n = a, 0
    def __len__(self): return len(self.a)
    def __getitem__(self, k):
        self.n += len(self.a[k]) if isinstance(k, slice) else 1
        return self.a[k]
    def __setitem__(self, k, v): self.a[k] = v
    def __iter__(self):
        for x in self.a:
            self.n += 1
            yield x
    def __contains__(self, x):
        self.n += len(self.a)
        return x in self.a
    def __add__(self, x): return self.a + x
    def __getattr__(self, k):
        if k in ('index', 'count', 'copy', 'sort'): self.n += len(self.a)
        return getattr(self.a, k)

def _say(e):
    text = str(e)
    if 'pystack' in text or 'recursion' in text: return 'RecursionError: the function calls itself too many times'
    return type(e).__name__ + (': ' + text if text else '')
def _line(e):
    import io
    f = io.StringIO()
    sys.print_exception(e, f)
    at = [l for l in f.getvalue().split('\\n') if 'line ' in l and '<string>' in l]
    return int(at[-1].split('line ')[1].split(',')[0]) if at else 0

_g = {}
def _start(code, name):
    global _g, _f
    _g = {'__name__': 'solution', 'random': _random}
    try:
        exec(code, _g)
        _f = _g[name]
        return ''
    except Exception as e:
        return json.dumps([_say(e), _line(e)])
def _call(args, count):
    args = json.loads(args)
    numbers = args[0]
    row = _Row(numbers) if count else numbers
    try:
        out = _f(row, *args[1:])
        if out is row: out = numbers
        if isinstance(out, (tuple, deque)): out = list(out)
        plain = out is None or isinstance(out, (int, float, str, list))
        return json.dumps({'text': json.dumps(out) if plain else '', 'numbers': json.dumps(numbers), 'reads': row.n if count else 0, 'shown': repr(out)})
    except Exception as e:
        return json.dumps({'error': _say(e), 'line': _line(e)})
`;

async function python() {
  // Code that fills the memory should fail, not take the phone down.
  const grow = WebAssembly.Memory.prototype.grow;
  WebAssembly.Memory.prototype.grow = function (pages) {
    if (this.buffer.byteLength + pages * 65536 > 96 * 2 ** 20) throw new RangeError('Out of memory');
    return grow.call(this, pages);
  };
  const { loadMicroPython } = await import('../vendor/micropython/micropython.mjs');
  const mp = await loadMicroPython({ url: new URL('../vendor/micropython/micropython.wasm', import.meta.url).href, heapsize: 4 * 2 ** 20, pystack: 16 * 1024, stdout() {}, stderr() {} });
  mp.runPython(PYTHON);
  const py = name => mp.globals.get(name);
  const fail = (text, line) => Object.assign(new Error(text), { text, line: line > 1 ? line - 2 : null });
  return (code, name, params) => {
    // The typed body starts on line 2. Lines inside it keep their number.
    const body = code.split('\n').map(l => (l.trim() ? '    ' + l.replace(/\t/g, '    ') : '')).join('\n');
    const wrong = py('_start')(`def ${name}(${params.join(', ')}):\n${body}\n`, name);
    if (wrong) throw fail(...JSON.parse(wrong));
    return (args, count) => {
      const r = JSON.parse(py('_call')(JSON.stringify(args), !!count));
      if (r.error) throw fail(r.error, r.line);
      let out = r.shown;
      try { out = JSON.parse(r.text); } catch { /* inf, a dict, ... */ }
      return { out, numbers: JSON.parse(r.numbers), reads: r.reads, shown: r.shown };
    };
  };
}

self.onmessage = async ({ data }) => {
  const { code, model, modelName, name, params, shape, strict, inputs, big, trap, lang, quick } = data;
  let build = javascript;
  if (lang === 'python') {
    try { build = await python(); } catch (e) { postMessage({ type: 'end', broken: String(e) }); return; }
  }
  postMessage({ type: 'ready' });
  const fault = e => ({ error: e.text ?? String(e), line: e.line ?? null });
  const sorts = shape === 'range' || shape === 'sort';
  const right = javascript(model, modelName, params);
  let fn;
  try { fn = build(code, name, params); } catch (e) { postMessage({ type: 'end', ...fault(e), syntax: true }); return; }

  const plain = v => {
    if (sorts || shape === 'each') return show(v);
    const list = Array.isArray(v) ? v : null;
    if (strict ? list && (!list.length || show(list) === '[-1, -1]') : v === undefined || v === null || (list && (!list.length || show(list) === '[-1, -1]'))) return NONE;
    return list && list.length === 2 ? show([...list].sort((a, b) => a - b)) : show(v);       // either order is fine
  };
  let first = null, passed = 0;
  for (let i = 0; i < inputs.length; i++) {
    postMessage({ type: 'at', i, passed, first });
    const w = right(inputs[i]), want = sorts ? w.numbers : w.out, wanted = want === undefined ? NONE : plain(want);
    let bad = null;
    try {
      const g = fn(inputs[i]), got = sorts ? g.numbers : g.out;
      if (plain(got) !== wanted) bad = { i, got: sorts ? show(got) : g.shown, want: wanted === NONE ? null : show(want) };
    } catch (e) { bad = { i, ...fault(e) }; }
    if (bad) first ??= bad; else passed++;
    if (bad && quick) break;
  }
  if (first) { postMessage({ type: 'end', ...first, passed }); return; }

  // How often are the numbers looked at in a long row? trap is a second one that a weak
  // solution is slow on.
  postMessage({ type: 'at', i: -1, passed });
  let end = null;
  for (const [args, what] of [[big], ...(trap ? [[trap.row, trap.what]] : [])]) {
    const usual = right(args, true).reads;
    let reads;
    try { reads = fn(args, true).reads; } catch (e) {
      // Python here allows about 150 calls inside each other, far fewer than usual.
      if (/^RecursionError/.test(e.text ?? '')) reads = what ? Infinity : usual;
      // The counting row is not quite a Python list, so trust it only when a real list fails too.
      else try { fn(args); reads = usual; } catch { postMessage({ type: 'end', i: -1, passed, ...fault(e) }); return; }
    }
    end = { type: 'end', ok: true, passed, reads, usual, what };
    if (reads > usual * 4) break;
  }
  postMessage(end);
};
