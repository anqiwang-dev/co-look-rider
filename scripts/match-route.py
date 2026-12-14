#!/usr/bin/env python3
"""put each ride's route on the streets it was ridden on (map matching).

the unit's gps drifts 9 to 28 m in these streets, so the raw line wanders across blocks
and cuts through buildings. this snaps every gps fix onto the street network of the big
plate (public/plates/area.json, the streets the maps draw) with a hidden markov model:
each fix may be on any street within reach, and the chosen path is the one whose steps
along the streets best agree with the steps between fixes (viterbi, as in newson and
krumm 2009). a fix with no street in reach (a path through a park) keeps its gps spot.

it keeps one point per second, so the ride's other arrays (t, cum, speed) still line up,
moves each event to where the matched line is at its second, and keeps the gps line as
`routeGps` so the change can be undone or compared.

usage: python3 scripts/match-route.py public/rides/r-2026-11-15-1409.json [...]
       python3 scripts/match-route.py --all          # every ride in public/rides/index.json
"""
import heapq
import json
import math
import os
import sys
from collections import defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
PUB = os.path.join(HERE, '..', 'public')
M_PER_LAT = 110540

SIGMA = 14.0  # m: the gps error a fix is expected to carry, once its steady offset is taken off
BETA = 1.5  # m: how much the street distance between fixes may differ from the straight one
REACH = 40.0  # m: streets further than this from a fix are not candidates
OFF = 26.0  # m: a ride with much of its gps further than this from any street went off the
# streets (a river path, a park): its line is kept as recorded, only smoothed
SHIFT = 12.0  # m: the furthest the whole ride's gps may be moved before matching
SPUR = 25  # fixes: an out-and-back up a side street shorter than this is gps noise, not a ride
KEEP = 6  # candidates per fix


def m_per_lon(g):
    return 111320 * math.cos(((g['south'] + g['north']) / 2) * math.pi / 180)


def to_latlon(plate, x, y):
    g = plate['geo']
    return g['north'] - y / M_PER_LAT, g['west'] + x / m_per_lon(g)


def to_plate(plate, lat, lon):
    g = plate['geo']
    return (lon - g['west']) * m_per_lon(g), (g['north'] - lat) * M_PER_LAT


# ---------------- the street network ----------------


def seg_x(a, b, c, d):
    """where segment ab crosses cd, as the fraction along ab, or None"""
    r = (b[0] - a[0], b[1] - a[1])
    s = (d[0] - c[0], d[1] - c[1])
    den = r[0] * s[1] - r[1] * s[0]
    if abs(den) < 1e-9:
        return None
    t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den
    u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den
    if -1e-6 <= t <= 1 + 1e-6 and -1e-6 <= u <= 1 + 1e-6:
        return t
    return None


def near_t(a, b, p, tol):
    """fraction along ab of p's foot, when p lies within tol of ab's inside"""
    dx, dy = b[0] - a[0], b[1] - a[1]
    L2 = dx * dx + dy * dy
    if L2 == 0:
        return None
    t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2
    if t <= 0.001 or t >= 0.999:
        return None
    fx, fy = a[0] + t * dx, a[1] + t * dy
    return t if math.hypot(p[0] - fx, p[1] - fy) <= tol else None


def build_network(streets):
    """split the plate's straight street pieces where they cross or one ends on another,
    so the pieces join at every junction"""
    segs = [((s['a'][0], s['a'][1]), (s['b'][0], s['b'][1])) for s in streets]
    cell = 120.0
    grid = defaultdict(list)
    for i, (a, b) in enumerate(segs):
        x0, x1 = sorted((a[0], b[0]))
        y0, y1 = sorted((a[1], b[1]))
        for gx in range(int(x0 // cell), int(x1 // cell) + 1):
            for gy in range(int(y0 // cell), int(y1 // cell) + 1):
                grid[(gx, gy)].append(i)
    cuts = defaultdict(set)
    for cellsegs in grid.values():
        for ii in range(len(cellsegs)):
            for jj in range(ii + 1, len(cellsegs)):
                i, j = cellsegs[ii], cellsegs[jj]
                a, b = segs[i]
                c, d = segs[j]
                t = seg_x(a, b, c, d)
                if t is not None:
                    u = seg_x(c, d, a, b)
                    cuts[i].add(round(t, 6))
                    if u is not None:
                        cuts[j].add(round(u, 6))
                # t-junctions: an end of one a hair from the inside of the other
                for p in (c, d):
                    t2 = near_t(a, b, p, 2.5)
                    if t2 is not None:
                        cuts[i].add(round(t2, 6))
                for p in (a, b):
                    t2 = near_t(c, d, p, 2.5)
                    if t2 is not None:
                        cuts[j].add(round(t2, 6))
    nodes = {}
    coords = []

    def node(p):
        k = (round(p[0] * 2) / 2, round(p[1] * 2) / 2)  # half-metre snap joins ends that meet
        if k not in nodes:
            nodes[k] = len(coords)
            coords.append(k)
        return nodes[k]

    edges = []  # (u, v, length)
    for i, (a, b) in enumerate(segs):
        ts = sorted({0.0, 1.0} | {t for t in cuts[i] if 0 < t < 1})
        pts = [(a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])) for t in ts]
        for p, q in zip(pts, pts[1:]):
            u, v = node(p), node(q)
            if u != v:
                edges.append((u, v, math.dist(coords[u], coords[v])))
    adj = defaultdict(list)
    for k, (u, v, L) in enumerate(edges):
        adj[u].append((v, L))
        adj[v].append((u, L))
    return coords, edges, adj


def edge_index(coords, edges, cell=60.0):
    grid = defaultdict(list)
    for k, (u, v, _) in enumerate(edges):
        a, b = coords[u], coords[v]
        x0, x1 = sorted((a[0], b[0]))
        y0, y1 = sorted((a[1], b[1]))
        for gx in range(int(x0 // cell), int(x1 // cell) + 1):
            for gy in range(int(y0 // cell), int(y1 // cell) + 1):
                grid[(gx, gy)].append(k)
    return grid, cell


def candidates(p, coords, edges, index, reach=REACH):
    grid, cell = index
    gx, gy = int(p[0] // cell), int(p[1] // cell)
    seen = set()
    out = []
    span = max(1, int(math.ceil(reach / cell)))
    for dx in range(-span, span + 1):
        for dy in range(-span, span + 1):
            for k in grid.get((gx + dx, gy + dy), ()):
                if k in seen:
                    continue
                seen.add(k)
                u, v, L = edges[k]
                a, b = coords[u], coords[v]
                ex, ey = b[0] - a[0], b[1] - a[1]
                t = 0.0 if L == 0 else max(0.0, min(1.0, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / (L * L)))
                q = (a[0] + t * ex, a[1] + t * ey)
                d = math.dist(p, q)
                if d <= reach:
                    out.append((d, k, t, q))
    out.sort()
    return out[:KEEP]


def nearest(p, coords, edges, index, cap):
    grid, cell = index
    gx, gy = int(p[0] // cell), int(p[1] // cell)
    best = cap
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for k in grid.get((gx + dx, gy + dy), ()):
                u, v, L = edges[k]
                a, b = coords[u], coords[v]
                ex, ey = b[0] - a[0], b[1] - a[1]
                t = 0.0 if L == 0 else max(0.0, min(1.0, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / (L * L)))
                d = math.hypot(p[0] - a[0] - t * ex, p[1] - a[1] - t * ey)
                if d < best:
                    best = d
    return best


def steady_offset(points, coords, edges, index):
    """the gps here sits off the streets by much the same amount all ride long (tall
    buildings, one side of the sky): find the one shift that lays the whole line closest to
    the streets, coarse then fine, with each fix's pull capped so a stretch off the streets
    (a park path) does not drag the rest"""
    pts = points[:: max(1, len(points) // 120)]
    cap = 20.0

    def score(dx, dy):
        return sum(min(cap, nearest((x + dx, y + dy), coords, edges, index, cap)) ** 2 for x, y in pts)

    best = (score(0, 0), 0.0, 0.0)
    for step, span, fine in ((4.0, SHIFT, False), (1.0, 4.0, True)):
        c = (best[1], best[2]) if fine else (0.0, 0.0)
        n = int(span / step)
        for i in range(-n, n + 1):
            for j in range(-n, n + 1):
                dx, dy = c[0] + i * step, c[1] + j * step
                if math.hypot(dx, dy) > SHIFT:
                    continue
                sc = score(dx, dy)
                if sc < best[0]:
                    best = (sc, dx, dy)
    # only worth it when it clearly lays more of the ride on the streets
    near = lambda dx, dy: sum(1 for x, y in pts if nearest((x + dx, y + dy), coords, edges, index, 12.0) < 12.0)
    if near(best[1], best[2]) < near(0, 0) * 1.2 + 3:
        return 0.0, 0.0
    return best[1], best[2]


def dijkstra(adj, src, cutoff):
    dist = {src: 0.0}
    h = [(0.0, src)]
    while h:
        d, u = heapq.heappop(h)
        if d > dist.get(u, 1e18) or d > cutoff:
            continue
        for v, L in adj[u]:
            nd = d + L
            if nd < dist.get(v, 1e18) and nd <= cutoff:
                dist[v] = nd
                heapq.heappush(h, (nd, v))
    return dist


def street_gap(c1, c2, edges, adj, cutoff, cache):
    """how far along the streets from one candidate's spot to the other's"""
    _, k1, t1, _ = c1
    _, k2, t2, _ = c2
    u1, v1, L1 = edges[k1]
    u2, v2, L2 = edges[k2]
    if k1 == k2:
        return abs(t1 - t2) * L1
    best = 1e18
    for end1, off1 in ((u1, t1 * L1), (v1, (1 - t1) * L1)):
        key = (end1, round(cutoff))
        if key not in cache:
            cache[key] = dijkstra(adj, end1, cutoff)
        dm = cache[key]
        for end2, off2 in ((u2, t2 * L2), (v2, (1 - t2) * L2)):
            if end2 in dm:
                best = min(best, off1 + dm[end2] + off2)
    return best


def match(points, coords, edges, adj, index, reach=REACH):
    """viterbi over each run of fixes that has streets in reach; fixes without keep their spot"""
    cands = [candidates(p, coords, edges, index, reach) for p in points]
    out = list(points)
    i = 0
    n = len(points)
    while i < n:
        if not cands[i]:
            i += 1
            continue
        j = i
        while j + 1 < n and cands[j + 1]:
            j += 1
        # run i..j
        cost = [c[0] ** 2 / (2 * SIGMA**2) for c in cands[i]]
        back = []
        for t in range(i + 1, j + 1):
            gap = math.dist(points[t - 1], points[t])
            cutoff = gap * 3 + 80
            cache = {}
            new_cost = []
            new_back = []
            for c2 in cands[t]:
                emit = c2[0] ** 2 / (2 * SIGMA**2)
                best, arg = 1e18, 0
                for a, c1 in enumerate(cands[t - 1]):
                    d = street_gap(c1, c2, edges, adj, cutoff, cache)
                    trans = 60.0 if d >= 1e17 else abs(d - gap) / BETA
                    if cost[a] + trans < best:
                        best, arg = cost[a] + trans, a
                new_cost.append(best + emit)
                new_back.append(arg)
            cost = new_cost
            back.append(new_back)
        k = min(range(len(cost)), key=lambda x: cost[x])
        chosen = [k]
        for bp in reversed(back):
            k = bp[k]
            chosen.append(k)
        chosen.reverse()
        picked = [cands[t][k] for t, k in zip(range(i, j + 1), chosen)]
        picked = unspur(picked, coords, edges)
        picked = unloop(picked, coords, edges)
        for t, c in zip(range(i, j + 1), picked):
            out[t] = c[3]
        i = j + 1
    return out


def street_way(a, b, n, coords, edges, adj, index, reach=150.0):
    """the shortest way along the streets from near a to near b, as n evenly spaced points;
    none when the streets do not join them within twice the straight distance"""
    ca = candidates(a, coords, edges, index, reach)
    cb = candidates(b, coords, edges, index, reach)
    if not ca or not cb:
        return None
    limit = 2.0 * math.dist(a, b) + 150
    best = None
    for _, ka, ta, qa in ca[:4]:
        for src, off_a in ((edges[ka][0], ta * edges[ka][2]), (edges[ka][1], (1 - ta) * edges[ka][2])):
            prev = {src: None}
            dist = {src: 0.0}
            h = [(0.0, src)]
            while h:
                d, u = heapq.heappop(h)
                if d > dist[u] or d > limit:
                    continue
                for v, L in adj[u]:
                    if d + L < dist.get(v, 1e18):
                        dist[v] = d + L
                        prev[v] = u
                        heapq.heappush(h, (d + L, v))
            for _, kb, tb, qb in cb[:4]:
                for dst, off_b in ((edges[kb][0], tb * edges[kb][2]), (edges[kb][1], (1 - tb) * edges[kb][2])):
                    if dst in dist:
                        total = math.dist(a, qa) + off_a + dist[dst] + off_b + math.dist(qb, b)
                        if total <= limit and (best is None or total < best[0]):
                            path = []
                            u = dst
                            while u is not None:
                                path.append(coords[u])
                                u = prev[u]
                            best = (total, [qa] + path[::-1] + [qb])
    if not best:
        return None
    line = best[1]
    cum = [0.0]
    for p, q in zip(line, line[1:]):
        cum.append(cum[-1] + math.dist(p, q))
    out = []
    for i in range(n):
        target = cum[-1] * i / max(1, n - 1)
        j = max(1, next((j for j in range(1, len(cum)) if cum[j] >= target), len(cum) - 1))
        f = (target - cum[j - 1]) / ((cum[j] - cum[j - 1]) or 1)
        p, q = line[j - 1], line[j]
        out.append((p[0] + f * (q[0] - p[0]), p[1] + f * (q[1] - p[1])))
    return out


def unloop(picked, coords, edges):
    """take out short loops: the matched line leaves a corner and comes back to the same
    corner within a few seconds (gps noise round a block). folded onto the corner"""
    for _ in range(6):
        visits = []  # (fix, junction)
        for n in range(1, len(picked)):
            k1, k2 = picked[n - 1][1], picked[n][1]
            if k1 == k2:
                continue
            shared = set(edges[k1][:2]) & set(edges[k2][:2])
            if shared:
                visits.append((n, next(iter(shared))))
        cut = None
        for a in range(len(visits)):
            for b in range(a + 1, len(visits)):
                if visits[b][0] - visits[a][0] > SPUR:
                    break
                if visits[b][1] == visits[a][1]:
                    cut = (visits[a][0], visits[b][0], visits[a][1])
                    break
            if cut:
                break
        if not cut:
            return picked
        n0, n1, node = cut
        keep = picked[n0 - 1][1]
        for n in range(n0, n1):
            picked[n] = (0.0, keep, None, coords[node])
    return picked


def unspur(picked, coords, edges):
    """take out the short trips up a side street and straight back: noise in the gps makes
    the matched line duck into a side street for a few seconds and return the way it came.
    a rider who did that would be seen doing it for longer; these are folded back onto the
    corner, as a pause where the side street meets the street ridden"""
    blocks = []  # [edge, start, end]
    for n, c in enumerate(picked):
        if blocks and blocks[-1][0] == c[1]:
            blocks[-1][2] = n
        else:
            blocks.append([c[1], n, n])
    changed = True
    while changed:
        changed = False
        for b in range(1, len(blocks) - 1):
            k, s0, s1 = blocks[b]
            if s1 - s0 + 1 > SPUR:
                continue
            prev_k, next_k = blocks[b - 1][0], blocks[b + 1][0]
            ends = set(edges[k][:2])
            enter = ends & set(edges[prev_k][:2])
            leave = ends & set(edges[next_k][:2])
            common = enter & leave
            if not common:
                continue
            node = next(iter(common))
            q = coords[node]
            for n in range(s0, s1 + 1):
                picked[n] = (0.0, prev_k, None, q)
            blocks[b][0] = prev_k
            changed = True
        # merge blocks that now share an edge
        merged = []
        for bl in blocks:
            if merged and merged[-1][0] == bl[0]:
                merged[-1][2] = bl[2]
            else:
                merged.append(bl)
        if len(merged) == len(blocks):
            break
        blocks = merged
    return picked


def at_time(route, ts, t):
    if t <= ts[0]:
        return route[0]
    for i in range(1, len(ts)):
        if ts[i] >= t:
            f = (t - ts[i - 1]) / ((ts[i] - ts[i - 1]) or 1)
            a, b = route[i - 1], route[i]
            return [a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1])]
    return route[-1]


def main(paths):
    area = json.load(open(os.path.join(PUB, 'plates', 'area.json')))
    coords, edges, adj = build_network(area['streets'])
    index = edge_index(coords, edges)
    print(f'street network: {len(coords)} junctions, {len(edges)} pieces')
    plates = {}
    entries = {e['id']: e for e in json.load(open(os.path.join(PUB, 'rides', 'index.json')))}
    for path in paths:
        ride = json.load(open(path))
        entry = entries.get(ride['id'], {})
        name = entry.get('plate') or 'backbay'
        if name not in plates:
            plates[name] = json.load(open(os.path.join(PUB, 'plates', name + '.json')))
        own = plates[name]
        if not own.get('geo') or entry.get('fixture'):
            print(f"{ride['id']}: no real location (fixture or no geo), left as it is")
            continue
        gps = ride.get('routeGps') or ride['route']
        # the ride's own plate to the big one and back, through latitude and longitude
        big = [to_plate(area, *to_latlon(own, x, y)) for x, y in gps]
        dist = [nearest(p, coords, edges, index, OFF) for p in big]
        far = sum(1 for d in dist if d >= OFF)
        dx = dy = 0.0
        if far > 0.3 * len(big):
            # a line this far from every street (the nov 9 test: a smoothed line from the
            # phone's location, out over the river) is not a ride anyone could take: it goes
            # onto the nearest streets that follow it, wherever they are, so it stays on land
            # it takes the shortest way along the streets from where it began to where it ended
            snapped = street_way(big[0], big[-1], len(big), coords, edges, adj, index, 180.0) or match(big, coords, edges, adj, index, reach=180.0)
            print(f"{ride['id']}: {far} of {len(big)} fixes over {OFF:.0f} m from any street (off the map's streets, some over the river): drawn along the streets from its start to its end")
        else:
            dx, dy = steady_offset(big, coords, edges, index)
            shifted = [(x + dx, y + dy) for x, y in big]
            snapped = match(shifted, coords, edges, adj, index)
        back = [list(to_plate(own, *to_latlon(area, x, y))) for x, y in snapped]
        moved = [math.dist(a, b) for a, b in zip(big, snapped)]
        kept = sum(1 for m in moved if m == 0)
        ride['routeGps'] = gps
        ride['route'] = [[round(x, 2), round(y, 2)] for x, y in back]
        ts = ride.get('t') or list(range(len(gps)))
        for e in ride.get('events', []):
            e['x'], e['y'] = [round(v, 2) for v in at_time(ride['route'], ts, e['t'])]
        json.dump(ride, open(path, 'w'), separators=(',', ':'))
        ms = sorted(moved)
        print(f"{ride['id']}: steady offset {math.hypot(dx, dy):.1f} m ({dx:+.0f} east, {-dy:+.0f} north); {len(gps)} fixes, moved median {ms[len(ms) // 2]:.1f} m, max {ms[-1]:.1f} m, {kept} with no street in reach kept as recorded")


if __name__ == '__main__':
    args = sys.argv[1:]
    if args == ['--all']:
        idx = json.load(open(os.path.join(PUB, 'rides', 'index.json')))
        args = [os.path.join(PUB, 'rides', e['id'] + '.json') for e in idx if not e.get('fixture')]
    main(args)
