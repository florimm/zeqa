// 3D view of one apartment, raised from the parts in data/models.js. Loaded on first use.
import * as THREE from './vendor/three.module.min.js';
import { OrbitControls } from './vendor/OrbitControls.js';
import MODELS from './data/models.js';
import { spread } from './planmap.js';
import { createLandscape } from './landscape.js';

const CEILING = 2.6, CUT = 1.25, EYE = 1.6, HEAD = 2.4, DOOR = 2.1;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mat = (color, more) => new THREE.MeshStandardMaterial({ color, roughness: .9, ...more });
// Small drawn textures; one texture unit is one metre of floor
function pattern(size, metres, paint) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  paint(cv.getContext('2d'), size);
  const tx = new THREE.CanvasTexture(cv);
  tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(1 / metres, 1 / metres);
  tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
  return tx;
}
const planks = pattern(512, 1.8, (g, n) => {
  const tones = ['#d9bd98', '#d2b48d', '#dec4a1', '#cfb088', '#d6b993', '#dbc09c'], rows = 12, h = n / rows;
  for (let r = 0; r < rows; r++) for (let k = 0; k < 2; k++) {
    const x = ((r * 197) % n) + k * n / 2;
    g.fillStyle = tones[(r * 5 + k * 3) % 6];
    for (const o of [0, -n]) { g.fillRect(x + o, r * h, n / 2, h); }
    g.fillStyle = '#a98a6455';
    for (const o of [0, -n]) g.fillRect(x + o, r * h, 1.5, h);
    g.fillRect(0, r * h, n, 1.2);
  }
});
const tiles = pattern(256, 1.2, (g, n) => {
  g.fillStyle = '#d9dcda'; g.fillRect(0, 0, n, n);
  g.strokeStyle = '#b3b9b6'; g.lineWidth = 2;
  for (const v of [0, n / 2]) { g.strokeRect(v, -5, n, n + 10); g.strokeRect(-5, v, n + 10, n); }
});
const M = {
  wall: mat('#f6f1e9'), cap: mat('#16171a'), wood: mat('#ffffff', { roughness: .6, map: planks }), tile: mat('#ffffff', { roughness: .5, map: tiles }),
  glass: mat('#a9cfe0', { transparent: true, opacity: .32, roughness: .1, depthWrite: false }), frame: mat('#3a3f42'),
  door: mat('#a47a54'), fabric: mat('#7f9c90'), cushion: mat('#93aea3'), linen: mat('#fbfaf7'), blanket: mat('#e9a676'),
  oak: mat('#b98b5e'), dark: mat('#4a4f52'), cabinet: mat('#e3ddd2'), counter: mat('#5a6265'), white: mat('#ffffff', { roughness: .3 }),
  ceiling: new THREE.MeshBasicMaterial({ color: '#efeae1', side: THREE.BackSide })
};
// kind: [from, to, material, inset] in metres; several rows stack into one object
const THINGS = {
  bed: [[0, .28, 'oak', 0], [.28, .48, 'linen', .03]], nightstand: [[0, .48, 'oak', 0]], wardrobe: [[0, 2.2, 'cabinet', 0]],
  chair: [[.4, .46, 'oak', 0], [0, .4, 'dark', .13]], table: [[.7, .75, 'oak', 0], [0, .7, 'dark', .22]],
  coffee: [[.3, .36, 'oak', 0], [0, .3, 'dark', .15]], sofaSeat: [[0, .42, 'cushion', .01]], sofaBack: [[0, .78, 'fabric', 0]], sofaArm: [[0, .58, 'fabric', 0]],
  tv: [[0, .42, 'oak', 0]], kitchen: [[0, .86, 'cabinet', 0], [.86, .9, 'counter', 0]], washer: [[0, .85, 'white', 0]],
  basin: [[.45, .85, 'white', 0]], toilet: [[0, .42, 'white', .02]], shower: [[0, .07, 'white', 0]], screen: [[.07, 2, 'glass', 0]]
};

// Plan centimetres to shape metres. Shapes lie in x/-y and are then turned onto the floor.
function shape(rings, cx, cy) {
  const pts = r => { const o = []; for (let i = 0; i < r.length; i += 2) o.push(new THREE.Vector2(r[i] / 100 - cx, cy - r[i + 1] / 100)); return o; };
  const s = new THREE.Shape(pts(rings[0]));
  s.holes = rings.slice(1).map(r => new THREE.Path(pts(r)));
  return s;
}
function inset(rect, d) {
  if (!d) return rect;
  const n = rect.length / 2; let mx = 0, my = 0;
  for (let i = 0; i < n; i++) { mx += rect[i * 2] / n; my += rect[i * 2 + 1] / n; }
  return rect.map((v, i) => { const m = i % 2 ? my : mx, dist = Math.hypot(rect[i - i % 2] - mx, rect[i - i % 2 + 1] - my); return v + (m - v) * Math.min(.9, d * 141 / dist); });
}

// Is a plan point (cm) inside a shape with holes?
function within(rings, x, y) {
  let odd = false;
  for (const r of rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2)
    if (r[i + 1] > y !== r[j + 1] > y && x < (r[j] - r[i]) * (y - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) odd = !odd;
  return odd;
}

export function createViewer(host, text, { onView, onPoint }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const tags = document.createElement('div');
  tags.className = 'tags3d';
  const pin = document.createElement('i');
  pin.className = 'pin'; pin.hidden = true;
  host.append(renderer.domElement, tags, pin);
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'img');

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, .05, 600);
  let nature = null, floorNo = 1;                      // the landscape is made the first time someone steps inside
  const orbit = new OrbitControls(camera, canvas);
  Object.assign(orbit, { enableDamping: false, maxPolarAngle: 1.45, minDistance: 3, maxDistance: 45 });
  const sky = new THREE.HemisphereLight('#ffffff', '#d8c8b4', 1.9);
  const sun = new THREE.DirectionalLight('#fff0dd', 1.9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
  scene.add(sky, sun, sun.target);

  let group, raised = [], walls, floors, ceiling, labels = [], corners = [], size = 12, home, inside = false, full = false, grow = 1, queued = false, flight = null;
  let yaw = 0, pitch = 0, model, mid = [0, 0], spot = null;
  const ray = new THREE.Raycaster();

  const draw = () => { if (!queued) { queued = true; requestAnimationFrame(frame); } };
  function frame(now) {
    queued = false;
    if (grow < 1) { grow = Math.min(1, grow + .05); setHeights(); draw(); }
    if (flight) {
      const k = Math.min(1, (now - flight.t) / flight.ms), e = k * k * (3 - 2 * k);
      camera.position.lerpVectors(flight.from, flight.to, Math.max(0, e));
      if (k >= 1) flight = null;
      draw();
    }
    renderer.render(scene, camera);
    placeTags();
    onView({
      inside, yaw, x: (camera.position.x + mid[0]) * 100, y: (camera.position.z + mid[1]) * 100,
      turn: Math.atan2(camera.position.x, camera.position.z), fov: 2 * Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect)
    });
  }
  // Everything is one metre tall and scaled, so walls can be cut lower without rebuilding them
  function setHeights() {
    const top = inside || full ? CEILING : CUT, g = inside ? 1 : grow;
    for (const r of raised) {
      const a = Math.min(r.userData.a, top), b = Math.min(r.userData.b, top);
      r.visible = b - a > .005;
      r.scale.y = Math.max(.001, (b - a) * g);
      r.position.y = a * g;
    }
  }
  function add(rings, a, b, material, c, parent = group) {
    const geo = new THREE.ExtrudeGeometry(shape(rings, ...c), { depth: 1, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, material);
    m.userData = { a, b };
    m.castShadow = material !== M.glass; m.receiveShadow = true;
    raised.push(m); parent.add(m);
    return m;
  }
  function flat(rings, y, material, c) {
    const geo = new THREE.ShapeGeometry(shape(rings, ...c));
    geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, material);
    m.position.y = y; m.receiveShadow = true;
    group.add(m);
    return m;
  }

  function load(id, floor, roomName) {
    if (group) { scene.remove(group); group.traverse(o => o.geometry?.dispose()); }
    group = new THREE.Group(); raised = []; floors = []; walls = [];
    const d = MODELS[id], xs = d.floor[0][0].filter((_, i) => !(i % 2)), ys = d.floor[0][0].filter((_, i) => i % 2);
    const c = [(Math.min(...xs) + Math.max(...xs)) / 200, (Math.min(...ys) + Math.max(...ys)) / 200];
    model = d; mid = c; spot = null; floorNo = floor;
    const w = (Math.max(...xs) - Math.min(...xs)) / 100, h = (Math.max(...ys) - Math.min(...ys)) / 100;
    size = Math.hypot(w, h);
    corners = [];
    for (let i = 0; i < xs.length; i++) for (const y of [0, CUT]) corners.push(new THREE.Vector3(xs[i] / 100 - c[0], y, ys[i] / 100 - c[1]));

    d.floor.forEach(r => {
      const slab = new THREE.Mesh(new THREE.ExtrudeGeometry(shape(r, ...c), { depth: .25, bevelEnabled: false }).rotateX(-Math.PI / 2), [M.wood, M.cap]);
      slab.position.y = -.25; slab.receiveShadow = true;
      group.add(slab); floors.push(slab);
    });
    d.tile.forEach(r => floors.push(flat(r, .006, M.tile, c)));
    d.wall.forEach(r => walls.push(add(r, 0, CEILING, [M.cap, M.wall], c)));
    d.win.forEach(([sill, r]) => {
      if (sill) walls.push(add([r], 0, sill / 100, M.wall, c));
      const rr = [0, 2, 4, 6].map(i => new THREE.Vector2(r[i], r[i + 1]));
      const long = rr[0].distanceTo(rr[1]) > rr[1].distanceTo(rr[2]) ? 0 : 1;           // squeeze the pane to a thin sheet
      const [p, q, s, t] = [rr[long], rr[(long + 1) % 4], rr[(long + 2) % 4], rr[(long + 3) % 4]];
      const strip = (k, from = 0, to = 1) => {
        const l = (a, b, f) => a.clone().lerp(b, f), P = l(p, t, k), Q = l(q, s, k), T = l(p, t, 1 - k), S = l(q, s, 1 - k);
        return [l(P, Q, from), l(P, Q, to), l(T, S, to), l(T, S, from)].flatMap(v => [v.x, v.y]);
      };
      walls.push(add([strip(.44)], sill / 100, HEAD, M.glass, c));
      const panes = Math.max(1, Math.round(p.distanceTo(q) / 95)), e = 3 / p.distanceTo(q);
      for (let i = 0; i <= panes; i++) { const at = Math.min(1 - e, Math.max(0, i / panes - e / 2)); add([strip(.36, at, at + e)], sill / 100, HEAD, M.frame, c); }
      add([strip(.36)], sill / 100, sill / 100 + .06, M.frame, c);
      add([strip(.36)], HEAD - .05, HEAD, M.frame, c);
      add([r], HEAD, CEILING, [M.cap, M.wall], c);
    });
    d.door.forEach(r => add([r], .01, DOOR, M.door, c));
    d.items.forEach(([k, r]) => THINGS[k].forEach(([a, b, m, i]) => add([inset(r, i)], a, b, M[m], c)));
    d.lintel.forEach(r => walls.push(add([r], DOOR, CEILING, [M.cap, M.wall], c)));
    const middle = r => [(r[0] + r[2] + r[4] + r[6]) / 4, (r[1] + r[3] + r[5] + r[7]) / 4];
    // Part of a rectangle, measured from its first side: u across, v away from it (0 to 1)
    const part = (r, u0, u1, v0, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].flatMap(([u, v]) => [0, 1].map(i => (r[i] * (1 - u) + r[2 + i] * u) * (1 - v) + (r[6 + i] * (1 - u) + r[4 + i] * u) * v));
    const tables = d.items.filter(i => i[0] === 'table').map(i => middle(i[1]));
    d.items.forEach(([k, r]) => {
      if (k === 'bed') {
        add([part(r, -.01, 1.01, .32, 1.01)], .28, .52, M.blanket, c);
        const wide = Math.hypot(r[0] - r[2], r[1] - r[3]) > 130;
        (wide ? [[.07, .47], [.53, .93]] : [[.12, .88]]).forEach(([a, b]) => add([part(r, a, b, .04, .24)], .48, .6, M.white, c));
      }
      if (k === 'chair' && tables.length) {
        const m = middle(r), near = tables.reduce((a, b) => Math.hypot(a[0] - m[0], a[1] - m[1]) < Math.hypot(b[0] - m[0], b[1] - m[1]) ? a : b);
        let side = 0, far = -1;
        for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, q = Math.hypot((r[i * 2] + r[j * 2]) / 2 - near[0], (r[i * 2 + 1] + r[j * 2 + 1]) / 2 - near[1]); if (q > far) { far = q; side = i; } }
        const turned = [0, 1, 2, 3].flatMap(i => [r[(i + side) % 4 * 2], r[(i + side) % 4 * 2 + 1]]);
        add([part(turned, 0, 1, 0, .12)], .46, .86, M.oak, c);
      }
    });
    d.rail.forEach(r => {
      for (let i = 0; i + 3 < r.length; i += 2) {
        const a = new THREE.Vector3(r[i] / 100 - c[0], 0, r[i + 1] / 100 - c[1]), b = new THREE.Vector3(r[i + 2] / 100 - c[0], 0, r[i + 3] / 100 - c[1]);
        const len = a.distanceTo(b); if (len < .05) continue;
        const bar = (y, hh, t, m) => {
          const x = new THREE.Mesh(new THREE.BoxGeometry(len, hh, t), m);
          x.position.copy(a).lerp(b, .5).setY(y); x.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x); group.add(x); walls.push(x);
        };
        bar(.5, 1, .02, M.glass); bar(1.02, .05, .06, M.frame);
      }
    });
    ceiling = new THREE.Group();
    d.floor.forEach(r => { const m = flat(r, CEILING, M.ceiling, c); m.receiveShadow = false; ceiling.add(m); });
    group.add(ceiling);
    scene.add(group);

    labels = d.labels.map(([k, x, y]) => ({ k, p: new THREE.Vector3(x / 100 - c[0], .1, y / 100 - c[1]) }));
    tags.innerHTML = labels.map((l, i) => `<button type="button" data-room="${i}">${roomName(l.k)}</button>`).join('');
    canvas.setAttribute('aria-label', text().view3d);

    sun.position.set(-size * .5, size * 1.1, size * .45);
    const sc = sun.shadow.camera, q = size * .62;
    Object.assign(sc, { left: -q, right: q, top: q, bottom: -q, near: .1, far: size * 3 }); sc.updateProjectionMatrix();
    home = new THREE.Vector3(0, size * 1.16, size * .74).applyAxisAngle(new THREE.Vector3(0, 1, 0), -d.turn * Math.PI / 180);
    grow = calm ? 1 : 0;
    above();
  }

  function above() {
    inside = false; flight = null;
    scene.background = new THREE.Color('#e8e8ea');
    ceiling.visible = false; if (nature) nature.group.visible = false; scene.fog = null; M.glass.opacity = .32; orbit.enabled = true;
    canvas.style.cursor = 'grab';
    camera.fov = 40; sky.intensity = 1.9; sun.intensity = 1.9;
    resize(); setHeights();
    M.cap.color.set('#16171a');
    // Step back until the whole floor fits the frame
    const v = new THREE.Vector3(), any = corners.length;
    // Long apartments are turned so that they use the width or height of the screen
    const side = home.clone().applyAxisAngle(camera.up, Math.PI / 2);
    const room = Math.min(.8, 1 - 144 / Math.max(288, host.clientHeight));   // clear of the buttons and the hint
    fit: for (let k = .4; k < 4; k += .04) for (const from of [home, side]) {
      camera.position.copy(from).multiplyScalar(k); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
      if (any && corners.every(p => { v.copy(p).project(camera); return Math.abs(v.x) < .93 && Math.abs(v.y) < room; })) break fit;
    }
    orbit.target.set(0, 0, 0); orbit.update();
    draw();
  }
  // Step into a room, or onto an exact spot
  function enter(i, at) {
    const start = labels[i ?? Math.max(0, labels.findIndex(l => l.k === 'living'))];
    inside = true; flight = null; grow = 1;
    M.cap.color.set('#f6f1e9');
    if (!nature) { nature = createLandscape(); scene.add(nature.group); }
    nature.place(floorNo, mid);
    ceiling.visible = nature.group.visible = true; scene.fog = nature.fog; M.glass.opacity = .1; orbit.enabled = false;
    canvas.style.cursor = 'grab';
    camera.fov = 72; sky.intensity = 2.5; sun.intensity = 1.2;
    setHeights(); resize();
    camera.position.set(at ? at.x : start.p.x, EYE, at ? at.z : start.p.z);
    // Face the longest free view, with windows and open air first
    scene.updateMatrixWorld(true);
    const free = Array.from({ length: 16 }, (_, a) => {
      ray.set(camera.position, new THREE.Vector3(-Math.sin(a * Math.PI / 8), 0, -Math.cos(a * Math.PI / 8))); ray.far = 20;
      const hit = ray.intersectObjects(walls)[0];
      return hit ? hit.distance + (hit.object.material === M.glass ? 6 : 0) : 0;
    });
    // On a balcony many directions are open: face the middle of them. Indoors an open one is only a door ajar.
    const outdoors = free.filter(d => !d).length > 3, open = free.map(d => d || (outdoors ? 14 : 6));
    const wide = a => open[a] + (outdoors ? .4 * (open[(a + 1) % 16] + open[(a + 15) % 16]) : 0);
    yaw = free.reduce((best, _, a) => wide(a) > wide(best) ? a : best, 0) * Math.PI / 8;
    pitch = -.12; look();
  }
  // The nearest place to a plan point (cm) where a person can stand
  function goTo([px, py]) {
    const solid = [...model.wall, ...model.win.map(w => [w[1]]), ...model.items.filter(i => i[0] === 'wardrobe').map(i => [i[1]])];
    const clear = (x, y) => model.floor.some(f => within(f, x, y)) && !solid.some(r => within(r, x, y));
    const ring = (x, y, d, n) => Array.from({ length: n }, (_, i) => [x + d * Math.cos(i * 2 * Math.PI / n), y + d * Math.sin(i * 2 * Math.PI / n)]);
    for (let d = 0; d <= 120; d += 10) for (const [x, y] of ring(px, py, d, d ? 16 : 1)) {
      if (!clear(x, y) || !ring(x, y, 25, 8).every(q => clear(...q))) continue;
      const at = { x: x / 100 - mid[0], z: y / 100 - mid[1] };
      if (!inside) enter(null, at);
      else { flight = null; camera.position.set(at.x, EYE, at.z); draw(); }
      return true;
    }
    return false;
  }
  function look() { camera.rotation.set(pitch, yaw, 0, 'YXZ'); draw(); }
  function step(dist) {
    if (flight) return;
    const dir = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)).multiplyScalar(Math.sign(dist));
    ray.set(camera.position, dir); ray.far = Math.abs(dist) + .35;
    if (ray.intersectObjects(walls).length) return;
    flight = { from: camera.position.clone(), to: camera.position.clone().addScaledVector(dir, Math.abs(dist)), t: performance.now(), ms: calm ? 1 : 180 };
    draw();
  }

  function placeTags() {
    const v = new THREE.Vector3(), w = host.clientWidth, h = host.clientHeight;
    const shown = [];
    [...tags.children].forEach((el, i) => {
      v.copy(labels[i].p).project(camera);
      el.hidden = inside || v.z > 1 || grow < 1;
      if (!el.hidden) shown.push({ el, x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h, half: el.offsetWidth / 2, tall: el.offsetHeight + 2 });
    });
    spread(shown).forEach(o => { o.el.style.transform = `translate(${o.x}px,${o.y}px) translate(-50%,-50%)`; });
    pin.hidden = !spot || inside;
    if (!pin.hidden) {
      v.set(spot[0] / 100 - mid[0], .02, spot[1] / 100 - mid[1]).project(camera);
      pin.style.transform = `translate(${(v.x + 1) / 2 * w}px,${(1 - v.y) / 2 * h}px)`;
    }
  }
  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    draw();
  }
  const watch = new ResizeObserver(resize);
  watch.observe(host);
  orbit.addEventListener('change', draw);

  let press = null;
  canvas.addEventListener('pointerdown', e => { if (inside) { press = { x: e.clientX, y: e.clientY, yaw, pitch, moved: false }; canvas.setPointerCapture(e.pointerId); } });
  canvas.addEventListener('pointermove', e => {
    if (!press) return;
    const dx = e.clientX - press.x, dy = e.clientY - press.y;
    if (Math.hypot(dx, dy) > 6) press.moved = true;
    if (press.moved) { yaw = press.yaw + dx * .0045; pitch = Math.max(-1.1, Math.min(.9, press.pitch + dy * .0035)); look(); }
  });
  // Tell the plan which spot the mouse is on
  canvas.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || e.buttons || !model) return;
    const b = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), camera);
    ray.far = 200;
    const hit = ray.intersectObjects([...raised.filter(m => m.visible && m.material !== M.glass), ...floors])[0];
    onPoint(hit ? [(hit.point.x + mid[0]) * 100, (hit.point.z + mid[1]) * 100] : null);
  });
  canvas.addEventListener('pointerleave', () => onPoint(null));
  canvas.addEventListener('pointercancel', () => { press = null; });
  canvas.addEventListener('pointerup', e => {
    if (!press) return;
    const click = !press.moved; press = null;
    if (!click) return;
    const b = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), camera);
    ray.far = 30;
    const hit = ray.intersectObjects([...walls.filter(w => w.material !== M.glass), ...floors])[0];
    if (!hit || !floors.includes(hit.object)) return;
    const to = hit.point.setY(EYE), dir = to.clone().sub(camera.position), len = dir.length();
    ray.set(camera.position, dir.normalize()); ray.far = len + .3;
    const block = ray.intersectObjects(walls)[0];
    if (block) to.copy(camera.position).addScaledVector(dir, Math.max(0, block.distance - .35));
    flight = { from: camera.position.clone(), to, t: performance.now(), ms: calm ? 1 : 300 + camera.position.distanceTo(to) * 160 };
    draw();
  });
  canvas.addEventListener('keydown', e => {
    const k = { ArrowUp: 'f', w: 'f', ArrowDown: 'b', s: 'b', ArrowLeft: 'l', a: 'l', ArrowRight: 'r', d: 'r' }[e.key];
    if (!k) return;
    e.preventDefault();
    if (inside) { if (k === 'f') step(.5); else if (k === 'b') step(-.5); else { yaw += k === 'l' ? .14 : -.14; look(); } return; }
    const s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(orbit.target));
    if (k === 'l') s.theta -= .15; if (k === 'r') s.theta += .15;
    if (k === 'f') s.phi = Math.max(.05, s.phi - .1); if (k === 'b') s.phi = Math.min(1.45, s.phi + .1);
    camera.position.setFromSpherical(s).add(orbit.target); orbit.update(); draw();
  });

  return {
    load, above, enter, goTo,
    point(p) { spot = p && model.floor.some(f => within(f, ...p)) ? p : null; draw(); },
    get rooms() { return model.labels.map(([k, x, y]) => ({ k, x, y })); },
    tags,
    fullWalls(v) { full = v; setHeights(); draw(); },
    rename(roomName) { [...tags.children].forEach((el, i) => { el.textContent = roomName(labels[i].k); }); },
    get inside() { return inside; }
  };
}
