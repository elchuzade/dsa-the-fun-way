// Progress lives in localStorage and is written after every move.

const KEY = 'code-rooms-v2';

export function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && typeof d === 'object' && d.rooms) return d;
  } catch { /* start fresh */ }
  return { rooms: {}, sound: false, lang: null };
}

export function save(data) {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* storage full or blocked */ }
}
