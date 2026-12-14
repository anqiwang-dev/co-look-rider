#!/usr/bin/env python3
"""build the community map's one big plate: harvard square to back bay (anqi's call, nov 29:
the map should go wider and drag like a real map).

cambridge comes from the city of cambridge's own gis data (github.com/cambridgegis/
cambridgegis_data: building footprints, street centrelines, water bodies, open space,
bridges, the city boundary). boston south of the river comes from the back bay plate already
in public/plates (openstreetmap, scripts/build-plate.mjs), re-projected onto this plate's
frame; what of it lies inside the cambridge boundary is dropped, so nothing is drawn twice.

usage: python3 scripts/build-area.py <path to a cambridgegis_data checkout> [out.json]
writes the City shape (src/data/types.ts): local metres, y down, north up, equirectangular
about the bbox centre, like build-plate.mjs.
"""
import json
import math
import re
import sys

from shapely.geometry import LineString, Point, Polygon, shape
from shapely.prepared import prep

CGIS = sys.argv[1]
OUT = sys.argv[2] if len(sys.argv) > 2 else 'public/plates/area.json'

# all of cambridge, alewife and fresh pond to east cambridge, and back bay across the river
# (dec 13, anqi: "the map stops at a distance, make it expand"; was harvard square to back
# bay, 42.343 -71.124 42.378 -71.068). boston beyond back bay has no plate yet.
S, W, N, E = 42.343, -71.162, 42.405, -71.064
LAT0 = (S + N) / 2
M_LAT = 110540
M_LON = 111320 * math.cos(math.radians(LAT0))


def px(lon, lat):
    return ((lon - W) * M_LON, (N - lat) * M_LAT)


WIDTH, HEIGHT = px(E, S)
BOX = Polygon([(W, S), (E, S), (E, N), (W, N)])


ABBR = {'st': 'street', 'ave': 'avenue', 'dr': 'drive', 'rd': 'road', 'pl': 'place', 'ter': 'terrace', 'pkwy': 'parkway',
        'sq': 'square', 'mt': 'mount', 'ct': 'court', 'ln': 'lane', 'blvd': 'boulevard', 'hwy': 'highway', 'pk': 'park',
        'cir': 'circle', 'tpk': 'turnpike', 'aly': 'alley', 'sw': 'southwest'}


def full_name(name):
    # cambridge's centrelines abbreviate ("putnam ave"); the rest of the app writes names in full
    return ' '.join(ABBR.get(w, w) for w in name.split())


def fmt(v):
    v = round(v * 2) / 2  # half a metre is finer than the map ever shows
    return str(int(v)) if v == int(v) else f'{v:.1f}'


def ring_path(coords):
    pts = [px(x, y) for x, y in coords]
    if len(pts) < 3:
        return ''
    return 'M' + 'L'.join(f'{fmt(a)} {fmt(b)}' for a, b in pts) + 'Z'


def poly_paths(geom, tol=0.0, min_area=0.0):
    """a shapely (multi)polygon in degrees to path strings, simplified in metres"""
    out = []
    polys = list(geom.geoms) if geom.geom_type == 'MultiPolygon' else [geom]
    for p in polys:
        if p.is_empty:
            continue
        # simplify in metres: degrees scaled by the projection's own factors
        q = Polygon([px(x, y) for x, y in p.exterior.coords], [[px(x, y) for x, y in r.coords] for r in p.interiors])
        if q.area < min_area:
            continue
        if tol:
            q = q.simplify(tol, preserve_topology=True)
        if q.is_empty:
            continue
        for r in [q.exterior, *q.interiors]:
            cs = list(r.coords)
            if len(cs) >= 4:
                out.append('M' + 'L'.join(f'{fmt(a)} {fmt(b)}' for a, b in cs[:-1]) + 'Z')
    return out


def clip(g):
    if not g.is_valid:
        g = g.buffer(0)
    return g.intersection(BOX) if not BOX.contains(g) else g


def load(p):
    return json.load(open(f'{CGIS}/{p}'))


boundary = shape(load('Boundary/City_Boundary/BOUNDARY_CityBoundary.geojson')['features'][0]['geometry'])
in_cambridge = prep(boundary)

# ---- cambridge: buildings from the topojson (smaller than the geojson) ----
topo = load('Basemap/Buildings/BASEMAP_Buildings.topojson')
sx, sy = topo['transform']['scale']
tx, ty = topo['transform']['translate']
arcs = []
for arc in topo['arcs']:
    x = y = 0
    pts = []
    for dx, dy in arc:
        x += dx
        y += dy
        pts.append((x * sx + tx, y * sy + ty))
    arcs.append(pts)


def ring_of(idx):
    pts = []
    for i in idx:
        a = arcs[i] if i >= 0 else arcs[~i][::-1]
        pts.extend(a if not pts else a[1:])
    return pts


buildings = []
for g in topo['objects']['BASEMAP_Buildings']['geometries']:
    rings = []
    if g['type'] == 'Polygon':
        rings = [g['arcs']]
    elif g['type'] == 'MultiPolygon':
        rings = g['arcs']
    for poly in rings:
        outer = ring_of(poly[0])
        if len(outer) < 4:
            continue
        lon = sum(p[0] for p in outer) / len(outer)
        lat = sum(p[1] for p in outer) / len(outer)
        if not (W <= lon <= E and S <= lat <= N):
            continue
        buildings += poly_paths(Polygon(outer), tol=0.6, min_area=14)


def polys_from(path, tol=0.8, min_area=0):
    out = []
    for f in load(path)['features']:
        if not f.get('geometry'):
            continue
        g = shape(f['geometry'])
        if not g.intersects(BOX):
            continue
        out += poly_paths(clip(g), tol=tol, min_area=min_area)
    return out


water = polys_from('Hydro/Water_Bodies/HYDRO_WaterBodies.geojson', tol=1.5)
parks = polys_from('Recreation/Open_Space/RECREATION_OpenSpace.geojson', tol=1.0, min_area=60)
bridges = polys_from('Basemap/Bridges/BASEMAP_Bridges.geojson', tol=0.6)

# ---- cambridge: streets, as named segments ----
streets = []
for f in load('Trans/Street_Centerlines/TRANS_Centerlines.geojson')['features']:
    p = f['properties']
    name = full_name((p.get('Label') or p.get('Street') or '').strip().lower())
    if not name or not f.get('geometry'):
        continue
    g = shape(f['geometry'])
    lines = list(g.geoms) if g.geom_type == 'MultiLineString' else [g]
    kind = 'major' if p.get('MajorRoad') in (1, 2) else 'minor'
    for ln in lines:
        if not ln.intersects(BOX):
            continue
        m = LineString([px(x, y) for x, y in ln.coords]).simplify(1.0)
        cs = list(m.coords)
        for a, b in zip(cs, cs[1:]):
            streets.append({'name': name, 'kind': kind, 'a': [round(a[0], 1), round(a[1], 1)], 'b': [round(b[0], 1), round(b[1], 1)]})

# ---- boston south of the river: the back bay plate, re-projected ----
bb = json.load(open('public/plates/backbay.json'))
g = bb['geo']
B_LAT0 = (g['south'] + g['north']) / 2
B_M_LON = 111320 * math.cos(math.radians(B_LAT0))


def bb_ll(x, y):
    return (g['west'] + x / B_M_LON, g['north'] - y / M_LAT)


def bb_paths(d, drop_inside=True):
    out = []
    for sub in re.findall(r'M[^M]*', d):
        nums = [float(v) for v in re.findall(r'-?\d+(?:\.\d+)?', sub)]
        pts = [bb_ll(nums[i], nums[i + 1]) for i in range(0, len(nums) - 1, 2)]
        if len(pts) < 3:
            continue
        lon = sum(p[0] for p in pts) / len(pts)
        lat = sum(p[1] for p in pts) / len(pts)
        if not (W <= lon <= E and S <= lat <= N):
            continue
        if drop_inside and in_cambridge.contains(Point(lon, lat)):
            continue
        out.append(ring_path(pts))
    return [p for p in out if p]


buildings += bb_paths(bb['buildings'])
water += bb_paths(bb['water'], drop_inside=False)
parks += bb_paths(bb['parks'])
bridges += bb_paths(bb['bridges'], drop_inside=False)
for s in bb['streets']:
    a = bb_ll(*s['a'])
    b = bb_ll(*s['b'])
    mid = Point((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
    if in_cambridge.contains(mid) or not BOX.contains(mid):
        continue
    pa, pb = px(*a), px(*b)
    streets.append({'name': s['name'], 'kind': s['kind'], 'a': [round(pa[0], 1), round(pa[1], 1)], 'b': [round(pb[0], 1), round(pb[1], 1)]})

places = []
for pl in bb.get('places', []):
    lon, lat = bb_ll(*pl['at'])
    if W <= lon <= E and S <= lat <= N and not in_cambridge.contains(Point(lon, lat)):
        x, y = px(lon, lat)
        places.append({'name': pl['name'], 'at': [round(x, 1), round(y, 1)]})

plate = {
    'view': [0, 0, round(WIDTH, 1), round(HEIGHT, 1)],
    'unit': 'm',
    'attribution': 'city of cambridge gis · data © openstreetmap contributors',
    'geo': {'south': S, 'west': W, 'north': N, 'east': E},
    'buildings': ''.join(buildings),
    'parks': ''.join(parks),
    'water': ''.join(water),
    'bridges': ''.join(bridges),
    'streets': streets,
    'places': places,
}
json.dump(plate, open(OUT, 'w'), separators=(',', ':'))
print(f'{OUT}: {WIDTH:.0f} x {HEIGHT:.0f} m, {len(buildings)} buildings, {len(streets)} street segments, '
      f'water {len(plate["water"]) // 1000} kB, parks {len(plate["parks"]) // 1000} kB, '
      f'buildings {len(plate["buildings"]) // 1000} kB')
