"""Rebuild data/apartments.js and img/plans/*.webp from the architect's PDFs.

Usage: python3 tools/build_plans.py <folder with the four "Baza e katit" PDFs>
Needs: pymupdf, shapely, pillow
"""
import glob, io, json, os, re, sys
import pymupdf
from PIL import Image
from shapely.geometry import Point, Polygon

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SHEETS = {'06': [1, 2, 3, 4], '07': [5], '08': [6], '09': [7]}
CLIP = pymupdf.Rect(520, 300, 3460, 2000)   # building area on the sheet, in points
DPI = 96
HIDE = ['Dimension', 'Annotation', 'Marker', 'Grid', 'Zone', 'Site', 'Ventil',
        'Drawing &', '2D Draft', 'Njesite']
ROOMS = {'korridor': 'hall', 'q.ditor': 'living', 'kuzh.t': 'kitchen', 'depo': 'storage',
         'dh.gjumi': 'bedroom', 'banjo': 'bath', 'wc': 'wc', 'ballkon': 'balcony',
         'lozhë': 'loggia', 'terasë': 'terrace'}
OUTDOOR = {'balcony', 'loggia', 'terrace'}
PER_FLOOR = {'A': 9, 'B': 5}                # apartments per floor on floors 1-4


def rings(drawing):
    out, cur = [], []
    for it in drawing['items']:
        if it[0] == 'l':
            a, b = it[1], it[2]
            if not cur or abs(cur[-1][0] - a.x) + abs(cur[-1][1] - a.y) > .01:
                if cur: out.append(cur)
                cur = [(a.x, a.y)]
            cur.append((b.x, b.y))
        elif it[0] == 're':
            r = it[1]
            out.append([(r.x0, r.y0), (r.x1, r.y0), (r.x1, r.y1), (r.x0, r.y1)])
    if cur: out.append(cur)
    return [Polygon(r).buffer(0) for r in out if len(r) > 2]


def shapes(page):
    """Outline of each apartment, keyed by the area printed inside it."""
    words = [w for w in page.get_text('words') if w[0] < 3750]
    out = []
    for d in page.get_drawings():
        if 'f' not in d['type'] or not d['fill'] or max(d['fill']) - min(d['fill']) < .03: continue
        if not .09 < d['fill_opacity'] < .6: continue
        if d['rect'].width * d['rect'].height < 100000: continue
        rs = rings(d)
        if not rs: continue
        g = max(rs, key=lambda r: r.area)
        if not 115000 < g.area < 560000: continue
        nums = {w[4] for w in words if g.contains(Point((w[0] + w[2]) / 2, (w[1] + w[3]) / 2))}
        out.append((g, nums))
    return out


def tables(page):
    """Apartment schedule printed at the right edge of the sheet."""
    clip = pymupdf.Rect(3805, 860, 3968, 1720)
    words = [w for w in page.get_text('words', clip=clip)]
    units = []
    for lo, hi in ((3805, 3886), (3886, 3968)):
        col = sorted((w for w in words if lo <= w[0] < hi), key=lambda w: (w[1] + w[3]) / 2)
        lines = []
        for w in col:
            y = (w[1] + w[3]) / 2
            if lines and abs(lines[-1][0] - y) < 2.2: lines[-1][1].append(w)
            else: lines.append([y, [w]])
        cur = None
        for _, ws in lines:
            t = ' '.join(w[4] for w in sorted(ws))
            m = re.match(r'Banesa ([AB])(\d)-(\d+)', t)
            if m:
                cur = dict(block=m[1], n=int(m[3]), gross=None, net=None, rooms=[])
                units.append(cur); continue
            if not cur: continue
            m = re.search(r'(\d+\.\d\d) ?m', t)
            if not m: continue
            v = float(m[1]); low = t.lower()
            if low.startswith('total'): cur['net'] = v; cur = None; continue
            kind = next((k for a, k in ROOMS.items() if low.startswith(a)), None)
            if kind: cur['rooms'].append([kind, v])
            elif cur['gross'] is None: cur['gross'] = v
    return units


def main(src):
    floors, apts = {}, []
    for no, levels in SHEETS.items():
        path = glob.glob(os.path.join(src, no + '*.pdf'))[0]
        doc = pymupdf.open(path); page = doc[0]
        outlines = shapes(page); units = tables(page)
        key = levels[0]
        for u in units:
            hit = [g for g, nums in outlines if f"{u['gross']:.2f}" in nums]
            if len(hit) != 1:
                # one area is not printed inside its outline: match on the living room and kitchen instead
                need = {f'{v:.2f}' for k, v in u['rooms'] if k in ('living', 'kitchen', 'bedroom')}
                hit = [max(outlines, key=lambda o: len(need & o[1]))[0]]
                print('matched by rooms:', no, u['block'], u['n'], len(need))
            g = hit[0].simplify(.8)
            u['poly'] = [[round(x - CLIP.x0), round(y - CLIP.y0)] for x, y in g.exterior.coords[:-1]]
            p = g.representative_point(); u['c'] = [round(p.x - CLIP.x0), round(p.y - CLIP.y0)]
            s = round(sum(v for _, v in u['rooms']), 2)
            if abs(s - u['net']) > .015: print('sum differs:', no, u['block'], u['n'], s, u['net'])
        assert len({json.dumps(u['poly']) for u in units}) == len(units) == len(outlines), (no, len(units), len(outlines))
        for f in levels:
            floors[f] = key
            for u in units:
                step = PER_FLOOR[u['block']] * (f - 1) if len(levels) > 1 else 0
                apts.append(dict(id=f"{u['block']}{f}-{u['n'] + step}", floor=f, block=u['block'],
                                 beds=sum(k == 'bedroom' for k, _ in u['rooms']),
                                 gross=u['gross'], net=u['net'],
                                 out=round(sum(v for k, v in u['rooms'] if k in OUTDOOR), 2),
                                 rooms=u['rooms'], poly=u['poly'], c=u['c']))
        off = [k for k, v in doc.get_ocgs().items() if any(h in v['name'] for h in HIDE)]
        doc.set_layer(-1, off=off)
        page.add_redact_annot(page.rect)
        page.apply_redactions(images=0, graphics=0, text=0)
        buf = io.BytesIO(doc.tobytes()); page = pymupdf.open('pdf', buf)[0]
        pix = page.get_pixmap(clip=CLIP, dpi=DPI, colorspace=pymupdf.csGRAY)
        im = Image.frombytes('L', (pix.width, pix.height), pix.samples)
        im.save(os.path.join(ROOT, f'img/plans/floor-{key}.webp'), quality=72, method=4)
    apts.sort(key=lambda a: (a['floor'], a['block'], int(a['id'].split('-')[1])))
    with open(os.path.join(ROOT, 'data/apartments.js'), 'w') as fh:
        fh.write('// Generated by tools/build_plans.py from the architect\'s floor plans. Areas in m².\n')
        fh.write(f'const PLAN_SIZE = [{round(CLIP.width)}, {round(CLIP.height)}];\n')
        fh.write(f'const FLOOR_PLAN = {json.dumps(floors)};\nconst APARTMENTS = [\n')
        fh.write(',\n'.join(json.dumps(a, separators=(',', ':')) for a in apts) + '\n];\n')
    print(len(apts), 'apartments', min(a['gross'] for a in apts), max(a['gross'] for a in apts))


main(sys.argv[1])
