// The objects rooms are built from. Each one means the same thing in every room:
//   ice block = array element, penguin = pointer, crate = variable,
//   door = the goal, cubby wall = hash map.

import { T, V, canvasTexture, dice, penguinModel } from './stage.js';
import { RoundedBoxGeometry } from '../vendor/three/RoundedBoxGeometry.js';

export const BLOCK = .92, GAP = 1.06;
const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';
const TONE = { left: '#22c3ab', right: '#ff7a58' };
export const RING = { left: '#1fd0b6', right: '#ff7a58', amber: '#ffb52e', bad: '#ff4d6a' };

const mesh = (geo, mat, x = 0, y = 0, z = 0) => {
  const m = new T.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
};
const ice = (color = '#a9d3f7', extra = {}) => new T.MeshStandardMaterial({ color, roughness: .16, metalness: 0, envMapIntensity: 1.2, ...extra });

// ---- the floe everything stands on ------------------------------------------

export function makeFloe(stage, front) {
  const r = dice(23), pts = [];
  const back = -3.4, hw = 5.3, cz = (front + back) / 2, hz = (front - back) / 2;
  for (let i = 0; i < 26; i++) {
    const a = i / 26 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    const k = 1 / Math.max(Math.abs(c) ** 5 + Math.abs(s) ** 5, .001) ** .2;     // a rounded square
    pts.push(new T.Vector2(c * k * hw * (.95 + r() * .09), -(cz + s * k * hz * (.95 + r() * .08))));
  }
  const geo = new T.ExtrudeGeometry(new T.Shape(pts), { depth: .5, bevelEnabled: true, bevelSize: .16, bevelThickness: .14, bevelSegments: 3 });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -.64, 0);
  const map = canvasTexture(1024, 1024, (g, w, h) => {
    g.fillStyle = '#86aee0'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      const x = r() * w, y = r() * h, s = 40 + r() * 130;
      const f = g.createRadialGradient(x, y, 0, x, y, s);
      f.addColorStop(0, r() > .5 ? 'rgba(205,228,250,.34)' : 'rgba(70,115,190,.30)'); f.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = f; g.fillRect(x - s, y - s, s * 2, s * 2);
    }
    for (let i = 0; i < 16; i++) {                     // cracks
      let x = r() * w, y = r() * h, a = r() * 7;
      g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 1 + r() * 2.2;
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 7; k++) { a += (r() - .5) * .9; x += Math.cos(a) * 45; y += Math.sin(a) * 45; g.lineTo(x, y); }
      g.stroke();
    }
  });
  map.wrapS = map.wrapT = T.MirroredRepeatWrapping;
  map.repeat.set(.095, .095);
  const f = new T.Mesh(geo, ice('#ffffff', { map, roughness: .28 }));
  f.receiveShadow = true;
  stage.mirror(f);
  return stage.add(f);
}

// ---- ice block ---------------------------------------------------------------

// A block can get another text later: setText(n).
export function makeBlock(n) {
  const o = new T.Group();
  const mat = ice();
  const cube = mesh(new RoundedBoxGeometry(BLOCK, BLOCK, BLOCK, 3, .1), mat, 0, BLOCK / 2, 0);
  const front = canvasTexture(256, 256, () => {}), top = canvasTexture(128, 128, () => {});
  const fm = new T.MeshBasicMaterial({ map: front, transparent: true, depthWrite: false, toneMapped: false });
  const tm = new T.MeshBasicMaterial({ map: top, transparent: true, depthWrite: false, toneMapped: false });
  const a = new T.Mesh(new T.PlaneGeometry(BLOCK, BLOCK), fm);
  a.position.set(0, BLOCK / 2, BLOCK / 2 + .006);
  const b = new T.Mesh(new T.PlaneGeometry(BLOCK, BLOCK), tm);
  b.rotation.x = -Math.PI / 2;
  b.position.y = BLOCK + .006;
  o.add(cube, a, b);

  const border = (g, w, ring, dashed) => {
    if (!ring) return;
    g.strokeStyle = ring; g.lineWidth = w * .075;
    if (dashed) g.setLineDash([w * .13, w * .09]);
    g.beginPath(); g.roundRect(w * .055, w * .055, w * .89, w * .89, w * .12); g.stroke();
    g.setLineDash([]);
  };
  let shown = '';
  // look: { ring, dashed, dim: 0..1, glow }
  o.setLook = ({ ring = null, dashed = false, dim = 1, glow = false } = {}) => {
    const key = [ring, dashed, dim, glow].join();
    if (key === shown) return;
    shown = key;
    front.redraw((g, w) => {
      border(g, w, ring, dashed);
      g.fillStyle = glow ? '#6b3d00' : '#12254f';
      g.font = `800 ${String(n).length > 1 ? 128 : 148}px ${MONO}`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(n, w / 2, w / 2 + 8);
    });
    top.redraw((g, w) => border(g, w, ring, dashed));
    mat.color.set(glow ? '#ffd980' : '#a6d6ff').multiplyScalar(dim);
    mat.emissive.set(glow ? '#ff9a1f' : '#2f8be0');
    mat.emissiveIntensity = glow ? .45 : .2 * dim;
  };
  o.setText = text => { if (text !== n) { n = text; shown = ''; } };
  o.setLook();
  return o;
}

// A long floe: an interval on a number line, this wide.
export function makeBar(text, width) {
  const o = new T.Group(), H = .46, D = .5;
  const mat = ice(), cube = mesh(new T.BufferGeometry(), mat, 0, H / 2, 0);
  const face = canvasTexture(256, 128, () => {});
  const label = new T.Mesh(new T.PlaneGeometry(.9, .45), new T.MeshBasicMaterial({ map: face, transparent: true, depthWrite: false, toneMapped: false }));
  label.rotation.x = -Math.PI / 2; label.position.y = H + .007;
  const edge = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ toneMapped: false }));
  o.add(edge, cube, label);
  let w = 0, shown = '';
  o.setText = (t, size) => {
    text = t;
    if (size === w) return;
    w = size;
    cube.geometry.dispose(); edge.geometry.dispose();
    cube.geometry = new RoundedBoxGeometry(w - .06, H, D, 3, .1);
    edge.geometry = new RoundedBoxGeometry(w + .08, .1, D + .14, 2, .05);
  };
  o.setLook = ({ ring = null, dim = 1, glow = false } = {}) => {
    const key = [text, ring, dim, glow].join();
    if (key === shown) return;
    shown = key;
    face.redraw((g, a, b) => { g.fillStyle = glow ? '#6b3d00' : '#12254f'; g.font = `800 ${text.length > 3 ? 84 : 96}px ${MONO}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, a / 2, b / 2 + 6); });
    edge.visible = !!ring;
    if (ring) edge.material.color.set(ring);
    mat.color.set(glow ? '#ffd980' : '#a6d6ff').multiplyScalar(dim);
    mat.emissive.set(glow ? '#ff9a1f' : '#2f8be0');
    mat.emissiveIntensity = glow ? .45 : .2 * dim;
  };
  o.setText(text, width);
  o.setLook();
  return o;
}

export function makeCoin(n) {
  const o = new T.Group(), R = .5;
  const gold = new T.MeshStandardMaterial({ color: '#ffbf3d', roughness: .25, metalness: .3, envMapIntensity: 1.2 });
  const body = mesh(new T.CylinderGeometry(R, R, .2, 40), gold, 0, R, 0);
  body.rotation.x = Math.PI / 2;
  const face = new T.Mesh(new T.PlaneGeometry(.9, .9), new T.MeshBasicMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    map: canvasTexture(192, 192, (g, w) => { g.fillStyle = '#5a3300'; g.font = `800 120px ${MONO}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, w / 2, w / 2 + 6); }),
  }));
  face.position.set(0, R, .107);
  const rim = new T.Mesh(new T.TorusGeometry(R + .03, .05, 10, 44), new T.MeshBasicMaterial({ toneMapped: false }));
  rim.position.y = R;
  o.add(body, face, rim);
  o.setText = () => {};
  o.setLook = ({ ring = null, glow = false } = {}) => {
    rim.visible = !!ring || glow;
    rim.material.color.set(ring ?? '#ffffff');
    gold.emissive.set(glow ? '#ff8a00' : '#000000'); gold.emissiveIntensity = .45;
  };
  o.setLook();
  return o;
}

// What joins two blocks: an arrow that says what comes next, or a plain bridge.
export function makeLink(arrow) {
  const o = new T.Group(), UP = V(0, 1, 0);
  const mat = new T.MeshStandardMaterial({ color: arrow ? '#ffb52e' : '#dcefff', roughness: .4 });
  const rod = mesh(arrow ? new T.CylinderGeometry(.055, .055, 1, 12) : new T.BoxGeometry(.24, 1, .1), mat);
  o.add(rod);
  const tip = arrow ? mesh(new T.ConeGeometry(.16, .3, 18), mat) : null;
  if (tip) o.add(tip);
  o.span = (a, b) => {
    const d = b.clone().sub(a), len = Math.max(.01, d.length()), dir = d.clone().normalize(), q = new T.Quaternion().setFromUnitVectors(UP, dir);
    const body = Math.max(.01, len - (tip ? .26 : 0));
    rod.position.copy(a).addScaledVector(dir, body / 2); rod.quaternion.copy(q); rod.scale.y = body;
    if (tip) { tip.position.copy(b).addScaledVector(dir, -.15); tip.quaternion.copy(q); }
  };
  o.setLit = lit => mat.color.set(lit ? '#22c3ab' : arrow ? '#ffb52e' : '#dcefff');
  return o;
}

// The thing to tap next, where an outline of its own is not possible: a ring on the ice.
export function makeHalo(r) {
  const m = new T.Mesh(new T.TorusGeometry(r, .055, 10, 48), new T.MeshBasicMaterial({ color: RING.amber, toneMapped: false }));
  m.rotation.x = -Math.PI / 2;
  return m;
}

// ---- penguin -------------------------------------------------------------------
// The model comes from Blender (art/penguin.blend). It is animated here by moving
// its named parts, so a different model with the same names just works.

const SIZE = .92;               // the model is about 1.35 tall

export function makePenguin(stage, name, tone) {
  const o = new T.Group();
  const m = penguinModel.clone(true);
  const part = {};
  m.traverse(c => {
    part[c.name] = c;
    if (!c.isMesh) return;
    c.userData.shared = true;
    c.castShadow = true;
    if (c.material.name === 'Scarf') { c.material = c.material.clone(); c.material.color.set(TONE[tone]); }
  });
  m.scale.setScalar(SIZE);
  o.add(m);
  const rest = {};
  for (const k of ['Body', 'Head', 'WingL', 'WingR', 'FootL', 'FootR'])
    rest[k] = { p: part[k].position.clone(), r: part[k].rotation.clone() };

  part.Head.rotation.order = 'ZXY';
  m.rotation.order = 'YXZ';       // turn first, then tip forward onto the belly

  // lane: how far in front of the row (z) it slides on long trips.
  const p = { object: o, asleep: false, held: false, cheering: 0, look: 0, side: 0, lane: 1.62 };
  let belly = 0, wantBelly = 0, trip = false, yaw = 0, wantYaw = 0, phase = tone === 'left' ? 0 : 2, blink = 2 + phase, sleep = 0, air = 0, squash = 0, turn = 0, side = 0;

  // Turn towards where it is going, jump, land with a squash, and face front again.
  p.hopTo = (pos, { ms = 430, hop = .75 } = {}) => {
    const dx = pos.x - o.position.x;
    trip = false; wantBelly = 0;
    wantYaw = Math.abs(dx) > .05 ? Math.sign(dx) * Math.min(1.2, .7 + Math.abs(dx) * .3) : 0;
    const far = Math.min(1.5, 1 + Math.abs(dx) * .05);
    air = 1;
    stage.moveTo(o, { pos }, { ms: ms * far, hop, done: () => { air = 0; squash = 1; wantYaw = 0; } });
  };
  // One or two blocks away: a jump. Further: hop down, slide along the ice on
  // the belly, stand up, and jump up onto the block.
  p.travel = pos => {
    const x0 = o.position.x, dir = Math.sign(pos.x - x0) || 1;
    if (Math.round(Math.abs(pos.x - x0) / GAP) <= 2) return p.hopTo(pos);
    trip = true;
    const down = V(x0 + dir * .45, 0, p.lane), end = V(pos.x, 0, p.lane);
    const step = (to, opts, next) => stage.moveTo(o, to, { ...opts, done: next });
    wantYaw = dir * Math.PI / 2; air = 1;
    step({ pos: down }, { ms: 380, hop: .45 }, () => {
      air = 0; wantBelly = 1;
      step({ pos: end }, { ms: 420 + Math.abs(end.x - down.x) * 130 }, () => {
        wantBelly = 0; wantYaw = p.lane > 0 ? dir * Math.PI : 0;
        stage.tween(o, 380, t => {               // back on its feet, facing its block
          if (t < 1) return;
          air = 1;
          step({ pos }, { ms: 460, hop: .7 }, () => { trip = false; air = 0; squash = 1; wantYaw = 0; });
        });
      });
    });
  };
  p.sliding = () => trip;
  p.moving = () => trip || air > 0;
  p.jump = () => { if (!trip) p.hopTo(o.position.clone().setY(p.floor ?? o.position.y), { ms: 380, hop: .45 }); };
  p.place = pos => { stage.tweens.delete(o); o.position.copy(pos); air = wantBelly = belly = wantYaw = yaw = 0; trip = false; };
  p.top = () => o.position.clone().add(V(side, 1.42 * SIZE * (1 - belly * .5) + .16 + m.position.y * (1 - belly), 0));
  p.middle = () => o.position.clone().add(V(side, .68, 0));

  stage.onTick((dt, now) => {
    const k = Math.min(1, dt * 10), t = now + phase;
    if (p.held) { wantBelly = wantYaw = air = 0; trip = false; }
    yaw += (wantYaw - yaw) * k;
    belly += (wantBelly - belly) * k;
    turn += (p.look - turn) * k * .6;
    side += (p.side - side) * k;
    sleep += ((p.asleep ? 1 : 0) - sleep) * k * .6;
    squash *= Math.max(0, 1 - dt * 7);
    p.cheering = Math.max(0, p.cheering - dt);
    const busy = air > 0 || p.held, joy = p.cheering > 0 ? 1 : 0;
    // Lying down, the body is centred over the spot instead of standing on it.
    m.position.set(side - Math.sin(yaw) * .6 * belly, (joy ? Math.abs(Math.sin(t * 9)) * .32 : 0) + .36 * belly, -Math.cos(yaw) * .6 * belly);
    m.rotation.x = belly * Math.PI / 2;
    m.rotation.y = yaw + (joy ? Math.sin(t * 4.5) * .5 : 0);
    const awake = 1 - sleep;
    m.rotation.z = busy ? (p.held ? Math.sin(t * 13) * .10 : 0) : Math.sin(t * 2.4) * .045 * awake;
    const breathe = Math.sin(t * (p.asleep ? 1.7 : 2.6)) * .012;
    const s = squash * .16;
    m.scale.set(SIZE * (1 + s * .7), SIZE * (1 - s + breathe + (air ? .06 : 0)), SIZE * (1 + s * .7));

    const H = part.Head, R = rest;
    H.rotation.set(R.Head.r.x - belly * 1.75 + sleep * .42 + (busy ? -.14 : Math.sin(t * 1.3) * .04 * awake),
      R.Head.r.y + turn * awake + Math.sin(t * .7) * .13 * awake, R.Head.r.z + sleep * .16 + belly * Math.sin(yaw) * .75);
    const flap = busy || joy ? .55 + Math.sin(t * 26) * .45 : Math.max(0, Math.sin(t * 2.4)) * .10 * awake + belly * (.5 + Math.sin(t * 9) * .12);
    part.WingL.rotation.z = R.WingL.r.z - flap;
    part.WingR.rotation.z = R.WingR.r.z + flap;
    const kick = belly > .1 ? belly * .9 : p.held ? Math.sin(t * 17) * .5 : air ? .45 : 0;
    part.FootL.rotation.x = R.FootL.r.x + kick;
    part.FootR.rotation.x = R.FootR.r.x + (p.held ? -kick : kick);
    const step = busy || joy ? 0 : Math.sin(t * 2.4) * .022 * awake;
    part.FootL.position.y = R.FootL.p.y + Math.max(0, step);
    part.FootR.position.y = R.FootR.p.y + Math.max(0, -step);

    blink -= dt;
    if (blink < -.13) blink = 2 + Math.random() * 3.5;
    const lid = p.asleep ? .1 : blink < 0 ? .12 : 1;
    part.EyeL.scale.y = part.EyeR.scale.y = lid;
  });

  const tag = stage.label('name3 t-' + tone, () => (o.visible ? p.top() : null));
  tag.textContent = name;
  const z = stage.label('zz3', () => (p.asleep ? p.top().add(V(.45, -.15, 0)) : null));
  z.textContent = 'z';
  return p;
}

// ---- crate -----------------------------------------------------------------------

export function makeCrate(stage, name) {
  const o = new T.Group();
  const r = dice(3);
  const wood = canvasTexture(256, 128, (g, w, h) => {
    for (let i = 0; i < 3; i++) {
      g.fillStyle = ['#b9854c', '#c29158', '#ad7a42'][i]; g.fillRect(0, i * h / 3, w, h / 3);
      g.fillStyle = 'rgba(60,34,12,.55)'; g.fillRect(0, i * h / 3, w, 3);
    }
    g.strokeStyle = 'rgba(80,46,18,.25)';
    for (let i = 0; i < 40; i++) { const y = r() * h, x = r() * w; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 30 + r() * 70, y + r() * 3); g.stroke(); }
  });
  const mat = new T.MeshStandardMaterial({ map: wood, roughness: .8 });
  const dark = new T.MeshStandardMaterial({ color: '#7a5128', roughness: .85 });
  const snow = new T.MeshStandardMaterial({ color: '#f3f9ff', roughness: .9 });
  const W = 1.35, H = .78, t = .1;
  for (const [w, d, x, z] of [[W, t, 0, W / 2 - t / 2], [W, t, 0, -W / 2 + t / 2], [t, W - 2 * t, W / 2 - t / 2, 0], [t, W - 2 * t, -W / 2 + t / 2, 0]]) {
    o.add(mesh(new T.BoxGeometry(w, H, d), mat, x, H / 2, z));
    o.add(mesh(new RoundedBoxGeometry(w + .05, .09, d + .05, 2, .04), snow, x, H + .02, z));
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) o.add(mesh(new T.BoxGeometry(.15, H + .02, .15), dark, x * (W / 2 - .04), H / 2, z * (W / 2 - .04)));
  o.add(mesh(new T.BoxGeometry(W - .1, .06, W - .1), dark, 0, .04, 0));

  const plate = new T.Mesh(new T.PlaneGeometry(.98, .32), new T.MeshBasicMaterial({
    transparent: true, toneMapped: false,
    map: canvasTexture(392, 128, (g, w, h) => {
      g.fillStyle = '#101a40'; g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 28); g.fill();
      g.strokeStyle = '#7fa6d6'; g.lineWidth = 6; g.stroke();
      g.fillStyle = '#eaf2ff'; g.font = `700 70px ${MONO}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, w / 2, h / 2 + 4);
    }),
  }));
  plate.position.set(0, .36, W / 2 + .012);
  o.add(plate);

  const ball = mesh(new T.SphereGeometry(.47, 32, 20), new T.MeshStandardMaterial({ color: '#ffbf3d', roughness: .22, metalness: .15, envMapIntensity: 1.2 }));
  ball.visible = false;
  stage.add(o, ball);
  const c = { object: o, ball, ready: false, has: false };
  c.rest = () => o.position.clone().add(V(0, .92, 0));
  c.middle = () => o.position.clone().add(V(0, .55, .2));
  const num = stage.label('ball3', () => (c.has ? ball.position.clone() : null));
  c.set = (value, pop) => {
    c.has = value !== null;
    ball.visible = c.has;
    num.textContent = value ?? '';
    if (!c.has) return;
    if (pop) {
      ball.position.copy(c.rest()).y += 1.1;
      ball.scale.setScalar(.2);
      stage.tween(ball, 420, t => {
        const b = t < .6 ? 1 - (t / .6) ** 2 : Math.sin((t - .6) / .4 * Math.PI) * .12;
        ball.position.copy(c.rest()).y += b * 1.1;
        ball.scale.setScalar(Math.min(1, .2 + t * 1.6));
      });
    } else { stage.tweens.delete(ball); ball.position.copy(c.rest()); ball.scale.setScalar(1); }
  };
  stage.onTick((dt, now) => { o.scale.setScalar(c.ready ? 1 + Math.max(0, Math.sin(now * 4)) * .05 : 1); });
  return c;
}

// ---- door ---------------------------------------------------------------------------

// goal: a number gives 'target 14', words are written as they are.
export function makeDoor(stage, goal) {
  const o = new T.Group();
  const arch = (w, h) => {
    const s = new T.Shape();
    s.moveTo(-w / 2, 0); s.lineTo(-w / 2, h - w * .3);
    s.bezierCurveTo(-w / 2, h, -w * .28, h, 0, h);
    s.bezierCurveTo(w * .28, h, w / 2, h, w / 2, h - w * .3);
    s.lineTo(w / 2, 0);
    return s;
  };
  const outer = arch(4.1, 2.85), hole = arch(3.1, 1.78);
  outer.holes.push(new T.Path(hole.getPoints(14)));
  const frame = mesh(new T.ExtrudeGeometry(outer, { depth: .5, bevelEnabled: true, bevelSize: .07, bevelThickness: .07, bevelSegments: 3, curveSegments: 14 }), ice('#b4d8f5'), 0, 0, -.25);
  const glow = new T.Mesh(new T.ShapeGeometry(hole, 14), new T.MeshBasicMaterial({ color: '#ffd27a', toneMapped: false }));
  glow.position.z = -.16;
  const leafMat = ice('#6fa8de', { roughness: .3 });
  const leaf = mesh(new T.ExtrudeGeometry(arch(3.08, 1.77), { depth: .14, bevelEnabled: false, curveSegments: 14 }), leafMat, 0, 0, -.04);
  const sign = new T.Mesh(new T.PlaneGeometry(2.2, .81), new T.MeshBasicMaterial({
    transparent: true, toneMapped: false,
    map: canvasTexture(640, 236, (g, w, h) => {
      g.fillStyle = '#14204c'; g.beginPath(); g.roundRect(8, 8, w - 16, h - 16, 104); g.fill();
      g.strokeStyle = '#ffc857'; g.lineWidth = 11; g.stroke();
      g.fillStyle = '#ffc857'; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
      if (typeof goal === 'number') {
        g.font = `500 74px ${MONO}`; g.fillText('target', 74, 152);
        g.font = `800 146px ${MONO}`; g.fillText(goal, 382, 170);
      } else { g.font = `700 78px ${MONO}`; g.textAlign = 'center'; g.fillText(goal, w / 2, 146); }
    }),
  }));
  sign.position.set(0, 2.3, .335);          // on the arch, above the penguins' heads
  const door = new T.Group();
  door.add(leaf);
  const lamp = new T.PointLight('#ffb765', 0, 9, 1.6);
  lamp.position.set(0, .9, 1);
  o.add(frame, glow, door, sign, lamp);
  // The doorway hides the slab as it sinks: nothing below the ice shows.
  const cut = [new T.Plane(V(0, 1, 0), 0)];
  leafMat.clippingPlanes = cut;
  stage.cuts.push(...cut);
  stage.renderer.localClippingEnabled = true;

  let isOpen = false;
  o.setOpen = (open, animate = true) => {
    if (open === isOpen) return;
    isOpen = open;
    const y0 = door.position.y, y1 = open ? -1.95 : 0, l0 = lamp.intensity, l1 = open ? 26 : 0;
    stage.tween(door, animate ? (open ? 1100 : 300) : 1, t => {
      const k = t * t * (3 - 2 * t);
      door.position.y = y0 + (y1 - y0) * k;
      lamp.intensity = l0 + (l1 - l0) * k;
    });
  };
  o.deny = () => stage.tween(o, 420, t => {
    o.position.x = Math.sin(t * 22) * .12 * (1 - t);
    leafMat.color.set(t < 1 ? '#ff8a9b' : '#6fa8de');
  });
  return o;
}

// ---- plate: what the stack is piled on -------------------------------------------------

export function makePlate(name) {
  const o = new T.Group();
  o.add(mesh(new T.CylinderGeometry(.98, .8, .16, 40), ice('#dcefff', { roughness: .25 }), 0, .08, 0));
  const sign = new T.Mesh(new T.PlaneGeometry(1.1, .36), new T.MeshBasicMaterial({
    transparent: true, toneMapped: false,
    map: canvasTexture(392, 128, (g, w, h) => {
      g.fillStyle = '#101a40'; g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 28); g.fill();
      g.strokeStyle = '#7fa6d6'; g.lineWidth = 6; g.stroke();
      g.fillStyle = '#eaf2ff'; g.font = `700 70px ${MONO}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, w / 2, h / 2 + 4);
    }),
  }));
  sign.position.set(0, .2, 1.06);
  sign.rotation.x = -.35;
  o.add(sign);
  return o;
}

// ---- wall of cubbyholes: lies in front, tipped up towards the player --------------------

const COLS = 5, CW = 1.42, CH = .86;

export function makeWall(stage, slots) {
  const rows = slots / COLS, W = COLS * CW, H = rows * CH;
  const o = new T.Group();
  const map = canvasTexture(1136, Math.round(1136 * H / W), () => {});
  const base = new T.Mesh(new T.PlaneGeometry(W, H), new T.MeshStandardMaterial({ map, roughness: .7, envMapIntensity: .3 }));
  base.receiveShadow = true;
  o.add(base);
  const m = ice('#b4d8f5', { roughness: .25 });
  o.add(mesh(new RoundedBoxGeometry(W + .3, H + .3, .5, 3, .1), m, 0, 0, -.27));
  for (let c = 0; c <= COLS; c++) o.add(mesh(new RoundedBoxGeometry(.09, H + .1, .26, 2, .035), m, c * CW - W / 2, 0, .1));
  for (let r = 0; r <= rows; r++) o.add(mesh(new RoundedBoxGeometry(W + .1, .09, .26, 2, .035), m, 0, r * CH - H / 2, .1));

  const centre = k => V(((k - 1) % COLS + .5) * CW - W / 2, H / 2 - (Math.floor((k - 1) / COLS) + .5) * CH, 0);
  let shown = '';
  // cells[k] = { val, probe, dest }
  o.paint = cells => {
    const key = JSON.stringify(cells);
    if (key === shown) return;
    shown = key;
    map.redraw((g, w, h) => {
      const cw = w / COLS, ch = h / rows;
      g.fillStyle = '#1b2a5c'; g.fillRect(0, 0, w, h);
      for (let k = 1; k <= slots; k++) {
        const x = ((k - 1) % COLS) * cw, y = Math.floor((k - 1) / COLS) * ch, c = cells[k] || {};
        if (c.probe || c.dest) {
          g.fillStyle = c.dest ? '#17606a' : c.val !== undefined ? '#6d5a22' : '#33407a'; g.fillRect(x, y, cw, ch);
          // An empty partner cubby is only tinted: the outline is for the cubby to tap.
          if (!c.dest && c.val === undefined) g.globalAlpha = .35;
          g.strokeStyle = c.dest ? '#35d0ba' : '#ffc857'; g.lineWidth = 9;
          if (c.probe && c.val === undefined) g.setLineDash([22, 15]);
          g.strokeRect(x + 14, y + 14, cw - 28, ch - 28); g.setLineDash([]); g.globalAlpha = 1;
        }
        const full = c.val !== undefined;
        g.fillStyle = '#a9bdf0'; g.textBaseline = 'middle'; g.textAlign = 'center';
        if (!full) { g.font = `600 46px ${MONO}`; g.globalAlpha = c.probe || c.dest ? 1 : .62; g.fillText(k, x + cw / 2, y + ch / 2 + 3); g.globalAlpha = 1; }
        else { g.fillStyle = '#c9e8ff'; g.font = `700 42px ${MONO}`; g.fillText('i=' + c.val, x + cw * .75, y + ch / 2 + 3); }
      }
    });
  };
  o.paint({});

  // Where a stored block sits: its number facing out of the cubby.
  o.seat = k => {
    o.updateMatrixWorld();
    const s = .7, p = centre(k).add(V(-CW * .2, -BLOCK * s / 2, .02 + BLOCK * s * .28));
    return { pos: o.localToWorld(p), quat: o.quaternion.clone(), scale: s * o.scale.x };
  };
  o.corners = () => [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, y]) => o.localToWorld(V(x * W / 2, y * H / 2, .1)));

  const lid = mesh(new RoundedBoxGeometry(W + .2, H + .2, .16, 2, .06), ice('#a3cdf0'), 0, 0, .3);
  const text = new T.Mesh(new T.PlaneGeometry(5, 1.7), new T.MeshBasicMaterial({
    transparent: true, toneMapped: false,
    map: canvasTexture(800, 272, (g, w) => {
      g.fillStyle = '#16295a'; g.textAlign = 'center';
      g.font = `800 110px ${MONO}`; g.fillText('seen', w / 2, 116);
      g.font = `600 58px ${MONO}`; g.fillText('tap to open the wall', w / 2, 220);
    }),
  }));
  text.position.z = .09;
  lid.add(text);
  o.add(lid);
  let isOpen = false;
  o.setOpen = (open, animate) => {
    if (open === isOpen) return;
    isOpen = open;
    lid.visible = true;
    const from = lid.scale.y, to = open ? .001 : 1;
    text.visible = !open;
    stage.tween(lid, animate ? 480 : 1, t => {
      const k = from + (to - from) * t * t;
      lid.scale.y = Math.max(.001, k);
      lid.position.y = (H + .2) / 2 * (1 - k);
      if (t >= 1 && open) lid.visible = false;
    });
  };
  return o;
}
