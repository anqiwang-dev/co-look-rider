#!/usr/bin/env python3
"""blur faces and plates in a ride's photos before they leave the phone (anqi's open item,
nov 30: the frames the city and other riders see showed readable plates).

the unit's own detector already found every person and vehicle in each frame (the ride's
`tracks`, yolo boxes in the 1520 x 2028 display frame). for each photo this takes the boxes
nearest its moment and blurs:
  - every person, the whole box and a little round it (faces, and whoever they are)
  - every car, truck, bus or motorcycle close enough for its plate to read: the band where
    a plate sits, the lower middle of the box
it writes the blurred copy next to the original as <name>.blur.jpg; the app shows that copy
wherever a photo is seen by anyone but the rider who took it. the original never changes.

in a real build this runs on the phone, before upload. here it runs once per ride folder:
  python3 scripts/blur-frames.py public/rides/r-2026-11-15-1409.json [...]
"""
import json
import os
import sys

from PIL import Image, ImageFilter

CAM_W, CAM_H = 1520, 2028
WIN = 0.35  # seconds: the boxes that count for a photo, as the app's FRAME_WIN
PEOPLE = {'person'}
VEHICLES = {'car', 'truck', 'bus', 'motorcycle'}
PLATE_MIN_W = 0.06  # a vehicle narrower than this share of the frame is too far for its plate to read


def boxes_at(ride, t):
    out = []
    for tr in (ride.get('tracks') or {}).get('tracks', []):
        if tr['cls'] not in PEOPLE | VEHICLES:
            continue
        near = [b for b in tr['boxes'] if abs(b[0] - t) <= WIN]
        if not near:
            continue
        b = min(near, key=lambda q: abs(q[0] - t))
        out.append((tr['cls'], b[1], b[2], b[3], b[4]))
    return out


def blur_region(im, x0, y0, x1, y1):
    x0, y0 = max(0, int(x0)), max(0, int(y0))
    x1, y1 = min(im.width, int(x1)), min(im.height, int(y1))
    if x1 - x0 < 2 or y1 - y0 < 2:
        return 0
    crop = im.crop((x0, y0, x1, y1))
    r = max(6, int(min(x1 - x0, y1 - y0) * 0.18))
    im.paste(crop.filter(ImageFilter.GaussianBlur(r)), (x0, y0))
    return 1


def blur_photo(src, dst, boxes):
    im = Image.open(src).convert('RGB')
    k = im.width / CAM_W
    n = 0
    for cls, x, y, w, h in boxes:
        x, y, w, h = x * k, y * k, w * k, h * k
        if cls in PEOPLE:
            pad = 0.12 * w
            n += blur_region(im, x - pad, y - pad, x + w + pad, y + h + pad)
        elif w >= PLATE_MIN_W * im.width:
            # the plate band: the lower middle of the vehicle, front or back
            n += blur_region(im, x + 0.18 * w, y + 0.5 * h, x + 0.82 * w, y + 0.92 * h)
    im.save(dst, quality=86, optimize=True)
    return n


def main(paths):
    for p in paths:
        ride = json.load(open(p))
        base = os.path.dirname(p)
        times = {e['id']: e['t'] for e in ride['events']}
        media = ride.get('media') or {}
        jobs = [(s['src'], times.get(s['id'])) for s in media.get('stills', [])]
        thumbs = media.get('thumbs', [])
        dur = ride.get('durationS') or 0
        # a thumbnail stands for its share of the ride, as stillFor() picks it
        jobs += [(src, (i + 0.5) / len(thumbs) * dur) for i, src in enumerate(thumbs)] if dur else []
        done = blurred = 0
        for src, t in jobs:
            if t is None:
                continue
            f = os.path.join(base, src.lstrip('/').split('/', 1)[1]) if src.startswith('/rides/') else os.path.join(base, src)
            if not os.path.exists(f):
                continue
            blurred += blur_photo(f, f[: -len('.jpg')] + '.blur.jpg', boxes_at(ride, t))
            done += 1
        print(f'{p}: {done} photos, {blurred} faces and plates blurred')


if __name__ == '__main__':
    main(sys.argv[1:])
