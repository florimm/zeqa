// The nature seen through the windows: sky, hills, meadow and trees around the building. Illustrative, not the real surroundings.
import * as THREE from './vendor/three.module.min.js';

const GROUND = 330;                       // metres from the building to the foot of the hills
const HALF = [33, 20];                    // half the building's footprint, kept free of trees
const FIRST = 3.4, STOREY = 2.8;          // floor levels printed on the plans: +3.40, then 2.80 m each

export function createLandscape() {
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const between = (a, b) => a + (b - a) * rnd();
  const all = new THREE.Group();
  const lambert = more => new THREE.MeshLambertMaterial({ vertexColors: true, ...more });

  function canvas(w, h, paint) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    paint(cv.getContext('2d'));
    const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
    return tx;
  }

  // Sky with soft clouds. The horizon is halfway down.
  all.add(new THREE.Mesh(new THREE.SphereGeometry(460, 48, 32), new THREE.MeshBasicMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    map: canvas(2048, 1024, g => {
      const s = g.createLinearGradient(0, 0, 0, 1024);
      [[0, '#4f86bd'], [.3, '#7fadd6'], [.43, '#b9d2e4'], [.485, '#f0e2cb'], [.51, '#f3dfc2'], [1, '#f3dfc2']].forEach(([a, c]) => s.addColorStop(a, c));
      g.fillStyle = s; g.fillRect(0, 0, 2048, 1024);
      for (let i = 0; i < 26; i++) {
        const cx = rnd() * 2048, cy = between(250, 440), wide = between(50, 150);
        for (let k = 0; k < 26; k++) {
          const x = cx + between(-1, 1) * wide, r = between(8, 26) * (1.15 - Math.abs(x - cx) / wide), y = cy - rnd() * r * .8;
          for (const o of [-2048, 0, 2048]) {
            const c = g.createRadialGradient(x + o, y, 0, x + o, y, r);
            c.addColorStop(0, '#ffffff40'); c.addColorStop(1, '#ffffff00');
            g.fillStyle = c; g.fillRect(x + o - r, y - r, r * 2, r * 2);
          }
        }
      }
    }) })));

  // Hills: rings whose upper edge is a mountain line, paler the further away
  [[440, 42, 30, '#a9bccb', '#d9dcd8', [3, 7, 13, 29]], [410, 30, 20, '#8ba6a4', '#c3cdbf', [4, 9, 17, 41]], [375, 18, 13, '#6f9170', '#a3b48d', [5, 11, 23, 47]], [345, 9, 7, '#557a4c', '#86a067', [6, 13, 31, 59]]]
    .forEach(([r, base, amp, top, foot, waves], n) => {
      const steps = 1440, pos = [], col = [], index = [], a = new THREE.Color(top), b = new THREE.Color(foot), phase = waves.map(() => rnd() * 7);
      for (let i = 0; i <= steps; i++) {
        const t = i / steps * Math.PI * 2;
        let h = base; waves.forEach((w, k) => { h += amp * Math.sin(t * w + phase[k]) / (1 + k * 1.3); });
        if (n > 1) h += (i % steps ? rnd() : 0) * (n === 3 ? 2.6 : 1.5);                  // treetops on the nearer hills
        pos.push(Math.cos(t) * r, Math.max(2, h), Math.sin(t) * r, Math.cos(t) * r, -4, Math.sin(t) * r);
        col.push(a.r, a.g, a.b, b.r, b.g, b.b);
        if (i < steps) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(index);
      all.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false })));
    });

  // Meadow with fields, a stream and a footpath
  const N = 2048, at = m => (m / GROUND + 1) * N / 2;
  const stream = x => 62 + 16 * Math.sin(x / 38) + 9 * Math.sin(x / 17 + 1);
  const track = x => -48 - 12 * Math.sin(x / 45 + 2) - 6 * Math.sin(x / 21);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(GROUND + 40, 72).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: canvas(N, N, g => {
    g.fillStyle = '#8ba65c'; g.fillRect(0, 0, N, N);
    for (let i = 0; i < 260; i++) {
      const x = rnd() * N, y = rnd() * N, r = between(40, 190), c = g.createRadialGradient(x, y, 0, x, y, r);
      const tone = ['#9db56a', '#7c9a52', '#b3b873', '#6f8f4c', '#a8bd74'][i % 5];
      c.addColorStop(0, tone + 'aa'); c.addColorStop(1, tone + '00'); g.fillStyle = c; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 60000; i++) { g.fillStyle = ['#5f803f55', '#c3cf8a55', '#4f733555'][i % 3]; g.fillRect(rnd() * N, rnd() * N, 1.5, 2.5); }
    for (let i = 0; i < 2600; i++) { g.fillStyle = ['#fff6d8', '#f5d56b', '#e9b6c0'][i % 3]; g.fillRect(rnd() * N, rnd() * N, 1.3, 1.3); }
    const line = (f, wide, tone) => { g.strokeStyle = tone; g.lineWidth = wide * N / GROUND / 2; g.beginPath(); for (let x = -GROUND; x <= GROUND; x += 4) g.lineTo(at(x), at(f(x))); g.stroke(); };
    g.lineJoin = 'round';
    line(stream, 11, '#75925088'); line(stream, 7.5, '#8fb3bf'); line(stream, 3.5, '#a9cbd6');
    line(track, 3, '#d8c8a0'); line(track, 1.4, '#e4d7b4');
  }) }));
  // The canvas covers a square of 2 x GROUND metres
  const uv = ground.geometry.attributes.uv, gp = ground.geometry.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (gp.getX(i) / GROUND + 1) / 2, 1 - (gp.getZ(i) / GROUND + 1) / 2);
  all.add(ground);

  // Leafy crown: the outline of a few overlapping balls, one metre high before scaling
  function crown(detail, balls) {
    const geo = new THREE.IcosahedronGeometry(1, detail), p = geo.attributes.position, d = new THREE.Vector3(), col = [];
    for (let i = 0; i < p.count; i++) {
      d.fromBufferAttribute(p, i).normalize();
      let far = 0;
      for (const [x, y, z, r] of balls) { const b = d.x * x + d.y * y + d.z * z, q = b * b - (x * x + y * y + z * z - r * r); if (q > 0) far = Math.max(far, b + Math.sqrt(q)); }
      far *= 1 + .07 * Math.sin(d.x * 23 + d.y * 9) * Math.sin(d.y * 19 + d.z * 21);
      p.setXYZ(i, d.x * far, d.y * far + .5, d.z * far);
    }
    for (let i = 0; i < p.count; i += 3) { const v = .62 + .42 * Math.min(1, Math.max(0, p.getY(i))) + between(-.09, .09); for (let k = 0; k < 3; k++) col.push(v, v, v * .94); }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
    return geo;
  }
  function conifer() {
    const pos = [], col = [], sides = 11, tiers = 5;
    for (let t = 0; t < tiers; t++) {
      const y = t / tiers * .86, tip = Math.min(1, y + .36), r = .27 * (1 - t / tiers * .8);
      for (let i = 0; i < sides; i++) {
        const rim = k => { const a = (k % sides + t * .5) / sides * Math.PI * 2, q = r * (k % sides % 2 ? .82 : 1.08); return [Math.cos(a) * q, y - (k % sides % 2 ? 0 : .025), Math.sin(a) * q]; };
        pos.push(0, tip, 0, ...rim(i + 1), ...rim(i));
        const v = between(.72, 1); col.push(v * 1.1, v * 1.1, v, v * .7, v * .7, v * .7, v * .7, v * .7, v * .7);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
    return geo;
  }
  const round = [[0, 0, 0, .36], [.2, -.08, .08, .27], [-.2, -.04, -.1, .28], [.04, .16, -.1, .3], [-.05, -.05, .22, .26]];
  const tall = [[0, -.08, 0, .3], [.06, .16, .05, .27], [-.12, -.16, .08, .25], [.13, -.12, -.1, .24]];
  const kinds = [
    { geo: crown(5, round), near: true, tones: ['#7fa04a', '#8fae55', '#6d9244', '#a3b45a'], wide: 1.05, lift: .16 },
    { geo: crown(5, tall), near: true, tones: ['#6b8f45', '#7d9d4e', '#94a852'], wide: .95, lift: .16 },
    { geo: conifer(), near: true, tones: ['#4b7048', '#567c4e', '#41653f'], wide: 1, lift: .08 },
    { geo: crown(2, round), tones: ['#6f9146', '#7f9d50', '#5f8442', '#8fa257'], wide: 1.1, lift: .08 },
    { geo: conifer(), tones: ['#486b48', '#527650'], wide: 1.1, lift: .04 }
  ];
  const spots = kinds.map(() => []);
  const clump = (x, z) => Math.sin(x / 23 + 1) * Math.sin(z / 19) + .6 * Math.sin(x / 9 + z / 13);
  const free = (x, z, h) => (Math.abs(x) > HALF[0] + 4 + h * .5 || Math.abs(z) > HALF[1] + 4 + h * .5) && Math.abs(z - stream(x)) > 6 && Math.abs(z - track(x)) > 4;
  const taken = [];
  for (let i = 0; i < 6000 && taken.length < 260; i++) {
    const a = rnd() * Math.PI * 2, r = 20 + 130 * Math.pow(rnd(), .8), x = Math.cos(a) * (r + 13), z = Math.sin(a) * r, h = between(4.5, 11) * (r < 45 ? .8 : 1);
    if (!free(x, z, h) || clump(x, z) < rnd() * 1.5 - .7 || taken.some(q => Math.hypot(q[0] - x, q[1] - z) < (q[2] + h) * .34)) continue;
    taken.push([x, z, h]); spots[[0, 0, 1, 1, 2][Math.floor(rnd() * 5)]].push([x, z, h]);
  }
  for (let i = 0; i < 1500; i++) {
    const a = rnd() * Math.PI * 2, r = 150 + 180 * Math.sqrt(rnd()), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(z - stream(x)) > 7 && clump(x / 2, z / 2) > between(-.3, .5) - (r - 150) / 180) spots[rnd() < .7 ? 3 : 4].push([x, z, between(7, 14)]);
  }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), tone = new THREE.Color();
  const put = (mesh, i, x, y, z, sx, sy) => mesh.setMatrixAt(i, m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sx)));
  const trunkGeo = new THREE.CylinderGeometry(.5, .8, 1, 6).translate(0, .5, 0), trunkMat = new THREE.MeshLambertMaterial({ color: '#7a6048' });
  const shadeGeo = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2);
  const shadeMat = new THREE.MeshBasicMaterial({ color: '#2f4420', transparent: true, opacity: .3, depthWrite: false });
  kinds.forEach((k, n) => {
    const list = spots[n], crowns = new THREE.InstancedMesh(k.geo, lambert(), list.length);
    const trunks = k.near && new THREE.InstancedMesh(trunkGeo, trunkMat, list.length), shades = k.near && new THREE.InstancedMesh(shadeGeo, shadeMat, list.length);
    list.forEach(([x, z, h], i) => {
      q.setFromAxisAngle(up, rnd() * 7);
      put(crowns, i, x, h * k.lift, z, h * k.wide * between(.88, 1.1), h * (1 - k.lift));
      crowns.setColorAt(i, tone.set(k.tones[Math.floor(rnd() * k.tones.length)]).multiplyScalar(between(.88, 1.1)));
      if (trunks) { put(trunks, i, x, 0, z, h * .035, h * .4); put(shades, i, x + h * .16, .06, z - h * .14, h * .42, 1); }
    });
    all.add(crowns, ...(trunks ? [shades, trunks] : []));
  });
  all.traverse(o => { o.frustumCulled = false; });
  all.visible = false;

  return {
    group: all,
    fog: new THREE.Fog('#dfe0cc', 70, 520),
    // Put the building back where it stands around this apartment. mid: the apartment's centre on the floor plan, in metres
    place(floor, mid) { all.position.set(31.1 - mid[0], -(FIRST + STOREY * (floor - 1)), 18 - mid[1]); }
  };
}
