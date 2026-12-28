// Addresses. On the live site every room has its own:
//   /dsa-the-fun-way/two-sum-sorted-array               choose an approach
//   /dsa-the-fun-way/two-sum-sorted-array/brute-force   play it
// A plain local server cannot answer those, so without the <base> that
// deploy.sh adds, the same path goes behind a #.

const base = document.querySelector('base');
const root = base && new URL(base.href).pathname.replace(/\/$/, '');

const clean = p => p.toLowerCase().replace(/^\/+|\/+$/g, '');

// The part after the game's own address: '' is the room list.
// Links from before rooms had addresses (#sorted/brute) still count.
export const here = () => clean(root === null || location.hash.length > 1 ? location.hash.slice(1) : location.pathname.slice(root.length));

const url = path => (root === null ? location.pathname + location.search + (path && '#' + path) : root + (path && '/' + path));

export const setAddress = (path, { replace = false } = {}) => history[replace ? 'replaceState' : 'pushState'](null, '', url(path));

// True when the address bar already shows exactly this path.
export const isAt = path => (root === null ? location.hash.slice(1) === path : !location.hash && location.pathname === url(path));
