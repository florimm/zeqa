{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

const T = {
  sq: {
    floor: 'Kati', block: 'Blloku', both: 'Të dy blloqet', apts: n => n === 1 ? '1 banesë' : `${n} banesa`,
    beds: n => n === 1 ? '1 dhomë gjumi' : `${n} dhoma gjumi`, open: 'Shiko planimetrinë',
    noPlan: 'Planimetria e këtij kati nuk është publikuar ende', from: n => n > 55 ? `Nga ${n} m²` : 'Çdo madhësi',
    match: (n, f) => n ? `${n} nga banesat në katin ${f} i përshtaten kërkesës suaj.` : `Asnjë banesë në katin ${f} nuk i përshtatet filtrave. Provoni një kat tjetër.`,
    gross: 'Bruto', net: 'Neto', out: 'Jashtë', price: 'Çmimi sipas kërkesës', save: 'Ruaj', saved: 'E ruajtur ✓',
    ask: 'Kërko ofertë', sold: 'E shitur', reserved: 'E rezervuar', all: 'Të gjitha banesat', found: n => `${n} banesa të gjetura`,
    more: n => `Shfaq edhe ${n}`, less: 'Shfaq më pak', nothing: 'Asnjë banesë nuk i përshtatet këtyre filtrave.',
    empty: 'Ende nuk keni ruajtur asnjë banesë. Hapni një banesë në planimetri dhe shtypni “Ruaj”. Mund të krahasoni deri në tri.',
    remove: 'Hiq', askAll: 'Kërko ofertë për këto', full: 'Mund të ruani deri në tri banesa',
    msg: ids => `Përshëndetje, ${ids.length > 1 ? 'më interesojnë banesat' : 'më intereson banesa'} ${ids.join(', ')}.`,
    msg0: 'Përshëndetje, dëshiroj të di më shumë për banesat tuaja.',
    sendWa: 'Dërgo në WhatsApp', sendMail: 'Dërgo me email', copy: 'Kopjo mesazhin',
    copied: 'Mesazhi u kopjua. Kontakti i shitjes nuk është shtuar ende në këtë faqe.',
    copyFail: 'Mesazhi nuk u kopjua. Kontakti i shitjes nuk është shtuar ende në këtë faqe.',
    opened: 'Mesazhi u përgatit. Dërgojeni në dritaren që u hap.', name: 'Emri', phone: 'Telefoni',
    view3d: 'Pamja 3D e banesës', open3d: 'Shiko në 3D', loading: 'Po hapet pamja 3D…', no3d: 'Pamja 3D nuk hapet në këtë pajisje.',
    hintAbove: 'Tërhiqni për ta rrotulluar, zmadhoni me rrotëz ose me dy gishta. Prekni emrin e një dhome për të hyrë.',
    hintInside: 'Tërhiqni për të parë përreth. Prekni dyshemenë për të ecur, ose përdorni shigjetat.',
    rooms: { hall: 'Korridor', living: 'Dhoma e ditës', kitchen: 'Kuzhina dhe tryezaria', storage: 'Depo', bedroom: 'Dhoma e gjumit', bath: 'Banjo', wc: 'WC', balcony: 'Ballkon', loggia: 'Ballkon', terrace: 'Terasë' }
  },
  en: {
    floor: 'Floor', block: 'Block', both: 'Both blocks', apts: n => n === 1 ? '1 apartment' : `${n} apartments`,
    beds: n => n === 1 ? '1 bedroom' : `${n} bedrooms`, open: 'View floor plan',
    noPlan: 'The plan for this floor is not published yet', from: n => n > 55 ? `From ${n} m²` : 'Any size',
    match: (n, f) => n ? `${n} of the apartments on floor ${f} ${n === 1 ? 'matches' : 'match'} your search.` : `No apartment on floor ${f} matches the filters. Try another floor.`,
    gross: 'Gross', net: 'Net', out: 'Outdoor', price: 'Price on request', save: 'Save', saved: 'Saved ✓',
    ask: 'Ask for an offer', sold: 'Sold', reserved: 'Reserved', all: 'All apartments', found: n => n === 1 ? '1 apartment found' : `${n} apartments found`,
    more: n => `Show ${n} more`, less: 'Show fewer', nothing: 'No apartment matches these filters.',
    empty: 'You have not saved an apartment yet. Open one on the plan and press “Save”. You can compare up to three.',
    remove: 'Remove', askAll: 'Ask for an offer on these', full: 'You can save up to three apartments',
    msg: ids => `Hello, I am interested in ${ids.length > 1 ? 'apartments' : 'apartment'} ${ids.join(', ')}.`,
    msg0: 'Hello, I would like to know more about your apartments.',
    sendWa: 'Send on WhatsApp', sendMail: 'Send by email', copy: 'Copy message',
    copied: 'Message copied. The sales contact has not been added to this page yet.',
    copyFail: 'The message was not copied. The sales contact has not been added to this page yet.',
    opened: 'Your message is ready. Send it in the window that opened.', name: 'Name', phone: 'Phone',
    view3d: '3D view of the apartment', open3d: 'View in 3D', loading: 'Opening the 3D view…', no3d: 'The 3D view cannot open on this device.',
    hintAbove: 'Drag to turn, scroll or pinch to zoom. Click a room name to step inside.',
    hintInside: 'Drag to look around. Click the floor to walk, or use the arrow keys.',
    rooms: { hall: 'Hallway', living: 'Living room', kitchen: 'Kitchen and dining', storage: 'Storage', bedroom: 'Bedroom', bath: 'Bathroom', wc: 'WC', balcony: 'Balcony', loggia: 'Balcony', terrace: 'Terrace' }
  }
};

const byId = new Map(APARTMENTS.map(a => [a.id, a]));
const LEVELS = Object.keys(FLOOR_PLAN).map(Number);
const OUTDOOR = ['balcony', 'loggia', 'terrace'];
const MAX_SAVED = 3, PAGE = 10;
// Floors on img/views/04-front.webp: [floor, left, right, top, bottom]
const BANDS = [[8, 266, 1393, 186, 272], [7, 209, 1422, 272, 344], [6, 169, 1465, 344, 414], [5, 170, 1500, 414, 485],
  [4, 102, 1502, 485, 554], [3, 102, 1502, 554, 623], [2, 102, 1502, 623, 692], [1, 102, 1502, 692, 762]];

const s = {
  lang: load('florenti.lang', 'sq') === 'en' ? 'en' : 'sq', floor: 5, sel: 'A5-42', hover: 5,
  beds: new Set(), block: '', min: 55, all: false,
  saved: [].concat(load('florenti.saved', [])).filter(id => byId.has(id)).slice(0, MAX_SAVED)
};
const t = () => T[s.lang];
const m2 = v => `${v.toFixed(2)} m²`;
const path = a => 'M' + a.poly.map(p => p.join()).join('L') + 'z';
const planSrc = f => `img/plans/floor-${FLOOR_PLAN[f]}.webp`;
const isSold = a => CONFIG.sold.includes(a.id);
const status = a => isSold(a) ? t().sold : CONFIG.reserved.includes(a.id) ? t().reserved : '';
const price = a => status(a) || (CONFIG.prices[a.id] ? `€${CONFIG.prices[a.id].toLocaleString('en-US')}` : t().price);
const fits = a => (!s.beds.size || s.beds.has(a.beds)) && (!s.block || a.block === s.block) && a.gross >= s.min;
const onFloor = f => APARTMENTS.filter(a => a.floor === f);

// One apartment cut out of its floor plan
function cutout(a, key) {
  const xs = a.poly.map(p => p[0]), ys = a.poly.map(p => p[1]), pad = 14;
  const x = Math.min(...xs) - pad, y = Math.min(...ys) - pad;
  const w = Math.max(...xs) - x + pad, h = Math.max(...ys) - y + pad;
  return `<svg viewBox="${x} ${y} ${w} ${h}" role="img" aria-label="${t().floor} ${a.floor}, ${a.id}">
    <clipPath id="${key}"><path d="${path(a)}" stroke-width="16"/></clipPath>
    <path d="${path(a)}" class="b${a.beds}"/><image href="${planSrc(a.floor)}" width="${PLAN_SIZE[0]}" height="${PLAN_SIZE[1]}" clip-path="url(#${key})"/></svg>`;
}

function drawReadout() {
  const f = s.hover, list = onFloor(f);
  document.querySelectorAll('.band').forEach(b => b.classList.toggle('on', +b.dataset.floor === f));
  const g = list.map(a => a.gross);
  $('readout').innerHTML = list.length
    ? `<p><b>${t().floor} ${f}</b><span>${t().apts(list.length)}, ${Math.round(Math.min(...g))}–${Math.round(Math.max(...g))} m²</span></p><button type="button" class="solid" data-go="${f}">${t().open}</button>`
    : `<p><b>${t().floor} ${f}</b><span>${t().noPlan}</span></p>`;
}

function drawFacade() {
  $('bands').innerHTML = BANDS.map(([f, l, r, top, b]) => {
    const has = LEVELS.includes(f);
    return `<g class="band${has ? '' : ' none'}" data-floor="${f}" ${has ? 'tabindex="0" role="button"' : ''} aria-label="${t().floor} ${f}">
      <path d="M${l} ${top}H${r}V${b}H${l}z"/><text x="1556" y="${(top + b) / 2 + 9}" text-anchor="middle">${f}</text></g>`;
  }).join('');
}

function drawControls() {
  $('floors').innerHTML = LEVELS.map(f => `<button type="button" data-floor="${f}" aria-pressed="${f === s.floor}" aria-label="${t().floor} ${f}">${f}</button>`).join('');
  $('beds').innerHTML = [1, 2, 3].map(n => `<button type="button" data-beds="${n}" aria-pressed="${s.beds.has(n)}"><i class="b${n}i"></i>${t().beds(n)}</button>`).join('');
  $('blocks').innerHTML = ['', 'A', 'B'].map(b => `<button type="button" data-block="${b}" aria-pressed="${s.block === b}">${b ? `${t().block} ${b}` : t().both}</button>`).join('');
  $('sizeText').textContent = t().from(s.min);
  $('size').value = s.min;
}

function drawPlan() {
  const list = onFloor(s.floor), [w, h] = PLAN_SIZE;
  $('plan').setAttribute('viewBox', `0 0 ${w} ${h}`);
  const cls = a => `${a.id === s.sel ? ' sel' : ''}${fits(a) ? '' : ' off'}${isSold(a) ? ' sold' : ''}`;
  $('plan').innerHTML =
    list.map(a => `<g class="unit${cls(a)}" data-id="${a.id}" tabindex="0" role="button" aria-pressed="${a.id === s.sel}" aria-label="${a.id}, ${t().beds(a.beds)}, ${m2(a.gross)}"><path class="b${a.beds}" d="${path(a)}"/></g>`).join('')
    + `<image href="${planSrc(s.floor)}" width="${w}" height="${h}"/>`
    + list.map(a => `<g class="tag${cls(a)}" transform="translate(${a.c.join()})"><rect x="-92" y="-52" width="184" height="100" rx="10"/><text y="-8">${a.id}</text><text y="34">${status(a) || a.gross.toFixed(1) + ' m²'}</text></g>`).join('');
  $('planNote').textContent = t().match(list.filter(fits).length, s.floor);
}

function facts(a, title = '') {
  const big = Math.max(...a.rooms.map(r => r[1]));
  return `<div>
    <h3${title}>${a.id}</h3><p class="sub">${t().floor} ${a.floor}, ${t().block.toLowerCase()} ${a.block}, ${t().beds(a.beds)}</p>
    <div class="nums">${[['gross', a.gross], ['net', a.net], ['out', a.out]].map(([k, v]) => `<div><b>${v.toFixed(1)} m²</b>${t()[k]}</div>`).join('')}</div>
    <ul class="rooms">${a.rooms.map(([k, v]) => `<li class="${OUTDOOR.includes(k) ? 'o' : ''}"><span>${t().rooms[k]}</span><i style="width:${v / big * 100}%"></i><span>${m2(v)}</span></li>`).join('')}</ul>
    <p class="price">${esc(price(a))}</p>
    <div class="acts"><button type="button" class="solid" data-ask="${a.id}" ${isSold(a) ? 'disabled' : ''}>${t().ask}</button><button type="button" class="line" data-save="${a.id}" aria-pressed="${s.saved.includes(a.id)}">${s.saved.includes(a.id) ? t().saved : t().save}</button></div></div>`;
}
function drawDetail() {
  const a = byId.get(s.sel);
  $('detail').innerHTML = `<button type="button" class="open3d" data-3d="${a.id}">${cutout(a, 'cutDetail')}<span>${t().open3d}</span></button>${facts(a)}`;
  if ($('viewer').open) $('facts').innerHTML = facts(a, ' id="viewerTitle"');
}

function drawList() {
  const sorts = { floor: () => 0, small: (a, b) => a.gross - b.gross, large: (a, b) => b.gross - a.gross, out: (a, b) => b.out - a.out };
  const list = APARTMENTS.filter(fits).sort(sorts[$('sort').value]);
  $('listTitle').textContent = list.length === APARTMENTS.length ? t().all : t().found(list.length);
  $('list').innerHTML = list.slice(0, s.all ? undefined : PAGE).map(a => {
    const kind = a.rooms.filter(r => OUTDOOR.includes(r[0])).map(r => t().rooms[r[0]]);
    return `<button type="button" class="row" data-id="${a.id}"><b>${a.id}</b><span>${t().floor} ${a.floor}</span><span><i class="b${a.beds}i"></i>${t().beds(a.beds)}</span><span>${m2(a.gross)}</span><span>${[...new Set(kind)].join(', ')} ${m2(a.out)}</span><span>${esc(price(a))}</span></button>`;
  }).join('') || `<p class="none" style="padding:20px 8px">${t().nothing}</p>`;
  $('more').hidden = list.length <= PAGE;
  $('more').style.display = list.length <= PAGE ? 'none' : '';
  $('more').textContent = s.all ? t().less : t().more(list.length - PAGE);
}

function drawSaved() {
  $('savedCount').textContent = s.saved.length;
  const list = s.saved.map(id => byId.get(id)), top = k => Math.max(...list.map(a => a[k]));
  const row = (a, k) => `<li class="${list.length > 1 && a[k] === top(k) ? 'best' : ''}"><span>${t()[k]}</span><span>${m2(a[k])}</span></li>`;
  $('compare').innerHTML = list.length
    ? list.map(a => `<article>${cutout(a, 'cut' + a.id)}<h3>${a.id}</h3><ul><li><span>${t().floor}</span><span>${a.floor}</span></li><li>${t().beds(a.beds)}</li>${['gross', 'net', 'out'].map(k => row(a, k)).join('')}<li>${esc(price(a))}</li></ul><button type="button" class="quiet" data-save="${a.id}">${t().remove}</button></article>`).join('')
      + `<p class="none"><button type="button" class="solid" id="ask" data-ask="${s.saved.join()}">${t().askAll}</button></p>`
    : `<p class="none">${t().empty}</p>`;
}

const c = CONFIG.contact;
let autoMessage = '';
function drawContact() {
  $('send').textContent = c.whatsapp ? t().sendWa : c.email ? t().sendMail : t().copy;
  $('direct').innerHTML = [c.phone && ['tel:' + c.phone.replace(/[^\d+]/g, ''), c.phone], c.whatsapp && ['https://wa.me/' + c.whatsapp, 'WhatsApp'], c.email && ['mailto:' + c.email, c.email]]
    .filter(Boolean).map(([h, l]) => `<a href="${esc(h)}">${esc(l)}</a>`).join('');
}
function fillMessage(ids) {
  const box = $('message'), next = ids.length ? t().msg(ids) : t().msg0;
  if (!box.value.trim() || box.value === autoMessage) box.value = next;   // keep what the visitor typed
  else if (ids.length && !ids.every(id => box.value.includes(id))) box.value += '\n' + next;
  autoMessage = next;
}

function language() {
  document.documentElement.lang = s.lang;
  document.querySelectorAll('[data-en]').forEach(e => { e.dataset.sq ??= e.textContent; e.textContent = e.dataset[s.lang]; });
  document.querySelectorAll('[data-en-label]').forEach(e => { e.dataset.sqLabel ??= e.getAttribute('aria-label'); e.setAttribute('aria-label', e.dataset[s.lang + 'Label']); });
  $('lang').textContent = s.lang === 'sq' ? 'EN' : 'SQ';
  $('lang').lang = s.lang === 'sq' ? 'en' : 'sq';
  $('lang').setAttribute('aria-label', s.lang === 'sq' ? 'Switch to English' : 'Kalo në shqip');
  drawFacade(); drawReadout(); drawContact(); drawSaved(); refresh();
}
function refresh() { drawControls(); drawPlan(); drawDetail(); drawList(); }

function setFloor(f, keep) {
  s.floor = s.hover = f;
  if (!keep) s.sel = (onFloor(f).find(fits) || onFloor(f)[0]).id;
  refresh(); drawReadout();
  // On narrow screens the plan scrolls sideways: bring the chosen apartment into view
  const box = $('planScroll');
  box.scrollLeft = byId.get(s.sel).c[0] / PLAN_SIZE[0] * box.scrollWidth - box.clientWidth / 2;
}
function select(id) {
  s.sel = id;
  setFloor(byId.get(id).floor, true);
  history.replaceState(null, '', '#' + id);
}
const goto = id => $(id).scrollIntoView();
const refocus = sel => document.querySelector(sel)?.focus({ preventScroll: true });

// Facade
const bandOf = e => e.target.closest('.band');
$('bands').addEventListener('pointerover', e => { const b = bandOf(e); if (b) { s.hover = +b.dataset.floor; drawReadout(); } });
$('bands').addEventListener('focusin', e => { s.hover = +bandOf(e).dataset.floor; drawReadout(); });
const openBand = (e, touch) => {
  const b = bandOf(e); if (!b) return;
  const f = +b.dataset.floor;
  s.hover = f; drawReadout();
  if (LEVELS.includes(f) && !touch) { setFloor(f); goto('apartments'); }
};
$('bands').addEventListener('click', e => openBand(e, e.pointerType === 'touch'));   // touch previews first, the button opens
$('bands').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openBand(e); } });
$('readout').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) { setFloor(+b.dataset.go); goto('apartments'); } });

// Finder
$('floors').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { setFloor(+b.dataset.floor); refocus(`#floors [data-floor="${s.floor}"]`); } });
$('beds').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const n = +b.dataset.beds; s.beds.has(n) ? s.beds.delete(n) : s.beds.add(n); refresh(); refocus(`[data-beds="${n}"]`); });
$('blocks').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; s.block = b.dataset.block; refresh(); refocus(`[data-block="${s.block}"]`); });
$('size').addEventListener('input', e => { s.min = +e.target.value; $('sizeText').textContent = t().from(s.min); drawPlan(); drawList(); });
$('reset').addEventListener('click', () => { s.beds.clear(); s.block = ''; s.min = 55; refresh(); });
const pick = e => { const u = e.target.closest('.unit'); if (u) { select(u.dataset.id); refocus(`.unit[data-id="${s.sel}"]`); open3d(s.sel); } };
$('plan').addEventListener('click', pick);
$('plan').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(e); } });
$('sort').addEventListener('change', drawList);
$('more').addEventListener('click', () => { s.all = !s.all; drawList(); });
$('list').addEventListener('click', e => { const r = e.target.closest('.row'); if (r) { select(r.dataset.id); open3d(s.sel); } });

// 3D view. three.js and the 3D parts load the first time an apartment is opened.
let viewer3d = null, map3d = null;
const mode = () => {
  const inn = viewer3d?.inside;
  $('above').setAttribute('aria-pressed', !inn); $('inside').setAttribute('aria-pressed', !!inn);
  $('fullWalls').hidden = !!inn;
  $('hint').textContent = inn ? t().hintInside : t().hintAbove;
};
async function open3d(id) {
  const a = byId.get(id), room = k => t().rooms[k];
  $('viewer').showModal();
  $('map').innerHTML = cutout(a, 'cutMap');
  $('facts').innerHTML = facts(a, ' id="viewerTitle"');
  if (!viewer3d) $('hint').textContent = t().loading;
  try {
    const [{ createViewer }, { createPlanMap }] = await Promise.all([import('./viewer.js'), import('./planmap.js')]);
    if (s.sel !== id) return;
    map3d ??= createPlanMap($('map'), { onPoint: p => viewer3d?.point(p), onPick: p => { if (viewer3d?.goTo(p)) mode(); } });
    viewer3d ??= createViewer($('stage'), t, { onView: v => map3d.follow(v), onPoint: p => map3d.point(p) });
    map3d.show(cutout(a, 'cutMap'), a.poly);
    viewer3d.load(a.model, a.floor, room);
    map3d.label(viewer3d.rooms, room);
    mode();
  } catch (err) {
    console.error(err);
    $('stage').innerHTML = cutout(a, 'cutStage'); $('hint').textContent = t().no3d;
  }
}
$('above').addEventListener('click', () => { viewer3d?.above(); mode(); });
$('inside').addEventListener('click', () => { viewer3d?.enter(); mode(); });
$('fullWalls').addEventListener('click', e => { const on = e.target.getAttribute('aria-pressed') !== 'true'; e.target.setAttribute('aria-pressed', on); viewer3d?.fullWalls(on); });
// A room name works the same on the plan and in 3D, and lights up on both
const roomOf = e => e.target.closest?.('[data-room]');
$('viewer').addEventListener('click', e => { const b = roomOf(e); if (b) { viewer3d.enter(+b.dataset.room); mode(); $('stage').querySelector('canvas').focus(); } });
['pointerover', 'pointerout', 'focusin', 'focusout'].forEach(k => $('viewer').addEventListener(k, e => {
  const on = k === 'pointerover' || k === 'focusin' ? roomOf(e)?.dataset.room : null;
  $('viewer').querySelectorAll('[data-room]').forEach(b => b.classList.toggle('on', b.dataset.room === on));
}));
$('detail').addEventListener('click', e => { const b = e.target.closest('[data-3d]'); if (b) open3d(b.dataset['3d']); });
$('closeViewer').addEventListener('click', () => $('viewer').close());

// Save, compare, ask
document.addEventListener('click', e => {
  const save = e.target.closest('[data-save]'), ask = e.target.closest('[data-ask]');
  if (save) {
    const id = save.dataset.save;
    if (s.saved.includes(id)) s.saved = s.saved.filter(x => x !== id);
    else if (s.saved.length < MAX_SAVED) s.saved.push(id);
    else { save.textContent = t().full; return; }
    store('florenti.saved', s.saved); drawSaved(); drawDetail();
    refocus($('saved').open ? '#closeSaved' : `${$('viewer').open ? '#facts' : '#detail'} [data-save="${id}"]`);
  }
  if (ask) { $('saved').close(); $('viewer').close(); fillMessage(ask.dataset.ask.split(',')); goto('contact'); $('name').focus({ preventScroll: true }); }
});
$('openSaved').addEventListener('click', () => $('saved').showModal());
$('closeSaved').addEventListener('click', () => $('saved').close());
$('saved').addEventListener('click', e => { if (e.target === $('saved')) $('saved').close(); });

// Walk around the building
const VIEWS = ['01-side-left', '02-corner-left-close', '03-corner-left', '04-front', '05-corner-right', '06-corner-right-low', '07-side-right', '08-side-right-corner', '09-back-right', '10-courtyard-right', '11-courtyard'];
const show = i => {
  const n = Math.max(0, Math.min(VIEWS.length - 1, i));
  $('angle').value = n;
  [...$('walk').children].forEach((im, j) => {
    if (Math.abs(j - n) < 2 && !im.src) im.src = `img/views/${VIEWS[j]}.webp`;
    im.classList.toggle('on', j === n);
  });
};
$('walk').innerHTML = VIEWS.map(() => '<img alt="" draggable="false">').join('');
const near = new IntersectionObserver(([e]) => { if (e.isIntersecting) { near.disconnect(); show(+$('angle').value); } }, { rootMargin: '600px' });
near.observe($('walk'));
$('angle').addEventListener('input', e => show(+e.target.value));
$('prev').addEventListener('click', () => show(+$('angle').value - 1));
$('next').addEventListener('click', () => show(+$('angle').value + 1));
let drag = null;
$('walk').addEventListener('pointerdown', e => { drag = { x: e.clientX, i: +$('angle').value }; $('walk').setPointerCapture(e.pointerId); });
$('walk').addEventListener('pointermove', e => { if (drag) show(drag.i - Math.round((e.clientX - drag.x) / ($('walk').clientWidth / 8))); });
['pointerup', 'pointercancel'].forEach(k => $('walk').addEventListener(k, () => { drag = null; }));

// Enquiry
const fields = ['name', 'phone', 'message'];
$('form').addEventListener('input', () => { try { sessionStorage.setItem('florenti.draft', JSON.stringify(fields.map(f => $(f).value))); } catch {} });
$('form').addEventListener('submit', async e => {
  e.preventDefault();
  const text = `${$('message').value}\n${t().name}: ${$('name').value}\n${t().phone}: ${$('phone').value}`;
  if (c.whatsapp || c.email) {
    const a = document.createElement('a');
    a.href = c.whatsapp ? `https://wa.me/${c.whatsapp}?text=${encodeURIComponent(text)}` : `mailto:${c.email}?subject=Florenti&body=${encodeURIComponent(text)}`;
    a.target = '_blank'; a.rel = 'noopener'; a.click();
    $('sent').textContent = t().opened;
  } else {
    try { await navigator.clipboard.writeText(text); $('sent').textContent = t().copied; } catch { $('sent').textContent = t().copyFail; }
  }
});

$('lang').addEventListener('click', () => {
  s.lang = s.lang === 'sq' ? 'en' : 'sq';
  store('florenti.lang', s.lang);
  const ids = [...byId.keys()].filter(id => new RegExp(`\\b${id}\\b`).test(autoMessage));
  $('sent').textContent = '';
  language(); fillMessage(ids);
});

const fromHash = () => { const id = location.hash.slice(1); if (byId.has(id)) { s.sel = id; setFloor(byId.get(id).floor, true); goto('apartments'); } };
addEventListener('hashchange', fromHash);
language();
try { (JSON.parse(sessionStorage.getItem('florenti.draft')) || []).forEach((v, i) => { $(fields[i]).value = v; }); } catch {}
fillMessage([]);
fromHash();
}
