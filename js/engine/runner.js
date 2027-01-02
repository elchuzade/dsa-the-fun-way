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

// Linked lists and trees are written as plain lists: a tree level by level, null where nothing is.
class ListNode { constructor(value = 0, next = null) { this.value = value; this.next = next; } }
class TreeNode { constructor(value = 0, left = null, right = null) { this.value = value; this.left = left; this.right = right; } }
const LINKED = ['node', 'tree'];
// look: called whenever the code looks into a block
function link(list, kind, look) {
  const all = list.map(v => (v === null || v === undefined ? null : kind === 'node' ? new ListNode(v) : new TreeNode(v)));
  const made = look ? all.map(n => n && new Proxy(n, { get: (t, k) => { look(); return t[k]; } })) : all;
  if (kind === 'node') all.forEach((n, i) => { n.next = made[i + 1] ?? null; });
  else { let at = 1; for (const n of all) if (n) { n.left = made[at++] ?? null; n.right = made[at++] ?? null; } }
  return made[0] ?? null;
}
function unlink(head) {
  const out = [];
  for (let n = head; n; n = n.next) { if (out.length > 500) throw new Error('the arrows go round in a circle'); out.push(n.value); }
  return out;
}

function javascript(code, name, params, { types = [], ret } = {}) {
  const fn = new Function('ListNode', 'TreeNode', `"use strict";\nfunction ${name}(${params.join(', ')}) {\n${code}\n}\nreturn ${name};`)(ListNode, TreeNode);
  return ([list, ...rest], count) => {
    let reads = 0;
    if (LINKED.includes(types[0])) {
      const raw = fn(link(list, types[0], count && (() => { reads++; })), ...rest), out = ret === 'node' ? unlink(raw) : raw;
      return { out, numbers: list, reads, shown: show(out) };
    }
    const numbers = structuredClone(list);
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

# Linked lists and trees. _Node is the same, but counts how often a block is looked at.
_looks = [0]
class ListNode:
    def __init__(self, value=0, next=None): self.value, self.next = value, next
class TreeNode:
    def __init__(self, value=0, left=None, right=None): self.value, self.left, self.right = value, left, right
class _Node:
    def __init__(self, v): self.d = {'value': v, 'next': None, 'left': None, 'right': None}
    def __getattr__(self, k):
        if k == 'd' or k not in self.d: raise AttributeError(k)
        _looks[0] += 1
        return self.d[k]
    def __setattr__(self, k, v):
        if k == 'd': object.__setattr__(self, k, v)
        else: self.d[k] = v
def _link(items, kind, count):
    make = _Node if count else ListNode if kind == 'node' else TreeNode
    nodes = [None if v is None else make(v) for v in items]
    at = 1
    for i, n in enumerate(nodes):
        if n is None: continue
        if kind == 'node': n.next = nodes[i + 1] if i + 1 < len(nodes) else None
        else:
            n.left = nodes[at] if at < len(nodes) else None
            n.right = nodes[at + 1] if at + 1 < len(nodes) else None
            at += 2
    return nodes[0] if nodes else None
def _unlink(head):
    out = []
    while head:
        if len(out) > 500: raise ValueError('the arrows go round in a circle')
        out.append(head.value)
        head = head.next
    return out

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
    _g = {'__name__': 'solution', 'random': _random, 'ListNode': ListNode, 'TreeNode': TreeNode}
    try:
        exec(code, _g)
        _f = _g[name]
        return ''
    except Exception as e:
        return json.dumps([_say(e), _line(e)])
def _call(args, count, kind, ret):
    args = json.loads(args)
    numbers = args[0]
    linked = kind in ('node', 'tree')
    row = _link(numbers, kind, count) if linked else _Row(numbers) if count else numbers
    _looks[0] = 0
    try:
        out = _f(row, *args[1:])
        if count: return json.dumps({'text': '', 'numbers': '[]', 'reads': _looks[0] if linked else row.n, 'shown': ''})
        if ret == 'node': out = _unlink(out)
        if isinstance(out, (tuple, deque)): out = list(out)
        plain = out is None or isinstance(out, (int, float, str, list))
        if isinstance(out, list): out = [list(x) if isinstance(x, tuple) else x for x in out]
        return json.dumps({'text': json.dumps(out) if plain else '', 'numbers': json.dumps(numbers), 'reads': 0, 'shown': repr(out)})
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
  return (code, name, params, { types = [], ret } = {}) => {
    // The typed body starts on line 2. Lines inside it keep their number.
    const body = code.split('\n').map(l => (l.trim() ? '    ' + l.replace(/\t/g, '    ') : '')).join('\n');
    const wrong = py('_start')(`def ${name}(${params.join(', ')}):\n${body}\n`, name);
    if (wrong) throw fail(...JSON.parse(wrong));
    return (args, count) => {
      const r = JSON.parse(py('_call')(JSON.stringify(args), !!count, types[0] ?? '', ret ?? ''));
      if (r.error) throw fail(r.error, r.line);
      let out = r.shown;
      try { out = JSON.parse(r.text); } catch { /* inf, a dict, ... */ }
      return { out, numbers: JSON.parse(r.numbers), reads: r.reads, shown: r.shown };
    };
  };
}

self.onmessage = async ({ data }) => {
  const { code, model, modelName, name, params, shape, strict, inputs, big, trap, lang, quick, types, ret } = data;
  let build = javascript;
  if (lang === 'python') {
    try { build = await python(); } catch (e) { postMessage({ type: 'end', broken: String(e) }); return; }
  }
  postMessage({ type: 'ready' });
  const fault = e => ({ error: e.text ?? String(e), line: e.line ?? null });
  const sorts = shape === 'range' || shape === 'sort';
  const right = javascript(model, modelName, params, { types, ret });
  let fn;
  try { fn = build(code, name, params, { types, ret }); } catch (e) { postMessage({ type: 'end', ...fault(e), syntax: true }); return; }

  const plain = v => {
    if (ret === 'rpairs' && Array.isArray(v)) return show([...v].sort((a, b) => a[0] - b[0]));      // in any order
    if (sorts || shape === 'each' || shape === 'own') return show(v ?? null);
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
