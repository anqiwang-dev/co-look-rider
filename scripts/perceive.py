#!/usr/bin/env python3
"""offline perception pass over a ride's video: yolo11 + bytetrack on the
mac's gpu, the street ontology only, persistent track ids. writes
tracks.json into the ride folder; the importer embeds it into the ride.

usage: .venv-perception/bin/python scripts/perceive.py <ride-folder> [--model yolo11m.pt]

coordinates are DISPLAY-frame pixels (1520x2028 portrait for the sideways
mount) so the app draws them without transforms. this is the teacher model:
its output also doubles as auto-labels for fine-tuning the on-chip student.
"""
import argparse
import json
import os
import sys

import cv2

STREET = {0: 'person', 1: 'bicycle', 2: 'car', 3: 'motorcycle', 5: 'bus',
          7: 'truck', 9: 'traffic light', 11: 'stop sign', 16: 'dog'}
DISPLAY_W = 1520  # the app's display frame width; boxes are scaled to it
STRIDE = 2
IMGSZ = 960
CONF = 0.35


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('folder')
    ap.add_argument('--model', default='yolo11m.pt')
    args = ap.parse_args()
    video = os.path.join(args.folder, 'video.mp4')
    if not os.path.exists(video):
        sys.exit(f'no video.mp4 in {args.folder} (pull + mux first)')

    cap = cv2.VideoCapture(video)
    fps = cap.get(cv2.CAP_PROP_FPS) or 25.0
    vw = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    n_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    cap.release()
    scale = DISPLAY_W / vw if vw else 1.0

    from ultralytics import YOLO
    model = YOLO(args.model)
    tracks = {}
    results = model.track(source=video, stream=True, persist=True,
                          tracker='bytetrack.yaml', classes=list(STREET),
                          imgsz=IMGSZ, conf=CONF, vid_stride=STRIDE,
                          device='mps', verbose=False)
    done = 0
    for i, r in enumerate(results):
        t = round(i * STRIDE / fps, 2)
        b = r.boxes
        if b is None or b.id is None:
            continue
        for tid, cls, conf, xyxy in zip(b.id.int().tolist(), b.cls.int().tolist(),
                                        b.conf.tolist(), b.xyxy.tolist()):
            x1, y1, x2, y2 = (v * scale for v in xyxy)
            tr = tracks.setdefault(tid, {'id': tid, 'cls': STREET[cls], 'boxes': []})
            tr['boxes'].append([t, round(x1), round(y1), round(x2 - x1), round(y2 - y1), round(conf, 2)])
        done = i
        if i % 500 == 0:
            print(f'  frame {i * STRIDE}/{n_frames}', flush=True)

    # drop one-frame flickers: a real street object persists
    kept = [tr for tr in tracks.values() if len(tr['boxes']) >= 3]
    out = {'model': os.path.basename(args.model), 'space': 'display',
           'stride': STRIDE, 'fps': fps, 'conf': CONF,
           'tracks': sorted(kept, key=lambda tr: tr['boxes'][0][0])}
    dst = os.path.join(args.folder, 'tracks.json')
    with open(dst, 'w') as f:
        json.dump(out, f)
    n_boxes = sum(len(tr['boxes']) for tr in kept)
    print(f'wrote {dst}: {len(kept)} tracks, {n_boxes} boxes '
          f'({len(tracks) - len(kept)} flickers dropped) over {done * STRIDE} frames')


if __name__ == '__main__':
    main()
