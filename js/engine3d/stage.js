// The 3D stage: one WebGL canvas shared by every room, with the sky, light,
// camera, animation and one-thumb dragging. Rooms add their objects to it.
//
//   const stage = await openStage(host)     clears the last room, moves in here
//   stage.add(object)                       put something in the room
//   stage.frame(points, pitch)              aim the camera so all points fit
//   stage.moveTo(obj, { pos, quat, scale }, { ms, hop })
//   stage.tween(key, ms, fn)                fn(0..1), replaces an older one with that key
//   stage.label(cls, at)                    HTML text pinned to a 3D point
//   stage.beacon(at)                        a pulsing hand on the thing to tap next
//   stage.grab({...})                       something the thumb can drag or tap
//   stage.close()

import * as T from '../vendor/three/three.module.js';
import { GLTFLoader } from '../vendor/three/GLTFLoader.js';
import { h, clamp } from '../engine/dom.js';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const ease = t => 1 - (1 - t) ** 3;

export function canvasTexture(w, hh, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = hh;
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  t.redraw = fn => { const g = c.getContext('2d'); g.clearRect(0, 0, w, hh); fn(g, w, hh); t.needsUpdate = true; };
  t.redraw(draw);
  return t;
}

// A repeatable "random", so the ice looks the same every time.
export function dice(seed) {
  let a = seed;
  return () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
}

// ---- sunset backdrop ------------------------------------------------------

function paintSky(g, w, hh) {
  const horizon = hh * .27;
  const sky = g.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, '#39357a'); sky.addColorStop(.45, '#8a5c9c'); sky.addColorStop(.8, '#ea8f86'); sky.addColorStop(1, '#ffd09a');
  g.fillStyle = sky; g.fillRect(0, 0, w, horizon);
  const sun = g.createRadialGradient(w * .5, horizon, 0, w * .5, horizon, w * .45);
  sun.addColorStop(0, 'rgba(255,240,200,.95)'); sun.addColorStop(.2, 'rgba(255,205,140,.6)'); sun.addColorStop(1, 'rgba(255,170,120,0)');
  g.fillStyle = sun; g.fillRect(0, 0, w, horizon);
  const r = dice(11);
  g.save(); g.beginPath(); g.rect(0, 0, w, horizon); g.clip();
  g.filter = 'blur(5px)';
  for (let i = 0; i < 26; i++) {
    const y = r() * horizon * .8;
    g.fillStyle = r() > .45 ? 'rgba(255,190,165,.30)' : 'rgba(60,48,110,.32)';
    g.beginPath(); g.ellipse(r() * w, y, 40 + r() * 120, 3 + r() * 8, -.06, 0, 7); g.fill();
  }
  g.restore();
  const sea = g.createLinearGradient(0, horizon, 0, hh);
  sea.addColorStop(0, '#f0aa94'); sea.addColorStop(.05, '#9f86b4'); sea.addColorStop(.2, '#4f64a6'); sea.addColorStop(1, '#1d2a5c');
  g.fillStyle = sea; g.fillRect(0, horizon, w, hh);
  // far icebergs on the horizon
  for (const [x, s] of [[.08, 1], [.2, .55], [.83, .8], [.95, 1.2]]) {
    const cx = x * w, k = s * 34;
    g.fillStyle = '#8fa6d8';
    g.beginPath(); g.moveTo(cx - k * 1.5, horizon + 2); g.lineTo(cx - k * .5, horizon - k * .9); g.lineTo(cx + k * .1, horizon - k * .55); g.lineTo(cx + k * .5, horizon - k); g.lineTo(cx + k * 1.5, horizon + 2); g.fill();
    g.fillStyle = '#f7cdbb';
    g.beginPath(); g.moveTo(cx + k * .5, horizon - k); g.lineTo(cx + k * .1, horizon - k * .55); g.lineTo(cx + k * .45, horizon + 2); g.lineTo(cx + k * 1.5, horizon + 2); g.fill();
  }
  for (let i = 0; i < 60; i++) {
    const y = horizon + 6 + r() ** 2 * hh * .5;
    g.fillStyle = `rgba(255,215,190,${.22 * r()})`;
    g.fillRect(r() * w, y, 10 + r() * 50, 1.5);
  }
}

// ---- the stage ------------------------------------------------------------

class Stage {
  constructor() {
    this.renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.canvas = this.renderer.domElement;
    this.canvas.className = 'gl';

    this.scene = new T.Scene();
    this.scene.background = canvasTexture(768, 768, paintSky);
    this.camera = new T.PerspectiveCamera(32, 1, .1, 80);
    this.world = new T.Group();
    this.scene.add(this.world);
    this.light();
    this.snow();

    this.labelBox = h('div', 'labels3d');
    this.look = V();
    this.eye = V(0, 5, 10);
    this.lean = 0;             // -1..1: how far the camera swings to one side
    this.leanNow = 0;
    this.drag = null;
    this.listen();
    this.resizer = new ResizeObserver(() => this.resize());
    this.tick = this.tick.bind(this);
  }

  light() {
    const s = this.scene;
    s.add(new T.HemisphereLight('#b9c8ff', '#6478bd', .8));
    const key = new T.DirectionalLight('#ffdcb8', 2.1);
    key.position.set(-5, 9, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 26 });
    key.shadow.radius = 4;
    key.shadow.normalBias = .03;
    s.add(key);
    const rim = new T.DirectionalLight('#ff9d6b', 2.2);     // the low sun behind the door
    rim.position.set(2.5, 3, -9);
    s.add(rim);

    // What shiny ice reflects: a small sunset room, baked once.
    const env = new T.Scene();
    const dome = new T.Mesh(new T.SphereGeometry(10, 24, 16), new T.MeshBasicMaterial({
      side: T.BackSide,
      map: canvasTexture(256, 128, (g, w, hh) => {
        const l = g.createLinearGradient(0, 0, 0, hh);
        l.addColorStop(0, '#5a5cae'); l.addColorStop(.3, '#b79cd0'); l.addColorStop(.47, '#ffc79c'); l.addColorStop(.53, '#a7b4e0'); l.addColorStop(1, '#33457f');
        g.fillStyle = l; g.fillRect(0, 0, w, hh);
        g.fillStyle = 'rgba(255,250,235,.95)';
        g.fillRect(w * .18, hh * .10, w * .10, hh * .16); g.fillRect(w * .6, hh * .14, w * .07, hh * .10);
      }),
    }));
    env.add(dome);
    const pm = new T.PMREMGenerator(this.renderer);
    s.environment = pm.fromScene(env, .02).texture;
    s.environmentIntensity = .5;
    pm.dispose();
  }

  snow() {
    const r = dice(5), n = 90, p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) p.set([(r() - .5) * 14, r() * 7, (r() - .5) * 12], i * 3);
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(p, 3));
    this.flakes = new T.Points(geo, new T.PointsMaterial({ color: '#fff', size: .055, transparent: true, opacity: .75, depthWrite: false }));
    this.scene.add(this.flakes);
  }

  // ---- opening and closing a room ----

  open(host) {
    this.close();
    this.host = host;
    this.grabs = []; this.labels = []; this.tweens = new Map(); this.ticks = [];
    this.lean = this.leanNow = 0;
    this.points = null; this.floor = null; this.cuts = [];
    host.append(this.canvas, this.labelBox);
    this.resizer.observe(host);
    this.resize();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
    return this;
  }

  // A room passes its own host, so a late goodbye cannot close the next room.
  close(host = this.host) {
    if (!this.host || host !== this.host) return;
    cancelAnimationFrame(this.raf);
    this.resizer.disconnect();
    this.world.traverse(o => {
      if (o.userData.shared) return;          // the penguin's shapes are reused
      o.geometry?.dispose();
      for (const m of [o.material].flat()) if (m) { m.map?.dispose(); m.dispose(); }
    });
    this.world.clear();
    this.labelBox.replaceChildren();
    this.canvas.remove(); this.labelBox.remove();
    this.host = null; this.drag = null;
  }

  // Polished ice: the room is drawn once more upside down, at low resolution, and
  // the floor shows that picture faintly. Switched off if the phone struggles.
  mirror(floor) {
    this.floor = floor;
    this.cuts = [];
    this.slow = 0;
    this.shine ??= new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType });
    const u = this.shineU = { tShine: { value: this.shine.texture }, uSize: { value: new T.Vector2(1, 1) }, uShine: { value: .42 } };
    floor.material.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, u);
      sh.fragmentShader = 'uniform sampler2D tShine; uniform vec2 uSize; uniform float uShine;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `
        #include <opaque_fragment>
        vec2 sUv = gl_FragCoord.xy / uSize;
        vec4 sh = vec4(0.);
        for (int i = -2; i <= 2; i++) sh += texture2D(tShine, sUv + vec2(float(i) * .0022, float(i * i) * .0012)) * .2;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, sh.rgb / max(sh.a, .001), sh.a * uShine);`);
    };
  }

  drawMirror() {
    const r = this.renderer, s = this.scene, size = r.getDrawingBufferSize(new T.Vector2());
    this.shineU.uSize.value.copy(size);
    const w = Math.round(size.x * .5), hh = Math.round(size.y * .5);
    if (this.shine.width !== w || this.shine.height !== hh) this.shine.setSize(w, hh);
    const sky = s.background;
    s.background = null; this.floor.visible = this.flakes.visible = false;
    this.world.scale.y = -1;
    this.cuts.forEach(c => { c.normal.y = -1; });
    r.shadowMap.autoUpdate = false;
    r.setRenderTarget(this.shine); r.setClearColor(0, 0); r.clear();
    r.render(s, this.camera);
    r.setRenderTarget(null);
    r.shadowMap.autoUpdate = true;
    this.cuts.forEach(c => { c.normal.y = 1; });
    this.world.scale.y = 1;
    s.background = sky; this.floor.visible = this.flakes.visible = true;
  }

  add(...o) { this.world.add(...o); return o[0]; }
  onTick(fn) { this.ticks.push(fn); }

  // ---- camera ----

  frame(points, pitch) {
    this.points = points.map(p => V(...p));
    this.pitch = pitch * Math.PI / 180;
    this.fit();
  }

  // Back away until everything fits, then centre what is visible.
  fit() {
    if (!this.points || !this.w) return;
    const cam = this.camera;
    const box = new T.Box3().setFromPoints(this.points);
    const look = box.getCenter(V());
    look.x = 0;
    const back = V(0, Math.sin(this.pitch), Math.cos(this.pitch));
    const up = V(0, Math.cos(this.pitch), -Math.sin(this.pitch));
    const edgeX = 1 - 8 / this.w, edgeY = 1 - 12 / this.hh;
    let lo = 4, hi = 60;
    for (let k = 0; k < 22; k++) {
      const d = (lo + hi) / 2;
      let y0 = 9, y1 = -9, x1 = 0;
      for (let pass = 0; pass < 3; pass++) {
        cam.position.copy(look).addScaledVector(back, d);
        cam.lookAt(look); cam.updateMatrixWorld();
        y0 = 9; y1 = -9; x1 = 0;
        for (const p of this.points) {
          const q = p.clone().project(cam);
          y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); x1 = Math.max(x1, Math.abs(q.x));
        }
        look.addScaledVector(up, (y0 + y1) / 2 * d * Math.tan(cam.fov * Math.PI / 360));
      }
      if (x1 < edgeX && y1 - y0 < 2 * edgeY) hi = d; else lo = d;
    }
    this.look.copy(look);
    this.eye.copy(look).addScaledVector(back, hi);
    this.aim();
  }

  aim() {
    const c = this.camera;
    c.position.copy(this.eye);
    c.position.x += this.leanNow * .5;
    c.lookAt(this.look);
    c.updateMatrixWorld();
  }

  resize() {
    if (!this.host) return;
    this.w = this.host.clientWidth; this.hh = this.host.clientHeight;
    if (!this.w || !this.hh) return;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, this.lite ? 1.25 : 2));
    this.renderer.setSize(this.w, this.hh, false);
    this.camera.aspect = this.w / this.hh;
    this.camera.updateProjectionMatrix();
    this.fit();
  }

  // ---- time ----

  tick(now) {
    this.raf = requestAnimationFrame(this.tick);
    // Nothing being touched or moved: 30 frames a second is plenty, and kinder to the battery.
    this.odd = !this.odd;
    if (this.odd && !this.drag && !this.tweens.size) return;
    const gap = now - this.last;
    const dt = Math.min(.05, gap / 1000);
    // Long frames for about two seconds in a row: drop the reflections and full resolution.
    this.slow = gap > 48 && gap < 400 ? this.slow + 1 : Math.max(0, this.slow - 2);
    if (this.slow > 40 && !this.lite) { this.lite = true; if (this.shineU) this.shineU.uShine.value = 0; this.resize(); }
    this.last = now;
    for (const [key, t] of [...this.tweens]) {
      t.t = Math.min(1, t.t + dt * 1000 / t.ms);
      if (t.t >= 1) this.tweens.delete(key);
      t.fn(t.t);
    }
    if (this.drag?.moved) this.follow();
    for (const fn of this.ticks) fn(dt, now / 1000);
    this.leanNow += (this.lean - this.leanNow) * Math.min(1, dt * 2.5);
    this.aim();
    const p = this.flakes.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      p.array[i * 3] += Math.sin(now / 1400 + i) * dt * .12;
      p.array[i * 3 + 1] -= dt * (.35 + (i % 5) * .06);
      if (p.array[i * 3 + 1] < 0) p.array[i * 3 + 1] = 7;
    }
    p.needsUpdate = true;
    this.pin();
    if (this.floor && !this.lite) this.drawMirror();
    this.renderer.render(this.scene, this.camera);
  }

  tween(key, ms, fn) { this.tweens.set(key, { t: 0, ms: Math.max(1, ms), fn }); }

  // Glide (or, with hop > 0, jump) an object to a new place.
  moveTo(o, { pos, quat, scale }, { ms = 320, hop = 0, done } = {}) {
    const p0 = o.position.clone(), q0 = o.quaternion.clone(), s0 = o.scale.x;
    const p1 = pos ? pos.clone() : p0, q1 = quat || q0, s1 = scale ?? s0;
    this.tween(o, ms, t => {
      const k = hop ? t : ease(t);
      o.position.lerpVectors(p0, p1, k);
      o.position.y += hop * 4 * t * (1 - t);
      o.quaternion.slerpQuaternions(q0, q1, k);
      o.scale.setScalar(s0 + (s1 - s0) * k);
      if (t >= 1) done?.();
    });
  }

  // ---- text pinned to the room ----

  // at() gives the 3D point, or null to hide it.
  label(cls, at) {
    const el = h('div', 'l3 ' + cls);
    this.labelBox.append(el);
    const l = { el, at };
    this.labels.push(l);
    return el;
  }

  // Shows where to tap next. at() gives the 3D point, or null when there is nothing to tap.
  beacon(at) {
    this.label('tap3', () => (this.drag?.moved ? null : at())).innerHTML = '<i></i><b>👆</b>';
  }

  toScreen(v) {
    const q = v.clone().project(this.camera);
    return [(q.x + 1) / 2 * this.w, (1 - q.y) / 2 * this.hh];
  }

  pin() {
    for (const l of this.labels) {
      const p = l.at();
      if (!p) { l.el.style.visibility = 'hidden'; continue; }
      const [x, y] = this.toScreen(p);
      l.el.style.visibility = '';
      l.el.style.left = x.toFixed(1) + 'px';
      l.el.style.top = y.toFixed(1) + 'px';
    }
  }

  // ---- one-thumb dragging ----
  //
  // grab({ object, centre(), radius, hit(x, y), lift, enabled(), onBlocked(), onTap(),
  //        pick(point, x, y), onStart(), onHover(target), onDrop(target), onEnd(), back() })
  // centre() is the middle of the object in the room; radius is its reach in px.
  // Instead of centre, hit(x, y) may say whether a point on screen touches it.
  // While held, the object slides over the ice under the thumb, a little lifted.
  // If onDrop does not return true, back() sends it home.
  grab(o) { this.grabs.push({ radius: 34, lift: .35, ...o }); }

  listen() {
    const c = this.canvas;
    const spot = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    c.addEventListener('pointerdown', e => {
      if (this.drag || (e.pointerType === 'mouse' && e.button)) return;
      e.preventDefault();
      const [x, y] = spot(e);
      let best = null, score = 1;
      for (const g of this.grabs) {
        let k = 1;
        if (g.hit) k = g.hit(x, y) ? .98 : 1;
        else {
          const p = g.centre();
          if (!p) continue;
          const [sx, sy] = this.toScreen(p);
          k = Math.hypot(sx - x, sy - y) / g.radius;
        }
        if (k < score) { score = k; best = g; }
      }
      if (!best) return;
      const p = best.object && best.centre ? best.centre() : null;
      const [sx, sy] = p ? this.toScreen(p) : [x, y];
      this.drag = { id: e.pointerId, g: best, x, y, x0: x, y0: y, gx: x - sx, gy: y - sy, plane: p ? p.y + best.lift : 0,
                    off: p ? p.clone().sub(best.object.position) : null,
                    can: !best.enabled || best.enabled(), moved: false, hover: null, t0: performance.now() };
      try { c.setPointerCapture(e.pointerId); } catch { /* not fatal */ }
    });
    c.addEventListener('pointermove', e => {
      const d = this.drag;
      if (!d || e.pointerId !== d.id) return;
      [d.x, d.y] = spot(e);
      if (!d.moved) {
        if (d.spent || Math.hypot(d.x - d.x0, d.y - d.y0) < 7) return;
        if (!d.can || !d.off) { d.spent = true; d.g.onBlocked?.(); return; }
        d.moved = true;
        this.tweens.delete(d.g.object);
        d.g.onStart?.();
      }
      const t = d.g.pick ? d.g.pick(this.under(d), d.x - d.gx, d.y - d.gy) : null;
      if (t !== d.hover) { d.hover = t; d.g.onHover?.(t); }
    });
    const finish = (e, cancelled) => {
      const d = this.drag;
      if (!d || e.pointerId !== d.id) return;
      this.drag = null;
      if (!d.moved) {
        if (!cancelled && !d.spent) (d.can ? d.g.onTap : d.g.onBlocked)?.();
        return;
      }
      // A thumb rarely lands perfectly still: a short, quick smudge is still a tap.
      if (!cancelled && d.g.onTap && Math.hypot(d.x - d.x0, d.y - d.y0) < 24 && performance.now() - d.t0 < 450) {
        d.g.onHover?.(null);
        d.g.onEnd?.();
        d.g.back?.();
        d.g.onTap();
        return;
      }
      const t = cancelled || !d.g.pick ? null : d.g.pick(this.under(d), d.x - d.gx, d.y - d.gy);
      d.g.onHover?.(null);
      const ok = t !== null && d.g.onDrop?.(t) === true;
      d.g.onEnd?.();
      if (!ok) d.g.back?.();
    };
    c.addEventListener('pointerup', e => finish(e, false));
    c.addEventListener('pointercancel', e => finish(e, true));
  }

  // The point of the room under the thumb, at the height the object is held.
  under(d) {
    const ray = new T.Raycaster();
    ray.setFromCamera(new T.Vector2((d.x - d.gx) / this.w * 2 - 1, 1 - (d.y - d.gy) / this.hh * 2), this.camera);
    const { origin: o, direction: r } = ray.ray;
    const t = r.y < -.01 ? (d.plane - o.y) / r.y : 40;
    const p = o.clone().addScaledVector(r, t);
    p.x = clamp(p.x, -5, 5); p.z = clamp(p.z, -2.2, 8);
    return p;
  }

  follow() {
    const d = this.drag;
    d.g.object.position.lerp(this.under(d).sub(d.off), .45);
  }

  // Is a screen point inside the outline of these room points (a convex shape, in order)?
  inside(x, y, corners, pad = 0) {
    const s = corners.map(p => this.toScreen(p));
    const cx = s.reduce((a, p) => a + p[0], 0) / s.length, cy = s.reduce((a, p) => a + p[1], 0) / s.length;
    const q = s.map(([a, b]) => { const l = Math.hypot(a - cx, b - cy) || 1; return [a + (a - cx) / l * pad, b + (b - cy) / l * pad]; });
    let sign = 0;
    for (let i = 0; i < q.length; i++) {
      const [ax, ay] = q[i], [bx, by] = q[(i + 1) % q.length];
      const c = (bx - ax) * (y - ay) - (by - ay) * (x - ax);
      if (c && sign && Math.sign(c) !== sign) return false;
      if (c) sign = Math.sign(c);
    }
    return true;
  }
}

// ---- loading ---------------------------------------------------------------

let stage = null, loading = null;
export let penguinModel = null;

export async function openStage(host) {
  loading ??= new GLTFLoader().loadAsync('assets/penguin.glb').then(g => { penguinModel = g.scene; });
  try { await loading; } catch (e) { loading = null; throw e; }
  stage ??= new Stage();
  return stage.open(host);
}

export { T, V, ease };
