// Turns a room's language-neutral program into lines of code in the chosen language.
//
// A room's code(state) returns a list of nodes:
//   { k, op: 'decl', name, e, mut? }            a new variable (crate)
//   { k, op: 'decl', name: 'seen', type: 'map' } a new hash map (wall of cubbyholes)
//   { k, op: 'mapset', key, val }               seen[key] = val
//   { k, op: 'inc' | 'dec', name }              step a pointer
//   { k, op: 'ret', a, b }                      return the pair of indices
//   { k, op: 'swap', a, b, again? }             swap numbers[a] and numbers[b]; again: not the first
//                                               swap of the function, so temp already exists
//   { k, op: 'set', i, e }                      answer[i] = e
//   { k, op: 'push', e } / { k, op: 'popset', e }   stack: push e / answer[popped] = e
//   { k, op: 'call', fn, args }                 call the function itself on numbers
//   { k, op: 'break' } { k, op: 'done' } { k, op: 'retres' }   break / return / return answer
//   { k, op: 'say', text }                      a comment
//   decl also takes type 'res' (zeros, one per element) and 'stack'
//   { k, op: 'while', cond, body }
//   { k, op: 'for', v, from, to?, body }     v runs from `from` to the end of numbers
//   { k, op: 'enum', body }             i and current walk along numbers together
//   { k, op: 'if', branches: [{ k, cond, body }] }   cond null means else
// Any node or branch may carry run: true (the last move ran it).
//
// Expressions are a number, a variable name, or
//   ['len']  ['at', index]  ['+', a, b]  ['-', a, b]
//   ['==' | '<' | '>' | '>=', a, b]  ['has', key]  ['get', key]
//   ['rand', a, b] (a random whole number from a to b, both included)
//   ['and', a, b]  ['filled'] (the stack is not empty)  ['top'] (of the stack)
// The name 'num' means the current element inside an 'enum' loop; it is written as `current`.
//
// More nodes, written with the table in codegen-data.js:
//   { k, op: 'put', to, e }                     to = e, for any place: a name, ['in', ...], ['.', ...]
//   { k, op: 'back', e }                        return e
//   { k, op: 'list', name, of, stack? }         an empty list that grows
//   { k, op: 'zeros', name, size, bool? }       a list of zeros (or false)
//   { k, op: 'nil', name, ty }                  a variable that points to nothing yet
//   { k, op: 'add', list, e } { k, op: 'drop', list, i }   append / remove position i
//   { k, op: 'pop', to, ty? }                   take the top of the stack; ty: to is new
//   { k, op: 'sortnums' | 'sortpairs', list }   the built-in sort
//   { k, op: 'each', v, list, body }            v is every item of list in turn
//   decl takes ty: 'node' | 'tree' | 'bool' where a language wants the type
//   as: { rust: 'line' or [lines] } on any node or branch replaces its text in that language
// and expressions
//   ['in', list, i]  ['li', list, i] (a list that grows)  ['size', list, grows?]  ['last', list]
//   ['full', list]  ['bare', list]  ['.', block, field]  ['dot', block, field] (never nothing)
//   ['some', block]  ['none']  ['or', a, b]  ['not', x]  ['yes']  ['no']
//   ['max', a, b]  ['min', a, b]  ['mid', a, b]  ['pair', a, b]  ['self', fn, ...args]
//
// To add a language, add an entry to LANGS and to DATA. The shapes a function can have are in SHAPES.

import { DATA } from './codegen-data.js';

// A room may also say params and ret itself (meta.params, meta.ret).
// meta.shape -> [parameters as [name, type], what it returns]
// arr = array to read, marr = array changed in place, idx = an index
const SHAPES = {
  pair: [[['numbers', 'arr'], ['target', 'int']], 'arr'],
  sort: [[['numbers', 'marr']], 'void'],
  range: [[['numbers', 'marr'], ['start', 'idx'], ['end', 'idx']], 'void'],
  each: [[['numbers', 'arr']], 'arr'],
};

const camel = w => w[0] + w.slice(1).map(x => x[0].toUpperCase() + x.slice(1)).join('');
const snake = w => w.join('_');
const pascal = w => w.map(x => x[0].toUpperCase() + x.slice(1)).join('');

// int[] twoSum(int[] numbers, int target)
const cHead = (n, ps, r) => `${r} ${n}(${ps.map(p => `${p[1]} ${p[0]}`).join(', ')})`;

// Shared defaults for languages with braces.
const brace = o => {
  const c = o.paren === false ? x => x : x => `(${x})`;
  return {
    comment: '//', close: '}', num: 'current', and: '&&', idx: e => e,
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

const jsRand = (a, b) => `${a} + Math.floor(Math.random() * (${b} - ${a} + 1))`;

export const LANGS = [
  {
    id: 'python', name: 'Python', comment: '#', close: null, num: 'current', idx: e => e,
    fnName: snake, types: null,
    fn: (n, ps) => `def ${n}(${ps.map(p => p[0]).join(', ')}):`,
    rand: (a, b) => `random.randint(${a}, ${b})`, randNote: 'Needs "import random" at the top of the file.',
    swap: (a, b) => [`${a}, ${b} = ${b}, ${a}`],
    resNew: '[0] * len(numbers)', stackNew: 'stack = []',
    filled: 'stack', top: 'stack[-1]', and: 'and', push: e => `stack.append(${e})`, pop: e => [`answer[stack.pop()] = ${e}`],
    decl: (n, e) => `${n} = ${e}`,
    mapNew: 'seen = {}',
    mapSet: (k, v) => `seen[${k}] = ${v}`,
    has: k => `${k} in seen`,
    get: k => `seen[${k}]`,
    len: 'len(numbers)',
    ret: (a, b) => `return [${a}, ${b}]`,
    step: (n, op) => `${n} ${op}= 1`,
    while: c => `while ${c}:`,
    if: c => `if ${c}:`,
    elif: c => `elif ${c}:`,
    else: () => 'else:',
    forRange: (v, from, to) => (from === '0' ? `for ${v} in range(${to}):` : `for ${v} in range(${from}, ${to}):`),
    forEnum: () => 'for i, current in enumerate(numbers):',
    fallback: null,
  },
  brace({
    id: 'javascript', name: 'JavaScript',
    fnName: camel,
    fn: (n, ps) => `function ${n}(${ps.map(p => p[0]).join(', ')})`,
    rand: jsRand,
    swap: (a, b) => [`[${a}, ${b}] = [${b}, ${a}];`],
    resNew: 'new Array(numbers.length).fill(0)', stackNew: 'const stack = [];',
    filled: 'stack.length', top: 'stack.at(-1)', push: e => `stack.push(${e});`, pop: e => [`answer[stack.pop()] = ${e};`],
    decl: (n, e, mut) => `${mut ? 'let' : 'const'} ${n} = ${e};`,
    mapNew: 'const seen = new Map();',
    mapSet: (k, v) => `seen.set(${k}, ${v});`,
    has: k => `seen.has(${k})`,
    get: k => `seen.get(${k})`,
    len: 'numbers.length',
    ret: (a, b) => `return [${a}, ${b}];`,
    forRange: cFor('let'),
    forEnum: () => 'for (const [i, current] of numbers.entries()) {',
    fallback: null,
  }),
  brace({
    id: 'typescript', name: 'TypeScript',
    fnName: camel, types: { arr: 'number[]', marr: 'number[]', int: 'number', idx: 'number', void: 'void' },
    fn: (n, ps, r) => `function ${n}(${ps.map(p => p.join(': ')).join(', ')}): ${r}`,
    rand: jsRand,
    swap: (a, b) => [`[${a}, ${b}] = [${b}, ${a}];`],
    resNew: 'new Array(numbers.length).fill(0)', stackNew: 'const stack: number[] = [];',
    filled: 'stack.length', top: 'stack.at(-1)!', push: e => `stack.push(${e});`, pop: e => [`answer[stack.pop()!] = ${e};`],
    decl: (n, e, mut) => `${mut ? 'let' : 'const'} ${n} = ${e};`,
    mapNew: 'const seen = new Map<number, number>();',
    mapSet: (k, v) => `seen.set(${k}, ${v});`,
    has: k => `seen.has(${k})`,
    get: k => `seen.get(${k})!`,
    len: 'numbers.length',
    ret: (a, b) => `return [${a}, ${b}];`,
    forRange: cFor('let'),
    forEnum: () => 'for (const [i, current] of numbers.entries()) {',
    fallback: 'return [];',
  }),
  brace({
    id: 'java', name: 'Java', num: 'numbers[i]',
    fnName: camel, types: { arr: 'int[]', marr: 'int[]', int: 'int', idx: 'int', void: 'void' },
    fn: cHead,
    rand: (a, b) => `${a} + (int) (Math.random() * (${b} - ${a} + 1))`,
    swap: (a, b, i, j, again) => [`${again ? '' : 'int '}temp = ${a};`, `${a} = ${b};`, `${b} = temp;`],
    resNew: 'new int[numbers.length]', resType: 'int[]', stackNew: 'Deque<Integer> stack = new ArrayDeque<>();',
    filled: '!stack.isEmpty()', top: 'stack.peek()', push: e => `stack.push(${e});`, pop: e => [`answer[stack.pop()] = ${e};`],
    decl: (n, e, mut, type = 'int') => `${type} ${n} = ${e};`,
    mapNew: 'Map<Integer, Integer> seen = new HashMap<>();',
    mapSet: (k, v) => `seen.put(${k}, ${v});`,
    has: k => `seen.containsKey(${k})`,
    get: k => `seen.get(${k})`,
    len: 'numbers.length',
    ret: (a, b) => `return new int[]{${a}, ${b}};`,
    forRange: cFor('int'),
    forEnum: () => 'for (int i = 0; i < numbers.length; i++) {',
    fallback: 'return new int[0];',
  }),
  brace({
    id: 'cpp', name: 'C++', num: 'numbers[i]',
    fnName: camel, types: { arr: 'vector<int>&', marr: 'vector<int>&', int: 'int', idx: 'int', void: 'void' },
    fn: (n, ps, r) => cHead(n, ps, r.replace('&', '')),
    rand: (a, b) => `${a} + rand() % (${b} - ${a} + 1)`,
    swap: (a, b) => [`swap(${a}, ${b});`],
    resNew: null, resLine: 'vector<int> answer(numbers.size());', stackNew: 'vector<int> stack;',
    filled: '!stack.empty()', top: 'stack.back()', push: e => `stack.push_back(${e});`, pop: e => [`answer[stack.back()] = ${e};`, 'stack.pop_back();'],
    decl: (n, e, mut, type = 'int') => `${type} ${n} = ${e};`,
    mapNew: 'unordered_map<int, int> seen;',
    mapSet: (k, v) => `seen[${k}] = ${v};`,
    has: k => `seen.count(${k})`,
    get: k => `seen[${k}]`,
    len: 'numbers.size()',
    ret: (a, b) => `return {${a}, ${b}};`,
    forRange: cFor('int'),
    forEnum: () => 'for (int i = 0; i < numbers.size(); i++) {',
    fallback: 'return {};',
  }),
  brace({
    id: 'csharp', name: 'C#', num: 'numbers[i]',
    fnName: pascal, types: { arr: 'int[]', marr: 'int[]', int: 'int', idx: 'int', void: 'void' },
    fn: cHead,
    rand: (a, b) => `Random.Shared.Next(${a}, ${b} + 1)`,
    swap: (a, b) => [`(${a}, ${b}) = (${b}, ${a});`],
    resNew: 'new int[numbers.Length]', resType: 'int[]', stackNew: 'var stack = new Stack<int>();',
    filled: 'stack.Count > 0', top: 'stack.Peek()', push: e => `stack.Push(${e});`, pop: e => [`answer[stack.Pop()] = ${e};`],
    decl: (n, e, mut, type = 'int') => `${type} ${n} = ${e};`,
    mapNew: 'var seen = new Dictionary<int, int>();',
    mapSet: (k, v) => `seen[${k}] = ${v};`,
    has: k => `seen.ContainsKey(${k})`,
    get: k => `seen[${k}]`,
    len: 'numbers.Length',
    ret: (a, b) => `return new[] { ${a}, ${b} };`,
    forRange: cFor('int'),
    forEnum: () => 'for (int i = 0; i < numbers.Length; i++) {',
    fallback: 'return new int[0];',
  }),
  brace({
    id: 'go', name: 'Go', semi: '', paren: false,
    while: x => `for ${x} {`,                                // Go has no while
    fnName: camel, types: { arr: '[]int', marr: '[]int', int: 'int', idx: 'int', void: '' },
    fn: (n, ps, r) => `func ${n}(${ps.map(p => p.join(' ')).join(', ')}) ${r}`.trim(),
    rand: (a, b) => `${a} + rand.Intn(${b}-${a}+1)`, randNote: 'Needs the "math/rand" import.',
    swap: (a, b) => [`${a}, ${b} = ${b}, ${a}`],
    resNew: 'make([]int, len(numbers))', stackNew: 'stack := []int{}',
    filled: 'len(stack) > 0', top: 'stack[len(stack)-1]', push: e => `stack = append(stack, ${e})`, pop: e => [`answer[stack[len(stack)-1]] = ${e}`, 'stack = stack[:len(stack)-1]'],
    decl: (n, e) => `${n} := ${e}`,
    mapNew: 'seen := map[int]int{}',
    mapSet: (k, v) => `seen[${k}] = ${v}`,
    has: k => `_, found := seen[${k}]; found`,
    get: k => `seen[${k}]`,
    len: 'len(numbers)',
    ret: (a, b) => `return []int{${a}, ${b}}`,
    forRange: (v, from, to) => `for ${v} := ${from}; ${v} < ${to}; ${v}++ {`,
    forEnum: () => 'for i, current := range numbers {',
    fallback: 'return nil',
  }),
  brace({
    id: 'rust', name: 'Rust', paren: false,
    fnName: snake, varRes: true, types: { arr: 'Vec<i32>', marr: '&mut Vec<i32>', int: 'i32', idx: 'usize', void: '' },
    fn: (n, ps, r) => `fn ${n}(${ps.map(p => p.join(': ')).join(', ')})${r ? ` -> ${r}` : ''}`,
    rand: (a, b) => `rand::random_range(${a}..=${b})`, randNote: 'Needs the "rand" crate.',
    swap: (a, b, i, j) => [`numbers.swap(${i}, ${j});`],
    resNew: 'vec![0; numbers.len()]', stackNew: 'let mut stack: Vec<usize> = Vec::new();',
    before: e => `${e}.saturating_sub(1)`,                   // an index cannot go below 0
    filled: '!stack.is_empty()', top: 'stack[stack.len() - 1]', push: e => `stack.push(${e});`, pop: e => [`answer[stack.pop().unwrap()] = ${e};`],
    decl: (n, e, mut) => `let ${mut ? 'mut ' : ''}${n} = ${e};`,
    mapNew: 'let mut seen = HashMap::new();',
    mapSet: (k, v) => `seen.insert(${k}, ${v});`,
    has: k => `seen.contains_key(&${k})`,
    get: k => `seen[&${k}]`,
    len: 'numbers.len()',
    idx: (e, literal) => (literal ? e : `${e} as i32`),      // indices are usize, the answer is i32
    ret: (a, b) => `return vec![${a}, ${b}];`,
    forRange: (v, from, to) => `for ${v} in ${from}..${to.includes(' ') ? `(${to})` : to} {`,
    forEnum: () => 'for (i, &current) in numbers.iter().enumerate() {',
    fallback: 'vec![]',
  }),
  brace({
    id: 'kotlin', name: 'Kotlin', semi: '',
    fnName: camel, types: { arr: 'IntArray', marr: 'IntArray', int: 'Int', idx: 'Int', void: '' },
    fn: (n, ps, r) => `fun ${n}(${ps.map(p => p.join(': ')).join(', ')})${r ? `: ${r}` : ''}`,
    rand: (a, b) => `(${a}..${b}).random()`,
    swap: (a, b) => [`${a} = ${b}.also { ${b} = ${a} }`],
    resNew: 'IntArray(numbers.size)', stackNew: 'val stack = ArrayDeque<Int>()',
    filled: 'stack.isNotEmpty()', top: 'stack.last()', push: e => `stack.addLast(${e})`, pop: e => [`answer[stack.removeLast()] = ${e}`],
    decl: (n, e, mut) => `${mut ? 'var' : 'val'} ${n} = ${e}`,
    mapNew: 'val seen = HashMap<Int, Int>()',
    mapSet: (k, v) => `seen[${k}] = ${v}`,
    has: k => `${k} in seen`,
    get: k => `seen[${k}]!!`,
    len: 'numbers.size',
    ret: (a, b) => `return intArrayOf(${a}, ${b})`,
    forRange: (v, from, to) => `for (${v} in ${from} until ${to}) {`,
    forEnum: () => 'for ((i, current) in numbers.withIndex()) {',
    fallback: 'return intArrayOf()',
  }),
  brace({
    id: 'swift', name: 'Swift', semi: '', paren: false,
    fnName: camel, varRes: true, types: { arr: '[Int]', marr: 'inout [Int]', int: 'Int', idx: 'Int', void: '' },
    fn: (n, ps, r) => `func ${n}(${ps.map(p => '_ ' + p.join(': ')).join(', ')})${r ? ` -> ${r}` : ''}`,
    rand: (a, b) => `Int.random(in: ${a}...${b})`,
    swap: (a, b, i, j) => [`numbers.swapAt(${i}, ${j})`], callNums: '&numbers',
    resNew: '[Int](repeating: 0, count: numbers.count)', stackNew: 'var stack = [Int]()',
    filled: '!stack.isEmpty', top: 'stack.last!', push: e => `stack.append(${e})`, pop: e => [`answer[stack.removeLast()] = ${e}`],
    decl: (n, e, mut) => `${mut ? 'var' : 'let'} ${n} = ${e}`,
    mapNew: 'var seen = [Int: Int]()',
    mapSet: (k, v) => `seen[${k}] = ${v}`,
    has: k => `seen[${k}] != nil`,
    get: k => `seen[${k}]!`,
    len: 'numbers.count',
    ret: (a, b) => `return [${a}, ${b}]`,
    forRange: (v, from, to) => `for ${v} in ${from.includes(' ') ? `(${from})` : from}..<${to.includes(' ') ? `(${to})` : to} {`,
    forEnum: () => 'for (i, current) in numbers.enumerated() {',
    fallback: 'return []',
  }),
];

export const langById = id => LANGS.find(l => l.id === id) || LANGS[0];

export function expr(x, L) {
  if (typeof x === 'number') return String(x);
  if (typeof x === 'string') return x === 'num' ? L.num : x;
  const [op, a, b] = x;
  switch (op) {
    case 'len': return L.len;
    case 'at': return `numbers[${expr(a, L)}]`;
    case 'has': return L.has(expr(a, L));
    case 'get': return L.get(expr(a, L));
    case 'and': return `${expr(a, L)} ${L.and} ${expr(b, L)}`;
    case 'rand': return L.rand(expr(a, L), expr(b, L));
    case 'filled': return L.filled;
    case 'top': return L.top;
    case 'in': return `${expr(a, L)}[${expr(b, L)}]`;
    case 'size': return DATA[L.id].size(expr(a, L), b);
    case 'self': return `${L.fnName(a)}(${x.slice(2).map(e => expr(e, L)).join(', ')})`;
    case '.': return DATA[L.id].field(expr(a, L), b);
    case 'dot': return DATA[L.id].dot(expr(a, L), b);
    case 'or': return `${expr(a, L)} ${DATA[L.id].or} ${expr(b, L)}`;
    case 'none': case 'yes': case 'no': return DATA[L.id][op];
    case 'li': case 'last': case 'full': case 'bare': case 'some': case 'not': case 'max': case 'min': case 'mid': case 'pair':
      return DATA[L.id][op](...x.slice(1).map(e => expr(e, L)));
    default: return `${expr(a, L)} ${op} ${expr(b, L)}`;
  }
}

function emit(nodes, depth, L, out) {
  const pad = '    '.repeat(depth), D = DATA[L.id];
  const line = (node, t, extra) => out.push({ k: node.k, t: pad + t, run: node.run, node, ...extra });
  // Some languages need several lines for one step: they share its key ('k', 'k~1', ...).
  const lines = (node, all) => all.forEach((t, i) => line({ ...node, k: i ? `${node.k}~${i}` : node.k }, t));
  const end = L.comment === '#' ? '' : L.semi ?? ';';
  const decl = n => {
    if (n.type === 'map') return L.mapNew;
    if (n.type === 'stack') return L.stackNew;
    if (n.type === 'res') return L.resLine ?? L.decl('answer', L.resNew, !!L.varRes, L.resType);
    return L.decl(n.name, expr(n.e, L), !!n.mut, n.ty && D.types?.[n.ty]);
  };
  const block = (node, head) => {
    line(node, node.as?.[L.id] ?? head, { loop: true });
    emit(node.body, depth + 1, L, out);
    if (L.close) out.push({ k: node.k + '.end', t: pad + L.close, node, end: 'loop' });
  };
  for (const n of nodes) {
    if (n.as?.[L.id] && !n.body) { lines(n, [n.as[L.id]].flat()); continue; }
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
        lines(n, L.swap(`numbers[${i}]`, `numbers[${j}]`, i, j, n.again));
        break;
      }
      case 'set': line(n, `answer[${expr(n.i, L)}] = ${expr(n.e, L)}${end}`); break;
      case 'push': line(n, L.push(expr(n.e, L))); break;
      case 'popset': lines(n, L.pop(expr(n.e, L))); break;
      case 'call': {
        const args = n.args.map(a => (L.before && a[0] === '-' ? L.before(expr(a[1], L)) : expr(a, L)));
        line(n, `${L.fnName(n.fn)}(${[L.callNums ?? 'numbers', ...args].join(', ')})${end}`);
        break;
      }
      case 'break': line(n, 'break' + end); break;
      case 'done': line(n, 'return' + end); break;
      case 'retres': line(n, 'return answer' + end); break;
      case 'put': line(n, `${expr(n.to, L)} = ${expr(n.e, L)}${end}`); break;
      case 'back': line(n, `return ${expr(n.e, L)}${end}`); break;
      case 'list': line(n, D.list(n.name, n.of, n.stack)); break;
      case 'zeros': line(n, D.zeros(n.name, expr(n.size, L), n.bool)); break;
      case 'nil': line(n, D.nil(n.name, D.types?.[n.ty])); break;
      case 'add': line(n, D.add(expr(n.list, L), expr(n.e, L))); break;
      case 'drop': line(n, D.drop(expr(n.list, L), expr(n.i, L))); break;
      case 'sortnums': line(n, D.sortNums(n.list)); break;
      case 'sortpairs': line(n, D.sortPairs(n.list)); break;
      case 'pop': {
        // Where a stack cannot hand over its top in one go, look first and then remove.
        const set = e => (n.ty ? L.decl(n.to, e, false, D.types?.[n.ty]) : `${expr(n.to, L)} = ${e}${end}`);
        lines(n, D.pop ? [set(D.pop)] : L.id === 'go' ? [set(L.top), 'stack = stack[:len(stack)-1]'] : [set(L.top), 'stack.pop_back();']);
        break;
      }
      case 'each': block(n, D.each(n.v, expr(n.list, L))); break;
      case 'say': line(n, `${L.comment} ${n.text}`); break;
      case 'while': block(n, L.while(expr(n.cond, L))); break;
      case 'for': block(n, L.forRange(n.v, expr(n.from, L), n.to === undefined ? L.len : expr(n.to, L))); break;
      case 'enum': block(n, L.forEnum()); break;
      case 'if':
        n.branches.forEach((b, i) => {
          const head = b.as?.[L.id] ?? (i === 0 ? L.if(expr(b.cond, L)) : b.cond ? L.elif(expr(b.cond, L)) : L.else());
          line(b, head, { branch: i });
          emit(b.body, depth + 1, L, out);
        });
        if (L.close) out.push({ k: n.k + '.end', t: pad + L.close, node: n, end: 'if' });
        break;
    }
  }
}

// -> [{ k, t, node, run?, loop?, dim?, end?, branch? }] for the projector.
export function render(tree, L, meta) {
  const out = [];
  emit(tree, 0, L, out);
  // Stricter languages need every path to return something. That line belongs
  // to the function, not to the player, so it is shown dimmed.
  if (out.length && needsFallback(meta, L)) out.push({ k: 'frame.ret', t: fallbackOf(meta, L), dim: true });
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

// Most functions always finish with a return. Two sum can end without an answer; a room with
// its own shape says so with open: true, and its last line is then return -1.
export const needsFallback = (meta, L) => (meta.open || (meta.shape ?? 'pair') === 'pair') && !!L.fallback;
export const fallbackOf = (meta, L) => (!needsFallback(meta, L) ? null : meta.open ? `return -1${L.semi ?? ';'}` : L.fallback);

export const signature = (meta, L) => {
  const [params, ret] = meta.params ? [meta.params, meta.ret] : SHAPES[meta.shape ?? 'pair'], t = L.types && { view: L.types.arr, ...L.types, ...DATA[L.id].types };
  return L.fn(L.fnName(meta.fn), params.map(([n, k]) => [n, t?.[k]]), t?.[ret]);
};
export const contextLines = (inputs, L) =>
  Object.entries(inputs).map(([name, v]) => `${L.comment} ${name} = ${Array.isArray(v) ? JSON.stringify(v).replace(/,/g, ', ') : v}`);
