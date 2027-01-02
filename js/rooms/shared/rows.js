// Random rows for testing typed solutions. rand(n) gives a whole number from 0 to n - 1.

export const row = (rand, { from, to, min = 2, max = 9 }) =>
  Array.from({ length: min + rand(max - min + 1) }, () => from + rand(to - from + 1));

// Two sum: exactly one pair works, as the question promises. Now and then none does.
export function pairRow(rand, sorted) {
  const none = rand(6) === 0;
  for (;;) {
    const list = row(rand, { from: -9, to: 30 });
    if (sorted) list.sort((a, b) => a - b);
    const a = rand(list.length), b = rand(list.length);
    const target = none ? rand(60) - 15 : list[a] + list[b];
    let pairs = 0;
    list.forEach((x, i) => list.slice(i + 1).forEach(y => { if (x + y === target) pairs++; }));
    if (pairs === (none ? 0 : 1)) return [list, target];
  }
}
