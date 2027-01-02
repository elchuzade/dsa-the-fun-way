// The 3D view of every room that is recorded with tape.js. It shows one frame of the
// recording at a time: w says where everything is, want what to tap next.
//
// A mode's stage: { sign (on the door), pitch (camera, degrees), line: [from, to, step] (a number line),
//   birds: { id: { name, tone } }, crates: { id: { name, at } },
//   plates: { id: { name, at, wide, flat } } }

import { openStage, T, V } from '../../engine3d/stage.js';
import { makeFloe, makeDoor, makePenguin, makeCrate, makePlate, makeBlock, makeBar, makeCoin, makeLink, makeHalo, RING, BLOCK } from '../../engine3d/actors.js';

const at = p => V(...p);
const same = (a, b) => a.distanceTo(b) < .02;

export async function mount(host, api, mode, room) {
  const stage = await openStage(host);
  const def = room.stage(mode), all = room.frames(mode);
  let f = null, cheer = 0, moved = -1e9;

  // Everything that will ever be in the room has to fit the picture.
  const pts = [[0, 2.95, -2.2]];
  let front = 1.6, side = 0;
  const reach = (x, y, z) => { pts.push([x, y, z]); front = Math.max(front, z); side = Math.max(side, Math.abs(x)); };
  for (const g of all) {
    for (const i of Object.values(g.w.items)) { const r = (i.w ?? BLOCK * (i.s ?? 1)) / 2; for (const d of [-r, r]) { reach(i.at[0] + d, 0, i.at[2] + .5); reach(i.at[0] + d, i.at[1] + (i.w ? .5 : BLOCK), i.at[2]); } }
    for (const b of Object.values(g.w.birds)) if (b) for (const d of [-.5, .5]) reach(b.at[0] + d, b.at[1] + 1.65, b.at[2]);
  }
  for (const c of Object.values(def.crates ?? {})) for (const d of [-.75, .75]) reach(c.at[0] + d, 0, c.at[2] + .75);
  for (const p of Object.values(def.plates ?? {})) for (const d of [-1, 1]) reach(p.at[0] + d * (p.wide ? 1.9 : 1), 0, p.at[2] + 1.15);
  // Keep only the outermost corners: the camera looks at each of them many times.
  const seen = new Set(), corners = pts.filter(p => { const k = p.map(x => x.toFixed(1)).join(); return !seen.has(k) && seen.add(k); });
  for (const d of [-1, 1]) corners.push([d * (side + .15), 0, 0]);

  makeFloe(stage, front + 1.6);
  const door = stage.add(makeDoor(stage, def.sign));
  door.position.z = -2.2;
  stage.frame(corners, def.pitch ?? 40);

  // ---- the cast ----

  const things = {};               // block, bar or coin by id
  const birds = {}, crates = {}, plates = {}, links = {}, tags = {};
  const halo = stage.add(makeHalo(.62));
  halo.visible = false;

  for (const [id, b] of Object.entries(def.birds ?? {})) {
    const p = birds[id] = makePenguin(stage, b.name, b.tone);
    p.object.visible = false;
    p.lane = -1.05;                // slides behind the row: crates stand in front
    stage.add(p.object);
    touch(id, () => (p.object.visible ? p.middle() : null), 30);
  }
  for (const [id, c] of Object.entries(def.crates ?? {})) {
    const o = crates[id] = makeCrate(stage, c.name);
    o.object.position.copy(at(c.at));
    stage.add(o.object);
    touch(id, () => o.middle(), 44);
  }
  for (const [id, p] of Object.entries(def.plates ?? {})) {
    const o = plates[id] = stage.add(makePlate(p.name));
    o.position.copy(at(p.at));
    const wide = p.flat ? 3.7 : p.wide ? 1.8 : 1;
    o.scale.x = wide; if (p.flat) o.scale.z = .62;
    const sign = o.children.at(-1);
    sign.scale.x = 1 / wide; if (p.flat) sign.scale.z = 1 / .62;
    for (const d of wide > 1 ? [-.9, 0, .9] : [0]) touch(id, () => at(p.at).add(V(d, .2, .5)), 46);
  }
  if (def.line) {
    const [a, b, step] = def.line, z = -1.2;
    for (let n = a; n <= b; n++) {
      const el = stage.label('idx3', () => V((n - (a + b) / 2) * step, 0, z));
      el.textContent = n;
    }
  }
  const bubble = stage.label('bubble3', () => (f?.w.bubble ? at(f.w.bubble.at) : null));

  // ---- tapping ----

  function touch(id, centre, radius) {
    const go = () => tap(id);
    stage.grab({ centre, radius, onTap: go, onBlocked: go });
  }
  function tap(id) {
    // A double tap is not two moves: let the player see what the last one did.
    if (!f || f.solved || performance.now() - moved < 350) return;
    if (!f.want.includes(id)) {
      // A penguin and the block it stands on are one target for a thumb.
      const near = (a, b) => a && b && Math.hypot(a[0] - b[0], a[2] - b[2]) < .5;
      const spot = k => (f.w.items[k] ?? f.w.birds[k])?.at;
      const other = f.want.find(k => near(spot(k), spot(id)));
      if (other) id = other;
      else {
        // A penguin that steps to the wanted block may be tapped too, or the block it is on.
        const to = spot(f.want[0]), after = all[all.indexOf(f) + 1];
        const walks = Object.entries(f.w.birds).some(([b, now]) => now && after && near(after.w.birds[b]?.at, to) && !near(now.at, to) && (b === id || near(now.at, spot(id))));
        if (walks) id = f.want[0];
      }
    }
    api.act({ t: id });
  }

  // ---- one frame ----

  const gone = id => { const o = things[id].o; stage.tweens.delete(o); o.visible = false; };
  function paintItems(first) {
    for (const id of Object.keys(things)) if (!f.w.items[id]) gone(id);
    for (const [id, i] of Object.entries(f.w.items)) {
      let t = things[id];
      const to = at(i.at), scale = i.s ?? 1;
      if (!t) {
        const o = stage.add(i.w ? makeBar(i.v, i.w) : i.coin ? makeCoin(i.v) : makeBlock(i.v));
        t = things[id] = { o };
        o.visible = false;
        touch(id, () => (o.visible ? o.position.clone().add(V(0, (i.w ? .25 : BLOCK / 2) * o.scale.x, .2)) : null), i.w ? 26 : 32);
        if (i.w) for (const d of [-.6, .6]) touch(id, () => (o.visible && f.w.items[id]?.w > 1.4 ? o.position.clone().add(V(d, .25, .2)) : null), 26);
        tags[id] = stage.label('idx3', () => (o.visible && f.w.items[id]?.tag ? o.position.clone().setY(f.w.items[id].at[1]).add(V(0, 0, (BLOCK / 2) * o.scale.x + .2)) : null));
      }
      const { o } = t, fresh = !o.visible;
      o.setText(i.v, i.w);
      const next = f.want[0] === id;
      o.setLook({ ring: next ? RING.amber : i.ring ? RING[i.ring] : null, dashed: next, dim: i.dim ? .55 : 1, glow: !!i.glow });
      tags[id].textContent = i.tag ?? '';
      tags[id].classList.toggle('lit', !!i.lit);
      if (fresh) {
        o.visible = true;
        const from = !first && i.from && things[i.from]?.o;
        o.position.copy(from ? from.position : to); o.scale.setScalar(from ? .9 : scale);
      }
      if (first) { stage.tweens.delete(o); o.position.copy(to); o.scale.setScalar(scale); }
      else if (!same(o.position, to) || Math.abs(o.scale.x - scale) > .01) slide(o, to, scale, fresh);
    }
  }
  // Blocks that trade places in the row go around each other, one in front, one behind.
  function slide(o, to, scale, fresh) {
    const from = o.position.clone();
    if (fresh || Math.abs(from.z - to.z) > .1 || Math.abs(from.y - to.y) > .1) { stage.moveTo(o, { pos: to, scale }, { ms: 440, hop: .5 }); return; }
    const d = Math.sign(to.x - from.x), s0 = o.scale.x;
    stage.tween(o, 460, t => {
      const e = t * t * (3 - 2 * t);
      o.position.lerpVectors(from, to, e);
      o.position.z += d * .98 * Math.sin(Math.PI * e);
      o.scale.setScalar(s0 + (scale - s0) * e);
    });
  }

  function paintBirds(first) {
    for (const [id, p] of Object.entries(birds)) {
      const b = f.w.birds[id], o = p.object;
      if (!b) { stage.tweens.delete(o); o.visible = false; continue; }
      const to = at(b.at);
      p.floor = to.y;
      if (first || !o.visible) { o.visible = true; p.place(to); if (!first) p.jump(); }
      else if (!same(o.position, to) || p.moving()) {
        if (Math.abs(o.position.z - to.z) < .1 && to.z === 0) p.travel(to); else p.hopTo(to, { hop: .9 });
      }
    }
  }

  // Where an arrow starts and ends: at the sides of the two blocks.
  const ends = (id, l) => {
    const a = at(f.w.items[l.from ?? id].at);
    if (l.edge) { const b = at(f.w.items[l.to].at); return [a.setY(.09), b.setY(.09)]; }
    a.y = .46;
    const b = l.to ? at(f.w.items[l.to].at) : null, dir = b ? Math.sign(b.x - a.x) : l.lit ? -1 : 1;
    if (b) b.y = .46;
    return [a.clone().add(V(dir * .47, 0, 0)), b ? b.add(V(-dir * .47, 0, 0)) : a.clone().add(V(dir * .95, 0, 0))];
  };
  function paintLinks(first) {
    for (const [id, l] of Object.entries(f.w.links)) {
      const k = links[id] ??= { o: stage.add(makeLink(!l.edge)), now: null };
      const to = ends(id, l), from = k.now;
      k.o.setLit(!!l.lit);
      k.now = to;
      if (first || !from) { stage.tweens.delete(k.o); k.o.span(...to); continue; }
      if (same(from[0], to[0]) && same(from[1], to[1])) continue;
      stage.tween(k.o, 620, t => {            // swings around in front of its block
        const e = t * t * (3 - 2 * t), out = V(0, 0, Math.sin(Math.PI * e) * .95);
        k.o.span(from[0].clone().lerp(to[0], e).add(out), from[1].clone().lerp(to[1], e).add(out));
      });
    }
  }

  const standing = () => {                    // what the ring on the ice is around
    const id = f?.want[0], p = birds[id];
    if (p?.object.visible) return p.object.position.clone().add(V(p.side, .05, 0));
    return def.plates?.[id] ? at(def.plates[id].at).setY(.2) : null;
  };
  stage.onTick((dt, now) => {
    const p = standing();
    halo.visible = !!p;
    if (!p) return;
    halo.position.copy(p);
    const big = def.plates?.[f.want[0]], k = 1 + Math.sin(now * 4) * .05;
    halo.scale.set(k * (big ? big.flat ? 5.9 : big.wide ? 2.8 : 1.5 : .8), k * (big ? big.flat ? .9 : 1.5 : .8), 1);
  });

  return {
    render(s, fx = {}) {
      const first = f === null, still = first || !!fx.undo, before = f;
      f = room.frame(s);
      clearTimeout(cheer);
      if (!still) moved = performance.now();
      paintItems(still);
      paintBirds(still);
      paintLinks(still);
      for (const [id, c] of Object.entries(crates)) {
        const v = f.w.crates[id] ?? null;
        if (first || v !== (before.w.crates[id] ?? null) || still) c.set(v, !still);
        c.ready = f.want[0] === id;
      }
      const b = f.w.bubble;
      bubble.textContent = b?.text ?? '';
      bubble.classList.toggle('yes', b?.ok === true);
      bubble.classList.toggle('no', b?.ok === false);
      const lead = Object.values(f.w.birds).filter(Boolean).at(-1);
      stage.lean = lead ? Math.max(-1, Math.min(1, lead.at[0] / 4)) : 0;
      door.setOpen(!!f.solved, !first);
      if (f.solved && !first) cheer = setTimeout(() => { for (const p of Object.values(birds)) if (p.object.visible) p.cheering = 2.6; }, 500);
    },
    destroy() { clearTimeout(cheer); stage.close(host); },
  };
}
