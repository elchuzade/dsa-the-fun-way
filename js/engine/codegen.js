// Turns a room's language-neutral program into lines of code in the chosen language.
//
// A room's code(state) returns a list of nodes:
//   { k, op: 'decl', name, e, mut? }            a new variable (crate)
//   { k, op: 'decl', name: 'seen', type: 'map' } a new hash map (wall of cubbyholes)
//   { k, op: 'mapset', key, val }               seen[key] = val
//   { k, op: 'inc' | 'dec', name }              step a pointer
//   { k, op: 'ret', a, b }                      return the pair of indices
//   { k, op: 'while', cond, body, badge? }
//   { k, op: 'for', v, from, body, badge? }     v runs from `from` to the end of nums
//   { k, op: 'enum', body, badge? }             i and num walk along nums together
//   { k, op: 'if', branches: [{ k, cond, body }] }   cond null means else
// Any node or branch may carry run: true (the last move ran it).
//
// Expressions are a number, a variable name, or
//   ['len']  ['at', index]  ['+', a, b]  ['-', a, b]
//   ['==' | '<' | '>', a, b]  ['has', key]  ['get', key]
// The name 'num' means the current element inside an 'enum' loop.
//
// To add a language, add an entry to LANGS. Every function here assumes the
// two-sum shape (nums: int array, target: int) -> int array; widen `sig` when a
// room needs another shape.

const camel = w => w[0] + w.slice(1).map(x => x[0].toUpperCase() + x.slice(1)).join('');
const pascal = w => w.map(x => x[0].toUpperCase() + x.slice(1)).join('');

// Shared defaults for languages with braces.
const brace = o => {
  const c = o.paren === false ? x => x : x => `(${x})`;
  return {
    comment: '//', close: '}', num: 'num', idx: e => e,
    while: x => `while ${c(x)} {`,
    if: x => `if ${c(x)} {`,
    elif: x => `} else if ${c(x)} {`,
    else: () => '} else {',
    step: (n, op) => `${n} ${op}= 1${o.semi ?? ';'}`,
    ...o,
  };
};

// A C-style counting loop, shared by several languages.
const cFor = (kw, len) => (v, from) => `for (${kw} ${v} = ${from}; ${v} < ${len}; ${v}++) {`;

export const LANGS = [
  {
    id: 'python', name: 'Python', comment: '#', close: null, num: 'num', idx: e => e,
    sig: w => `def ${w.join('_')}(nums, target):`,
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
    forRange: (v, from) => (from === '0' ? `for ${v} in range(len(nums)):` : `for ${v} in range(${from}, len(nums)):`),
    forEnum: () => 'for i, num in enumerate(nums):',
    fallback: null,
  },
  brace({
    id: 'javascript', name: 'JavaScript',
    sig: w => `function ${camel(w)}(nums, target)`,
    decl: (n, e, mut) => `${mut ? 'let' : 'const'} ${n} = ${e};`,
    mapNew: 'const seen = new Map();',
    mapSet: (k, v) => `seen.set(${k}, ${v});`,
    has: k => `seen.has(${k})`,
    get: k => `seen.get(${k})`,
    len: 'nums.length',
    ret: (a, b) => `return [${a}, ${b}];`,
    forRange: cFor('let', 'nums.length'),
    forEnum: () => 'for (const [i, num] of nums.entries()) {',
    fallback: null,
  }),
  brace({
    id: 'typescript', name: 'TypeScript',
    sig: w => `function ${camel(w)}(nums: number[], target: number): number[]`,
    decl: (n, e, mut) => `${mut ? 'let' : 'const'} ${n} = ${e};`,
    mapNew: 'const seen = new Map<number, number>();',
    mapSet: (k, v) => `seen.set(${k}, ${v});`,
    has: k => `seen.has(${k})`,
    get: k => `seen.get(${k})!`,
    len: 'nums.length',
    ret: (a, b) => `return [${a}, ${b}];`,
    forRange: cFor('let', 'nums.length'),
    forEnum: () => 'for (const [i, num] of nums.entries()) {',
    fallback: 'return [];',
  }),
  brace({
    id: 'java', name: 'Java', num: 'nums[i]',
    sig: w => `int[] ${camel(w)}(int[] nums, int target)`,
    decl: (n, e) => `int ${n} = ${e};`,
    mapNew: 'Map<Integer, Integer> seen = new HashMap<>();',
    mapSet: (k, v) => `seen.put(${k}, ${v});`,
    has: k => `seen.containsKey(${k})`,
    get: k => `seen.get(${k})`,
    len: 'nums.length',
    ret: (a, b) => `return new int[]{${a}, ${b}};`,
    forRange: cFor('int', 'nums.length'),
    forEnum: () => 'for (int i = 0; i < nums.length; i++) {',
    fallback: 'return new int[0];',
  }),
  brace({
    id: 'cpp', name: 'C++', num: 'nums[i]',
    sig: w => `vector<int> ${camel(w)}(vector<int>& nums, int target)`,
    decl: (n, e) => `int ${n} = ${e};`,
    mapNew: 'unordered_map<int, int> seen;',
    mapSet: (k, v) => `seen[${k}] = ${v};`,
    has: k => `seen.count(${k})`,
    get: k => `seen[${k}]`,
    len: 'nums.size()',
    ret: (a, b) => `return {${a}, ${b}};`,
    forRange: cFor('int', 'nums.size()'),
    forEnum: () => 'for (int i = 0; i < nums.size(); i++) {',
    fallback: 'return {};',
  }),
  brace({
    id: 'csharp', name: 'C#', num: 'nums[i]',
    sig: w => `int[] ${pascal(w)}(int[] nums, int target)`,
    decl: (n, e) => `int ${n} = ${e};`,
    mapNew: 'var seen = new Dictionary<int, int>();',
    mapSet: (k, v) => `seen[${k}] = ${v};`,
    has: k => `seen.ContainsKey(${k})`,
    get: k => `seen[${k}]`,
    len: 'nums.Length',
    ret: (a, b) => `return new[] { ${a}, ${b} };`,
    forRange: cFor('int', 'nums.Length'),
    forEnum: () => 'for (int i = 0; i < nums.Length; i++) {',
    fallback: 'return new int[0];',
  }),
  brace({
    id: 'go', name: 'Go', semi: '', paren: false,
    sig: w => `func ${camel(w)}(nums []int, target int) []int`,
    decl: (n, e) => `${n} := ${e}`,
    mapNew: 'seen := map[int]int{}',
    mapSet: (k, v) => `seen[${k}] = ${v}`,
    has: k => `_, ok := seen[${k}]; ok`,
    get: k => `seen[${k}]`,
    len: 'len(nums)',
    ret: (a, b) => `return []int{${a}, ${b}}`,
    forRange: (v, from) => `for ${v} := ${from}; ${v} < len(nums); ${v}++ {`,
    forEnum: () => 'for i, num := range nums {',
    fallback: 'return nil',
  }),
  brace({
    id: 'rust', name: 'Rust', paren: false,
    sig: w => `fn ${w.join('_')}(nums: Vec<i32>, target: i32) -> Vec<i32>`,
    decl: (n, e, mut) => `let ${mut ? 'mut ' : ''}${n} = ${e};`,
    mapNew: 'let mut seen = HashMap::new();',
    mapSet: (k, v) => `seen.insert(${k}, ${v});`,
    has: k => `seen.contains_key(&${k})`,
    get: k => `seen[&${k}]`,
    len: 'nums.len()',
    idx: (e, literal) => (literal ? e : `${e} as i32`),      // indices are usize, the answer is i32
    ret: (a, b) => `return vec![${a}, ${b}];`,
    forRange: (v, from) => `for ${v} in ${from}..nums.len() {`,
    forEnum: () => 'for (i, &num) in nums.iter().enumerate() {',
    fallback: 'vec![]',
  }),
  brace({
    id: 'kotlin', name: 'Kotlin', semi: '',
    sig: w => `fun ${camel(w)}(nums: IntArray, target: Int): IntArray`,
    decl: (n, e, mut) => `${mut ? 'var' : 'val'} ${n} = ${e}`,
    mapNew: 'val seen = HashMap<Int, Int>()',
    mapSet: (k, v) => `seen[${k}] = ${v}`,
    has: k => `${k} in seen`,
    get: k => `seen[${k}]!!`,
    len: 'nums.size',
    ret: (a, b) => `return intArrayOf(${a}, ${b})`,
    forRange: (v, from) => `for (${v} in ${from} until nums.size) {`,
    forEnum: () => 'for ((i, num) in nums.withIndex()) {',
    fallback: 'return intArrayOf()',
  }),
  brace({
    id: 'swift', name: 'Swift', semi: '', paren: false,
    sig: w => `func ${camel(w)}(_ nums: [Int], _ target: Int) -> [Int]`,
    decl: (n, e, mut) => `${mut ? 'var' : 'let'} ${n} = ${e}`,
    mapNew: 'var seen = [Int: Int]()',
    mapSet: (k, v) => `seen[${k}] = ${v}`,
    has: k => `seen[${k}] != nil`,
    get: k => `seen[${k}]!`,
    len: 'nums.count',
    ret: (a, b) => `return [${a}, ${b}]`,
    forRange: (v, from) => `for ${v} in ${from.includes(' ') ? `(${from})` : from}..<nums.count {`,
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
    default: return `${expr(a, L)} ${op} ${expr(b, L)}`;
  }
}

function emit(nodes, depth, L, out) {
  const pad = '    '.repeat(depth);
  const line = (node, t, extra) => out.push({ k: node.k, t: pad + t, run: node.run, ...extra });
  const block = (node, head) => {
    line(node, head, { loop: true, badge: node.badge });
    emit(node.body, depth + 1, L, out);
    if (L.close) out.push({ k: node.k + '.end', t: pad + L.close });
  };
  for (const n of nodes) {
    switch (n.op) {
      case 'decl': line(n, n.type === 'map' ? L.mapNew : L.decl(n.name, expr(n.e, L), !!n.mut)); break;
      case 'mapset': line(n, L.mapSet(expr(n.key, L), expr(n.val, L))); break;
      case 'inc': line(n, L.step(n.name, '+')); break;
      case 'dec': line(n, L.step(n.name, '-')); break;
      case 'ret':
        line(n, L.ret(L.idx(expr(n.a, L), typeof n.a === 'number'), L.idx(expr(n.b, L), typeof n.b === 'number')));
        break;
      case 'while': block(n, L.while(expr(n.cond, L))); break;
      case 'for': block(n, L.forRange(n.v, expr(n.from, L))); break;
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

// -> [{ k, t, run?, loop?, badge?, dim? }] for the projector.
export function render(tree, L) {
  const out = [];
  emit(tree, 0, L, out);
  // Stricter languages need every path to return something. That line belongs
  // to the function, not to the player, so it is shown dimmed.
  if (out.length && L.fallback) out.push({ k: 'frame.ret', t: L.fallback, dim: true });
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

export const signature = (words, L) => L.sig(words);
export const contextLines = (inputs, L) =>
  Object.entries(inputs).map(([name, v]) => `${L.comment} ${name} = ${Array.isArray(v) ? `[${v.join(', ')}]` : v}`);
