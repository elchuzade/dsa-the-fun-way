// Turns a room's language-neutral program into lines of code in the chosen language.
//
// A room's code(state) returns a list of nodes:
//   { k, op: 'decl', name, e, mut? }            a new variable (crate)
//   { k, op: 'decl', name: 'seen', type: 'map' } a new hash map (wall of cubbyholes)
//   { k, op: 'mapset', key, val }               seen[key] = val
//   { k, op: 'inc' | 'dec', name }              step a pointer
//   { k, op: 'ret', a, b }                      return the pair of indices
//   { k, op: 'swap', a, b }                     swap nums[a] and nums[b]
//   { k, op: 'set', i, e }                      res[i] = e
//   { k, op: 'push', e } / { k, op: 'popset', e }   stack: push e / res[popped] = e
//   { k, op: 'call', fn, args }                 call the function itself on nums
//   { k, op: 'break' } { k, op: 'done' } { k, op: 'retres' }   break / return / return res
//   { k, op: 'say', text }                      a comment
//   decl also takes type 'res' (zeros, one per element) and 'stack'
//   { k, op: 'while', cond, body }
//   { k, op: 'for', v, from, to?, body }     v runs from `from` to the end of nums
//   { k, op: 'enum', body }             i and num walk along nums together
//   { k, op: 'if', branches: [{ k, cond, body }] }   cond null means else
// Any node or branch may carry run: true (the last move ran it).
//
// Expressions are a number, a variable name, or
//   ['len']  ['at', index]  ['+', a, b]  ['-', a, b]
//   ['==' | '<' | '>' | '>=', a, b]  ['has', key]  ['get', key]
//   ['and', a, b]  ['filled'] (the stack is not empty)  ['top'] (of the stack)
// The name 'num' means the current element inside an 'enum' loop.
//
// To add a language, add an entry to LANGS. The shapes a function can have are in SHAPES.

// meta.shape -> [parameters as [name, type], what it returns]
// arr = array to read, marr = array changed in place, idx = an index
const SHAPES = {
  pair: [[['nums', 'arr'], ['target', 'int']], 'arr'],
  sort: [[['nums', 'marr']], 'void'],
  range: [[['nums', 'marr'], ['lo', 'idx'], ['hi', 'idx']], 'void'],
  each: [[['nums', 'arr']], 'arr'],
};

const camel = w => w[0] + w.slice(1).map(x => x[0].toUpperCase() + x.slice(1)).join('');
const snake = w => w.join('_');
const pascal = w => w.map(x => x[0].toUpperCase() + x.slice(1)).join('');

// int[] twoSum(int[] nums, int target)
const cHead = (n, ps, r) => `${r} ${n}(${ps.map(p => `${p[1]} ${p[0]}`).join(', ')})`;

// Shared defaults for languages with braces.
const brace = o => {
  const c = o.paren === false ? x => x : x => `(${x})`;
  return {
    comment: '//', close: '}', num: 'num', and: '&&', idx: e => e,
    while: x => `while ${c(x)} {`,
    if: x => `if ${c(x)} {`,
    elif: x => `} else if ${c(x)} {`,
    else: () => '} else {',
    step: (n, op) => `${n} ${op}= 1${o.semi ?? ';'}`,
    ...o,
  };
};

// A C-style counting loop, shared by several languages.
const cFor = kw => (v, from, to) => `for (${kw} ${v} = ${from}; ${v} < ${to}; ${v}++) {`;

export const LANGS = [
  {
    id: 'python', name: 'Python', comment: '#', close: null, num: 'num', idx: e => e,
    fnName: snake, types: null,
    fn: (n, ps) => `def ${n}(${ps.map(p => p[0]).join(', ')}):`,
    swap: (a, b) => [`${a}, ${b} = ${b}, ${a}`],
    resNew: '[0] * len(nums)', stackNew: 'stack = []',
    filled: 'stack', top: 'stack[-1]', and: 'and', push: e => `stack.append(${e})`, pop: e => [`res[stack.pop()] = ${e}`],
    decl: (n, e) => `${n} = ${e}`,
    mapNew: 'seen = {}',
    mapSet: (k, v) => `seen[${k}] = ${v}`,
    has: k => `${k} in seen`,
    get: k => `seen[${k}]`,
    len: 'len(nums)',
    ret: (a, b) => `return [${a}, ${b}]`,
    step: (n, op) => `${n} ${op}= 1`,
    while: c => `while ${c}:`,
    if: c => `if ${c}:`,
    elif: c => `elif ${c}:`,
    else: () => 'else:',
    forRange: (v, from, to) => (from === '0' ? `for ${v} in range(${to}):` : `for ${v} in range(${from}, ${to}):`),
    forEnum: () => 'for i, num in enumerate(nums):',
    fallback: null,
  },
  brace({
    id: 'javascript', name: 'JavaScript',
    fnName: camel,
    fn: (n, ps) => `function ${n}(${ps.map(p => p[0]).join(', ')})`,
    swap: (a, b) => [`[${a}, ${b}] = [${b}, ${a}];`],
    resNew: 'new Array(nums.length).fill(0)', stackNew: 'const stack = [];',
    filled: 'stack.length', top: 'stack.at(-1)', push: e => `stack.push(${e});`, pop: e => [`res[stack.pop()] = ${e};`],
    decl: (n, e, mut) => `${mut ? 'let' : 'const'} ${n} = ${e};`,
    mapNew: 'const seen = new Map();',
    mapSet: (k, v) => `seen.set(${k}, ${v});`,
    has: k => `seen.has(${k})`,
    get: k => `seen.get(${k})`,
    len: 'nums.length',
    ret: (a, b) => `return [${a}, ${b}];`,
    forRange: cFor('let'),
    forEnum: () => 'for (const [i, num] of nums.entries()) {',
    fallback: null,
  }),
  brace({
    id: 'typescript', name: 'TypeScript',
    fnName: camel, types: { arr: 'number[]', marr: 'number[]', int: 'number', idx: 'number', void: 'void' },
    fn: (n, ps, r) => `function ${n}(${ps.map(p => p.join(': ')).join(', ')}): ${r}`,
    swap: (a, b) => [`[${a}, ${b}] = [${b}, ${a}];`],
    resNew: 'new Array(nums.length).fill(0)', stackNew: 'const stack: number[] = [];',
    filled: 'stack.length', top: 'stack.at(-1)!', push: e => `stack.push(${e});`, pop: e => [`res[stack.pop()!] = ${e};`],
    decl: (n, e, mut) => `${mut ? 'let' : 'const'} ${n} = ${e};`,
    mapNew: 'const seen = new Map<number, number>();',
    mapSet: (k, v) => `seen.set(${k}, ${v});`,
    has: k => `seen.has(${k})`,
    get: k => `seen.get(${k})!`,
    len: 'nums.length',
    ret: (a, b) => `return [${a}, ${b}];`,
    forRange: cFor('let'),
    forEnum: () => 'for (const [i, num] of nums.entries()) {',
    fallback: 'return [];',
  }),
  brace({
    id: 'java', name: 'Java', num: 'nums[i]',
    fnName: camel, types: { arr: 'int[]', marr: 'int[]', int: 'int', idx: 'int', void: 'void' },
    fn: cHead,
    swap: (a, b) => [`int temp = ${a};`, `${a} = ${b};`, `${b} = temp;`],
    resNew: 'new int[nums.length]', resType: 'int[]', stackNew: 'Deque<Integer> stack = new ArrayDeque<>();',
    filled: '!stack.isEmpty()', top: 'stack.peek()', push: e => `stack.push(${e});`, pop: e => [`res[stack.pop()] = ${e};`],
    decl: (n, e, mut, type = 'int') => `${type} ${n} = ${e};`,
    mapNew: 'Map<Integer, Integer> seen = new HashMap<>();',
    mapSet: (k, v) => `seen.put(${k}, ${v});`,
    has: k => `seen.containsKey(${k})`,
    get: k => `seen.get(${k})`,
    len: 'nums.length',
    ret: (a, b) => `return new int[]{${a}, ${b}};`,
    forRange: cFor('int'),
    forEnum: () => 'for (int i = 0; i < nums.length; i++) {',
    fallback: 'return new int[0];',
  }),
  brace({
    id: 'cpp', name: 'C++', num: 'nums[i]',
    fnName: camel, types: { arr: 'vector<int>&', marr: 'vector<int>&', int: 'int', idx: 'int', void: 'void' },
    fn: (n, ps, r) => cHead(n, ps, r.replace('&', '')),
    swap: (a, b) => [`swap(${a}, ${b});`],
    resNew: null, resLine: 'vector<int> res(nums.size());', stackNew: 'vector<int> stack;',
    filled: '!stack.empty()', top: 'stack.back()', push: e => `stack.push_back(${e});`, pop: e => [`res[stack.back()] = ${e};`, 'stack.pop_back();'],
    decl: (n, e, mut, type = 'int') => `${type} ${n} = ${e};`,
    mapNew: 'unordered_map<int, int> seen;',
    mapSet: (k, v) => `seen[${k}] = ${v};`,
    has: k => `seen.count(${k})`,
    get: k => `seen[${k}]`,
    len: 'nums.size()',
    ret: (a, b) => `return {${a}, ${b}};`,
    forRange: cFor('int'),
    forEnum: () => 'for (int i = 0; i < nums.size(); i++) {',
    fallback: 'return {};',
  }),
  brace({
    id: 'csharp', name: 'C#', num: 'nums[i]',
    fnName: pascal, types: { arr: 'int[]', marr: 'int[]', int: 'int', idx: 'int', void: 'void' },
    fn: cHead,
    swap: (a, b) => [`(${a}, ${b}) = (${b}, ${a});`],
    resNew: 'new int[nums.Length]', resType: 'int[]', stackNew: 'var stack = new Stack<int>();',
    filled: 'stack.Count > 0', top: 'stack.Peek()', push: e => `stack.Push(${e});`, pop: e => [`res[stack.Pop()] = ${e};`],
    decl: (n, e, mut, type = 'int') => `${type} ${n} = ${e};`,
    mapNew: 'var seen = new Dictionary<int, int>();',
    mapSet: (k, v) => `seen[${k}] = ${v};`,
    has: k => `seen.ContainsKey(${k})`,
    get: k => `seen[${k}]`,
    len: 'nums.Length',
    ret: (a, b) => `return new[] { ${a}, ${b} };`,
    forRange: cFor('int'),
    forEnum: () => 'for (int i = 0; i < nums.Length; i++) {',
    fallback: 'return new int[0];',
  }),
  brace({
    id: 'go', name: 'Go', semi: '', paren: false,
    fnName: camel, types: { arr: '[]int', marr: '[]int', int: 'int', idx: 'int', void: '' },
    fn: (n, ps, r) => `func ${n}(${ps.map(p => p.join(' ')).join(', ')}) ${r}`.trim(),
    swap: (a, b) => [`${a}, ${b} = ${b}, ${a}`],
    resNew: 'make([]int, len(nums))', stackNew: 'stack := []int{}',
    filled: 'len(stack) > 0', top: 'stack[len(stack)-1]', push: e => `stack = append(stack, ${e})`, pop: e => [`res[stack[len(stack)-1]] = ${e}`, 'stack = stack[:len(stack)-1]'],
    decl: (n, e) => `${n} := ${e}`,
    mapNew: 'seen := map[int]int{}',
    mapSet: (k, v) => `seen[${k}] = ${v}`,
    has: k => `_, ok := seen[${k}]; ok`,
    get: k => `seen[${k}]`,
    len: 'len(nums)',
    ret: (a, b) => `return []int{${a}, ${b}}`,
    forRange: (v, from, to) => `for ${v} := ${from}; ${v} < ${to}; ${v}++ {`,
    forEnum: () => 'for i, num := range nums {',
    fallback: 'return nil',
  }),
  brace({
    id: 'rust', name: 'Rust', paren: false,
    fnName: snake, varRes: true, types: { arr: 'Vec<i32>', marr: '&mut Vec<i32>', int: 'i32', idx: 'usize', void: '' },
    fn: (n, ps, r) => `fn ${n}(${ps.map(p => p.join(': ')).join(', ')})${r ? ` -> ${r}` : ''}`,
    swap: (a, b, i, j) => [`nums.swap(${i}, ${j});`],
    resNew: 'vec![0; nums.len()]', stackNew: 'let mut stack: Vec<usize> = Vec::new();',
    before: e => `${e}.saturating_sub(1)`,                   // an index cannot go below 0
    filled: '!stack.is_empty()', top: 'stack[stack.len() - 1]', push: e => `stack.push(${e});`, pop: e => [`res[stack.pop().unwrap()] = ${e};`],
    decl: (n, e, mut) => `let ${mut ? 'mut ' : ''}${n} = ${e};`,
    mapNew: 'let mut seen = HashMap::new();',
    mapSet: (k, v) => `seen.insert(${k}, ${v});`,
    has: k => `seen.contains_key(&${k})`,
    get: k => `seen[&${k}]`,
    len: 'nums.len()',
    idx: (e, literal) => (literal ? e : `${e} as i32`),      // indices are usize, the answer is i32
    ret: (a, b) => `return vec![${a}, ${b}];`,
    forRange: (v, from, to) => `for ${v} in ${from}..${to.includes(' ') ? `(${to})` : to} {`,
    forEnum: () => 'for (i, &num) in nums.iter().enumerate() {',
    fallback: 'vec![]',
  }),
  brace({
    id: 'kotlin', name: 'Kotlin', semi: '',
    fnName: camel, types: { arr: 'IntArray', marr: 'IntArray', int: 'Int', idx: 'Int', void: '' },
    fn: (n, ps, r) => `fun ${n}(${ps.map(p => p.join(': ')).join(', ')})${r ? `: ${r}` : ''}`,
    swap: (a, b) => [`${a} = ${b}.also { ${b} = ${a} }`],
    resNew: 'IntArray(nums.size)', stackNew: 'val stack = ArrayDeque<Int>()',
    filled: 'stack.isNotEmpty()', top: 'stack.last()', push: e => `stack.addLast(${e})`, pop: e => [`res[stack.removeLast()] = ${e}`],
    decl: (n, e, mut) => `${mut ? 'var' : 'val'} ${n} = ${e}`,
    mapNew: 'val seen = HashMap<Int, Int>()',
    mapSet: (k, v) => `seen[${k}] = ${v}`,
    has: k => `${k} in seen`,
    get: k => `seen[${k}]!!`,
    len: 'nums.size',
    ret: (a, b) => `return intArrayOf(${a}, ${b})`,
    forRange: (v, from, to) => `for (${v} in ${from} until ${to}) {`,
    forEnum: () => 'for ((i, num) in nums.withIndex()) {',
    fallback: 'return intArrayOf()',
  }),
  brace({
    id: 'swift', name: 'Swift', semi: '', paren: false,
    fnName: camel, varRes: true, types: { arr: '[Int]', marr: 'inout [Int]', int: 'Int', idx: 'Int', void: '' },
    fn: (n, ps, r) => `func ${n}(${ps.map(p => '_ ' + p.join(': ')).join(', ')})${r ? ` -> ${r}` : ''}`,
    swap: (a, b, i, j) => [`nums.swapAt(${i}, ${j})`], callNums: '&nums',
    resNew: '[Int](repeating: 0, count: nums.count)', stackNew: 'var stack = [Int]()',
    filled: '!stack.isEmpty', top: 'stack.last!', push: e => `stack.append(${e})`, pop: e => [`res[stack.removeLast()] = ${e}`],
    decl: (n, e, mut) => `${mut ? 'var' : 'let'} ${n} = ${e}`,
    mapNew: 'var seen = [Int: Int]()',
    mapSet: (k, v) => `seen[${k}] = ${v}`,
    has: k => `seen[${k}] != nil`,
    get: k => `seen[${k}]!`,
    len: 'nums.count',
    ret: (a, b) => `return [${a}, ${b}]`,
    forRange: (v, from, to) => `for ${v} in ${from.includes(' ') ? `(${from})` : from}..<${to.includes(' ') ? `(${to})` : to} {`,
    forEnum: () => 'for (i, num) in nums.enumerated() {',
    fallback: 'return []',
  }),
];

export const langById = id => LANGS.find(l => l.id === id) || LANGS[0];

function expr(x, L) {
  if (typeof x === 'number') return String(x);
  if (typeof x === 'string') return x === 'num' ? L.num : x;
  const [op, a, b] = x;
  switch (op) {
    case 'len': return L.len;
    case 'at': return `nums[${expr(a, L)}]`;
    case 'has': return L.has(expr(a, L));
    case 'get': return L.get(expr(a, L));
    case 'and': return `${expr(a, L)} ${L.and} ${expr(b, L)}`;
    case 'filled': return L.filled;
    case 'top': return L.top;
    default: return `${expr(a, L)} ${op} ${expr(b, L)}`;
  }
}

function emit(nodes, depth, L, out) {
  const pad = '    '.repeat(depth);
  const line = (node, t, extra) => out.push({ k: node.k, t: pad + t, run: node.run, ...extra });
  // Some languages need several lines for one step: they share its key ('k', 'k~1', ...).
  const lines = (node, all) => all.forEach((t, i) => line({ ...node, k: i ? `${node.k}~${i}` : node.k }, t));
  const end = L.comment === '#' ? '' : L.semi ?? ';';
  const decl = n => {
    if (n.type === 'map') return L.mapNew;
    if (n.type === 'stack') return L.stackNew;
    if (n.type === 'res') return L.resLine ?? L.decl('res', L.resNew, !!L.varRes, L.resType);
    return L.decl(n.name, expr(n.e, L), !!n.mut);
  };
  const block = (node, head) => {
    line(node, head, { loop: true });
    emit(node.body, depth + 1, L, out);
    if (L.close) out.push({ k: node.k + '.end', t: pad + L.close });
  };
  for (const n of nodes) {
    switch (n.op) {
      case 'decl': line(n, decl(n)); break;
      case 'mapset': line(n, L.mapSet(expr(n.key, L), expr(n.val, L))); break;
      case 'inc': line(n, L.step(n.name, '+')); break;
      case 'dec': line(n, L.step(n.name, '-')); break;
      case 'ret':
        line(n, L.ret(L.idx(expr(n.a, L), typeof n.a === 'number'), L.idx(expr(n.b, L), typeof n.b === 'number')));
        break;
      case 'swap': {
        const i = expr(n.a, L), j = expr(n.b, L);
        lines(n, L.swap(`nums[${i}]`, `nums[${j}]`, i, j));
        break;
      }
      case 'set': line(n, `res[${expr(n.i, L)}] = ${expr(n.e, L)}${end}`); break;
      case 'push': line(n, L.push(expr(n.e, L))); break;
      case 'popset': lines(n, L.pop(expr(n.e, L))); break;
      case 'call': {
        const args = n.args.map(a => (L.before && a[0] === '-' ? L.before(expr(a[1], L)) : expr(a, L)));
        line(n, `${L.fnName(n.fn)}(${[L.callNums ?? 'nums', ...args].join(', ')})${end}`);
        break;
      }
      case 'break': line(n, 'break' + end); break;
      case 'done': line(n, 'return' + end); break;
      case 'retres': line(n, 'return res' + end); break;
      case 'say': line(n, `${L.comment} ${n.text}`); break;
      case 'while': block(n, L.while(expr(n.cond, L))); break;
      case 'for': block(n, L.forRange(n.v, expr(n.from, L), n.to === undefined ? L.len : expr(n.to, L))); break;
      case 'enum': block(n, L.forEnum()); break;
      case 'if':
        n.branches.forEach((b, i) => {
          const head = i === 0 ? L.if(expr(b.cond, L)) : b.cond ? L.elif(expr(b.cond, L)) : L.else();
          line(b, head);
          emit(b.body, depth + 1, L, out);
        });
        if (L.close) out.push({ k: n.k + '.end', t: pad + L.close });
        break;
    }
  }
}

// -> [{ k, t, run?, loop?, dim? }] for the projector.
export function render(tree, L, meta) {
  const out = [];
  emit(tree, 0, L, out);
  // Stricter languages need every path to return something. That line belongs
  // to the function, not to the player, so it is shown dimmed.
  if (out.length && needsFallback(meta, L)) out.push({ k: 'frame.ret', t: L.fallback, dim: true });
  return out;
}

// Mark the nodes and branches whose keys are in `keys` as just run.
export function markRun(tree, keys) {
  for (const n of tree) {
    if (keys.has(n.k)) n.run = true;
    if (n.body) markRun(n.body, keys);
    if (n.branches) for (const b of n.branches) { if (keys.has(b.k)) b.run = true; markRun(b.body, keys); }
  }
  return tree;
}

// Only two sum can end without an answer; the other functions always finish.
export const needsFallback = (meta, L) => (meta.shape ?? 'pair') === 'pair' && !!L.fallback;

export const signature = (meta, L) => {
  const [params, ret] = SHAPES[meta.shape ?? 'pair'], t = L.types;
  return L.fn(L.fnName(meta.fn), params.map(([n, k]) => [n, t?.[k]]), t?.[ret]);
};
export const contextLines = (inputs, L) =>
  Object.entries(inputs).map(([name, v]) => `${L.comment} ${name} = ${Array.isArray(v) ? `[${v.join(', ')}]` : v}`);
