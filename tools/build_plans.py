"""Rebuild data/apartments.js, data/models.js and img/plans/*.webp from the architect's PDFs.

Usage: python3 tools/build_plans.py <folder with the four "Baza e katit" PDFs>
Needs: pymupdf, shapely, pillow
"""
import glob, io, json, math, os, re, sys
import pymupdf
from PIL import Image
from shapely.geometry import MultiPoint, Point, Polygon
from shapely.ops import unary_union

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
PT = 47.244                                 # points per metre: the sheets are printed at 1:60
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


def outline(drawing):
    """All points of a filled shape, with curves flattened."""
    pts = []
    for it in drawing['items']:
        if it[0] == 'l': pts += [it[1], it[2]]
        elif it[0] == 'c':
            a, b, c, d = it[1:]
            pts += [a * (1 - t) ** 3 + b * 3 * t * (1 - t) ** 2 + c * 3 * t * t * (1 - t) + d * t ** 3 for t in (0, .33, .67, 1)]
        elif it[0] == 're': pts += [it[1].tl, it[1].tr, it[1].br, it[1].bl]
        elif it[0] == 'qu': pts += [it[1].ul, it[1].ur, it[1].lr, it[1].ll]
    return [(p.x, p.y) for p in pts]


def furniture(layer, long, deep, curved):
    """Kind of object from its size in metres. The plans reuse a small set of symbols."""
    if layer == '_Mobilje':
        if 1.9 < long < 2.1 and deep >= .8: return 'bed'
        if long < .42: return 'chair'
        if long <= .5 and deep <= .31: return 'nightstand'
        if (long, deep) == (1.2, .7): return 'table'
        if deep <= .16: return 'sofaArm'
        if long <= .66 and .25 <= deep <= .27: return 'sofaBack'
        if long <= .66 and long != .6 and .565 <= deep <= .585: return 'sofaSeat'
        if (long, deep) == (.63, .61): return 'coffee'
        if deep <= .31 and long >= 1.9: return 'tv'
        if long <= 1.7 and .59 <= max(deep, min(long, .6)) <= .68 and deep not in (.5, .49): return 'kitchen'
        return 'wardrobe'
    if deep < .05: return 'screen' if long > .5 else None
    if long > .7: return 'shower' if deep > .7 else None
    if (long, deep) == (.6, .6): return 'washer'
    return 'toilet' if curved else 'basin'


def cm(geom):
    """Exterior and holes of each part, in whole centimetres from the clip origin."""
    out = []
    for g in getattr(geom, 'geoms', [geom]):
        if g.geom_type != 'Polygon' or g.area < .01 * PT * PT: continue
        g = g.simplify(.4)
        out.append([[c for x, y in ring.coords[:-1] for c in (round((x - CLIP.x0) / PT * 100), round((y - CLIP.y0) / PT * 100))]
                    for ring in (g.exterior, *g.interiors)])
    return out


def sheet_parts(page):
    """Walls, windows, door leaves, tiles, furniture and room labels of a whole sheet."""
    walls, windows, doors, tiles, items = [], [], [], [], []
    for d in page.get_drawings():
        if 'f' not in d['type'] or not d['fill'] or d['rect'].x1 > 3750: continue
        layer = d.get('layer') or ''
        pts = outline(d)
        if len(pts) < 3: continue
        box = MultiPoint(pts).minimum_rotated_rectangle
        if box.geom_type != 'Polygon': continue
        c = list(box.exterior.coords)
        long, deep = sorted((round(math.dist(c[0], c[1]) / PT, 2), round(math.dist(c[1], c[2]) / PT, 2)), reverse=True)
        shade, alpha = round(d['fill'][0], 2), round(d['fill_opacity'], 2)
        wall_layer = layer.startswith(('_Mure', '_Shtylla', 'Structural - Bearing'))
        if wall_layer and ((shade == .25 and alpha == .75) or (shade == .62 and alpha == 1)):
            walls += rings(d)
        elif wall_layer and shade == 1 and .2 <= deep <= .31 and long >= .55: windows.append(box)
        elif wall_layer and shade == 1 and .02 <= deep <= .08 and .55 <= long <= 1.1: doors.append(box)
        elif layer == 'Drawing & Figure' and shade == .87 and alpha == 1: tiles += rings(d)
        elif layer.startswith(('_Mobilje', '_Elemente')) and long >= .3:
            curved = MultiPoint(pts).convex_hull.area < .955 * box.area
            kind = furniture(layer.split(' ')[0] if layer.startswith('_Elemente') else layer, long, deep, curved)
            if kind: items.append((kind, box))
    words = [w for w in page.get_text('words') if w[0] < 3750]
    names = [(ROOMS[k], w) for w in words for k in ROOMS if w[4].lower().startswith(k)]
    names += [('kitchen', w) for w in words if w[4].startswith('Ku')]
    sills = []
    for a, b in zip(words, words[1:]):
        if a[4] == 'P=' and b[4].isdigit(): sills.append((Point(a[0], a[1]), int(b[4])))
    return walls, windows, doors, tiles, items, names, sills


def model(unit, g, parts):
    walls, windows, doors, tiles, items, names, sills = parts
    area = g.buffer(.13 * PT, join_style=2)
    wall = unary_union([w for w in walls if w.intersects(area)]).buffer(.3).buffer(-.3).intersection(area)
    wins = []
    for w in windows:
        if w.intersection(area).area < .6 * w.area: continue
        near = min(sills, key=lambda s: s[0].distance(w)) if sills else None
        sill = near[1] if near and near[0].distance(w) < .8 * PT else 0
        wins.append([sill, cm(w)[0][0]])
    inside = g.buffer(-.02 * PT)
    solid = wall.buffer(1)
    labels = [[k, *(round(v / PT * 100) for v in ((w[0] + w[2]) / 2 - CLIP.x0, (w[1] + w[3]) / 2 - CLIP.y0))]
              for k, w in names if g.contains(Point((w[0] + w[2]) / 2, (w[1] + w[3]) / 2))]
    tile = unary_union([t for t in tiles if t.intersects(g)]).intersection(g)
    out = [t for t in getattr(tile, 'geoms', [tile])
           if any(k in OUTDOOR and t.buffer(2).contains(Point((w[0] + w[2]) / 2, (w[1] + w[3]) / 2)) for k, w in names)]
    # Some loggia names are printed outside the outline: use tiled areas on the edge without bathroom fixtures
    names_out = [k for k, _ in unit['rooms'] if k in OUTDOOR]
    for t in sorted(getattr(tile, 'geoms', [tile]), key=lambda t: -t.area):
        if len(out) >= len(names_out): break
        if t in out or t.area < 2 * PT * PT or t.distance(g.exterior) > .3 * PT: continue
        if any(k in ('toilet', 'basin', 'shower', 'washer') and t.intersects(b) for k, b in items): continue
        out.append(t)
        have = [l[0] for l in labels]
        k = next((k for k in names_out if have.count(k) < names_out.count(k)), None)
        if k: labels.append([k, round((t.centroid.x - CLIP.x0) / PT * 100), round((t.centroid.y - CLIP.y0) / PT * 100)])
    for l in labels:                        # the schedule and the drawing sometimes name it differently
        if l[0] in OUTDOOR and l[0] not in names_out: l[0] = names_out[0]
    rail = []
    for t in out:
        edge = t.exterior.intersection(g.exterior.buffer(.12 * PT)).difference(wall.buffer(.1 * PT))
        for line in getattr(edge, 'geoms', [edge]):
            if line.geom_type == 'LineString' and line.length > .3 * PT:
                rail.append([c for x, y in line.simplify(.6).coords for c in (round((x - CLIP.x0) / PT * 100), round((y - CLIP.y0) / PT * 100))])
    doors = [d for d in doors if all(d.distance(w) > 1 for w in windows)]   # the rest are window sashes
    leaves = []                             # each leaf is drawn as several nested shapes: keep the largest
    for d in sorted((d for d in doors if g.contains(d.centroid)), key=lambda d: -d.area):
        if all(d.centroid.distance(o.centroid) > .12 * PT for o in leaves): leaves.append(d)
    def place(p): return [round((p.x - CLIP.x0) / PT * 100), round((p.y - CLIP.y0) / PT * 100)]
    # Rooms are what is left of the floor once openings narrower than a door are closed
    free = g.difference(wall)
    cores = free.buffer(-.47 * PT, join_style=2)
    spaces = [c.buffer(.47 * PT, join_style=2).intersection(free) for c in getattr(cores, 'geoms', [cores]) if c.area > .002 * PT * PT]
    opened = unary_union(spaces)
    rest = free.difference(opened.buffer(.5))
    nooks = [r for r in getattr(rest, 'geoms', [rest]) if r.area > .7 * PT * PT]   # rooms narrower than a door opening
    small = [r for r in spaces + nooks if r.area < 4.6 * PT * PT and not any(r.intersects(t) for t in out)]
    inner = [(k, b) for k, b in items if inside.contains(b.centroid)]
    for k in ('wc', 'storage'):             # named outside the outline on the plan
        if k in [r[0] for r in unit['rooms']] and k not in [l[0] for l in labels]:
            hall = next((l for l in labels if l[0] == 'hall'), labels[0]); labels.append([k, hall[1], hall[2]])
    # WC and storage names are printed beside the room with a leader line: move them inside
    for lab in labels:
        if lab[0] not in ('wc', 'storage'): continue
        at = Point(lab[1] / 100 * PT + CLIP.x0, lab[2] / 100 * PT + CLIP.y0)
        fit = [r for r in small if any(k == 'toilet' and r.buffer(3).contains(b.centroid) for k, b in inner) == (lab[0] == 'wc')
               and not any(k in ('shower', 'washer') and r.intersects(b) for k, b in inner) and r.distance(at) < 5 * PT]
        if fit:
            best = min(fit, key=lambda r: r.distance(at)); small.remove(best); lab[1:] = place(best.centroid)
    # Wall above each door
    lintel = []
    for piece in getattr(free.difference(opened.buffer(.5)), 'geoms', []):
        for leaf in leaves:
            if piece.distance(leaf) > .12 * PT: continue
            c = list(piece.minimum_rotated_rectangle.exterior.coords)
            deep, long = sorted((math.dist(c[0], c[1]) / PT, math.dist(c[1], c[2]) / PT))
            if .6 < long < 1.25 and .08 < deep < .45: lintel.append(cm(piece.minimum_rotated_rectangle)[0][0]); break
    things = []
    for k, b in inner:
        c = [Point(p) for p in b.exterior.coords[:4]]
        sides = sorted((math.dist(c[0].coords[0], c[1].coords[0]), math.dist(c[1].coords[0], c[2].coords[0])))
        if k in ('wardrobe', 'kitchen') and sides[0] > .65 * PT and sum(q == 'chair' and o.distance(b) < .3 * PT for q, o in inner) > 3: k = 'table'
        if k == 'kitchen' and any(q == 'bed' and r.intersects(o.centroid) and r.intersects(b.centroid) for q, o in inner for r in spaces): k = 'wardrobe'
        if k == 'bed':                      # start at the head: the short side nearest a wall
            i = min((i for i in range(4) if c[i].distance(c[(i + 1) % 4]) < sides[1] - 1 or sides[0] == sides[1]),
                    key=lambda i: wall.distance(Point((c[i].x + c[(i + 1) % 4].x) / 2, (c[i].y + c[(i + 1) % 4].y) / 2)))
            things.append([k, [v for j in range(4) for v in place(c[(i + j) % 4])]])
        elif cm(b): things.append([k, cm(b)[0][0]])
    # Direction of the longest wall edge, so that the first view is square to the rooms
    p = max((g.exterior.coords[i:i + 2] for i in range(len(g.exterior.coords) - 1)), key=lambda e: math.dist(*e))
    turn = (math.degrees(math.atan2(p[1][1] - p[0][1], p[1][0] - p[0][0])) + 45) % 90 - 45
    return dict(turn=round(turn, 1), lintel=lintel, floor=cm(g), tile=cm(tile), wall=cm(wall), win=wins, rail=rail, labels=labels,
                door=[cm(d.buffer(.4))[0][0] for d in leaves],
                items=things)


def main(src):
    floors, apts, models = {}, [], {}
    for no, levels in SHEETS.items():
        path = glob.glob(os.path.join(src, no + '*.pdf'))[0]
        doc = pymupdf.open(path); page = doc[0]
        outlines = shapes(page); units = tables(page); parts = sheet_parts(page)
        key = levels[0]
        for u in units:
            hit = [g for g, nums in outlines if f"{u['gross']:.2f}" in nums]
            if len(hit) != 1:
                # one area is not printed inside its outline: match on the living room and kitchen instead
                need = {f'{v:.2f}' for k, v in u['rooms'] if k in ('living', 'kitchen', 'bedroom')}
                hit = [max(outlines, key=lambda o: len(need & o[1]))[0]]
                print('matched by rooms:', no, u['block'], u['n'], len(need))
            g = hit[0].simplify(.8)
            u['model'] = f"{u['block']}{key}-{u['n']}"
            models[u['model']] = model(u, g, parts)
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
                                 model=u['model'], rooms=u['rooms'], poly=u['poly'], c=u['c']))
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
    with open(os.path.join(ROOT, 'data/models.js'), 'w') as fh:
        fh.write('// Generated by tools/build_plans.py. 3D parts of each apartment type, in centimetres.\nexport default {\n')
        fh.write(',\n'.join(f'"{k}":' + json.dumps(m, separators=(',', ':')) for k, m in models.items()) + '\n};\n')
    print(len(apts), 'apartments', min(a['gross'] for a in apts), max(a['gross'] for a in apts))


main(sys.argv[1])
