// The apartment's own floor plan beside the 3D view. It turns with the 3D view and shows where the visitor is.
const PX = .47244;      // plan image pixels per centimetre (1:60)
const SHARP = 1.5;      // the plan is painted larger than shown, so it stays crisp when scaled

// Moves labels up or down until none covers another. Each item: { x, y, half, tall }
export function spread(items, height = Infinity) {
  const placed = [];
  for (const it of items) {
    // Nearest free height: try the spot itself, then just above or below each label it touches
    const near = placed.filter(o => Math.abs(o.x - it.x) < o.half + it.half + 2), low = height < Infinity ? it.tall / 2 : -Infinity, high = height - it.tall / 2, y0 = Math.max(low, Math.min(high, it.y));
    it.y = [y0, ...near.flatMap(o => [o.y - it.tall, o.y + it.tall])]
      .filter(c => c >= low && c <= high && near.every(o => Math.abs(o.y - c) > it.tall - .5))
      .sort((a, b) => Math.abs(a - y0) - Math.abs(b - y0))[0] ?? y0;
    placed.push(it);
  }
  return items;
}

export function createPlanMap(host, { onPoint, onPick }) {
  let svg, tags, you, cone, pin, outline = [], rooms = [], view = null, turn = 0, spot = null;
  let k = 1, ox = 0, oy = 0;
  const rotate = (x, y) => [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)];
  const toScreen = (x, y) => { const [a, b] = rotate(x, y); return [a * k + ox, b * k + oy]; };
  const toPlan = e => {
    const r = host.getBoundingClientRect(), a = (e.clientX - r.left - ox) / k, b = (e.clientY - r.top - oy) / k;
    return [(a * Math.cos(turn) + b * Math.sin(turn)) / PX, (b * Math.cos(turn) - a * Math.sin(turn)) / PX];
  };
  const move = (el, [x, y], rest = '') => { el.style.transform = `translate(${x}px,${y}px) ${rest}`; };

  function layout() {
    const w = host.clientWidth, h = host.clientHeight;
    if (!svg || !view || !w || !h) return;
    if (!view.inside) turn = view.turn;                 // inside, the plan stays still and the marker turns
    const pts = outline.map(p => rotate(...p)), xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    k = Math.min((w - 28) / (x1 - x0), (h - 24) / (y1 - y0));
    ox = w / 2 - (x0 + x1) / 2 * k; oy = h / 2 - (y0 + y1) / 2 * k;
    const box = svg.viewBox.baseVal;
    move(svg, toScreen(box.x, box.y), `rotate(${turn}rad) scale(${k / SHARP})`);
    const items = rooms.map((r, i) => { const [x, y] = toScreen(r.x * PX, r.y * PX), el = tags.children[i]; const half = el.offsetWidth / 2; return { x: Math.max(half, Math.min(w - half, x)), y, half, tall: el.offsetHeight + 1 }; });
    spread(items, h).forEach((it, i) => move(tags.children[i], [it.x, it.y], 'translate(-50%,-50%)'));
    you.style.display = view.inside ? '' : 'none';
    if (view.inside) {
      const a = Math.min(view.fov, 2.6) / 2, r = 54;
      cone.setAttribute('d', `M0 0L${-Math.sin(a) * r} ${-Math.cos(a) * r}A${r} ${r} 0 0 1 ${Math.sin(a) * r} ${-Math.cos(a) * r}z`);
      move(you, toScreen(view.x * PX, view.y * PX), `rotate(${turn - view.yaw}rad)`);
    }
    placePin();
  }
  function placePin() {
    pin.hidden = !spot;
    if (spot) move(pin, toScreen(spot[0] * PX, spot[1] * PX));
  }
  new ResizeObserver(layout).observe(host);
  host.addEventListener('pointermove', e => { if (view && e.pointerType === 'mouse') onPoint(toPlan(e)); });
  host.addEventListener('pointerleave', () => onPoint(null));
  host.addEventListener('click', e => { if (view && !e.target.closest('button')) onPick(toPlan(e)); });

  return {
    // The plan alone, ready before the 3D parts have loaded
    show(cutout, poly) {
      view = spot = null; rooms = []; turn = 0; outline = poly;
      host.innerHTML = `${cutout}<div class="maptags"></div><svg class="you" viewBox="-60 -60 120 120" aria-hidden="true"><path/><circle r="8"/></svg><i class="pin" hidden></i>`;
      svg = host.firstElementChild; [tags, you, pin] = [...host.children].slice(1); cone = you.firstElementChild;
      const box = svg.viewBox.baseVal;
      svg.style.width = box.width * SHARP + 'px'; svg.style.height = box.height * SHARP + 'px';
      view = { inside: false, turn: 0 }; layout();
    },
    label(list, name) {
      rooms = list;
      tags.innerHTML = list.map((r, i) => `<button type="button" data-room="${i}">${name(r.k)}</button>`).join('');
      layout();
    },
    follow(v) { view = v; layout(); },
    point(p) { spot = p; if (pin) placePin(); }
  };
}
