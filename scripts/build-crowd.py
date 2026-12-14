#!/usr/bin/env python3
"""made-up reports from many riders, for the community map (anqi's call, nov 29: picture it
with thousands of reports; it should still read). sample data for the studio, labelled so
wherever it shows: counts and places only, never a rider, a route or a name.

reports gather at hotspots on real streets of the area plate (public/plates/area.json),
more of them on the corridors people ride most and on major streets; each hotspot is one
kind of problem seen by a few riders, the way real reports pile up at one corner.

usage: python3 scripts/build-crowd.py [public/plates/area.json] [public/plates/crowd.json]
"""
import json
import math
import random
import sys

AREA = sys.argv[1] if len(sys.argv) > 1 else 'public/plates/area.json'
OUT = sys.argv[2] if len(sys.argv) > 2 else 'public/plates/crowd.json'
random.seed(29)

plate = json.load(open(AREA))
g = plate['geo']
LAT0 = (g['south'] + g['north']) / 2
M_LAT = 110540
M_LON = 111320 * math.cos(math.radians(LAT0))

TAGS = ['pothole or surface defect', 'debris', 'vehicle in bike lane', 'door zone', 'close pass',
        'blocked or missing lane', 'dangerous intersection', 'construction', 'other']
STATUSES = ['sent', 'acknowledged', 'in progress', 'resolved']
CORRIDORS = ['massachusetts', 'cambridge street', 'broadway', 'hampshire', 'main street', 'western', 'river street', 'memorial',
             'mount auburn', 'putnam', 'prospect', 'commonwealth', 'boylston', 'beacon', 'brattle', 'concord', 'harvard street']

streets = plate['streets']


def length(s):
    return math.hypot(s['b'][0] - s['a'][0], s['b'][1] - s['a'][1])


def weight(s):
    w = length(s)
    if s['kind'] == 'major':
        w *= 2
    if any(c in s['name'] for c in CORRIDORS):
        w *= 4
    return w


weights = [weight(s) for s in streets]
total = sum(weights)

# a coarse grid of the segments, to find the cross street near a point quickly
CELL = 80
grid = {}
for i, s in enumerate(streets):
    for t in (0, 0.5, 1):
        x = s['a'][0] + (s['b'][0] - s['a'][0]) * t
        y = s['a'][1] + (s['b'][1] - s['a'][1]) * t
        grid.setdefault((int(x // CELL), int(y // CELL)), set()).add(i)


def dist_to(s, x, y):
    ax, ay = s['a']
    bx, by = s['b']
    dx, dy = bx - ax, by - ay
    L2 = dx * dx + dy * dy or 1
    t = max(0, min(1, ((x - ax) * dx + (y - ay) * dy) / L2))
    return math.hypot(ax + dx * t - x, ay + dy * t - y)


def cross_street(name, x, y):
    best = None
    for cx in range(int(x // CELL) - 1, int(x // CELL) + 2):
        for cy in range(int(y // CELL) - 1, int(y // CELL) + 2):
            for i in grid.get((cx, cy), ()):
                s = streets[i]
                if s['name'] == name:
                    continue
                d = dist_to(s, x, y)
                if d < 70 and (best is None or d < best[0]):
                    best = (d, s['name'])
    return best[1] if best else None


def pick_segment():
    r = random.random() * total
    for i, w in enumerate(weights):
        r -= w
        if r <= 0:
            return streets[i]
    return streets[-1]


def pick_tag(major):
    table = ([('close pass', 24), ('vehicle in bike lane', 22), ('dangerous intersection', 14), ('door zone', 14),
              ('pothole or surface defect', 12), ('blocked or missing lane', 7), ('debris', 4), ('construction', 3)]
             if major else
             [('door zone', 26), ('pothole or surface defect', 22), ('vehicle in bike lane', 16), ('close pass', 12),
              ('debris', 8), ('blocked or missing lane', 6), ('dangerous intersection', 6), ('construction', 4)])
    r = random.random() * sum(w for _, w in table)
    for t, w in table:
        r -= w
        if r <= 0:
            return t
    return table[0][0]


places = []
place_ix = {}
rows = []
HOTSPOTS = 430
for _ in range(HOTSPOTS):
    s = pick_segment()
    t = random.random()
    hx = s['a'][0] + (s['b'][0] - s['a'][0]) * t
    hy = s['a'][1] + (s['b'][1] - s['a'][1]) * t
    tag = pick_tag(s['kind'] == 'major')
    cross = cross_street(s['name'], hx, hy)
    place = f"{s['name']} at {cross}" if cross else s['name']
    if place not in place_ix:
        place_ix[place] = len(places)
        places.append(place)
    n = 1 + min(14, int(random.expovariate(1 / 2.6)))
    # along the street, a little either way
    ux, uy = s['b'][0] - s['a'][0], s['b'][1] - s['a'][1]
    L = math.hypot(ux, uy) or 1
    ux, uy = ux / L, uy / L
    for _ in range(n):
        along = random.gauss(0, 9)
        across = random.gauss(0, 2.5)
        x = hx + ux * along - uy * across
        y = hy + uy * along + ux * across
        lat = g['north'] - y / M_LAT
        lon = g['west'] + x / M_LON
        days = int(random.random() ** 1.6 * 60)
        riders = 1 + min(29, int(random.expovariate(1 / 2.2)))
        status = 'sent' if days < 4 else random.choices(STATUSES, weights=[45, 30, 15, 10])[0]
        rows.append([round(lat, 6), round(lon, 6), TAGS.index(tag), riders, STATUSES.index(status), days, place_ix[place]])

json.dump({
    'note': 'made-up reports for the studio, to show the map with many riders on it. not real data.',
    'tags': TAGS,
    'statuses': STATUSES,
    'places': places,
    'rows': rows,
}, open(OUT, 'w'), separators=(',', ':'))
print(f'{OUT}: {len(rows)} sample reports at {HOTSPOTS} hotspots, {len(places)} places')
