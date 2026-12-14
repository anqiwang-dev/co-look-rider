#!/usr/bin/env python3
"""3d validation workbench: replay a raw ride folder in rerun.

extrudes the 2d lidar scans into a world-frame point cloud using gps
position + gps course for pose (stage 2 of the validation ladder), with
per-ray deskewing (stage 4 toggle). the imu is plotted as diagnostics only
until its mount frame is calibrated; it does not drive the pose yet.

usage:
  .venv-rerun/bin/python scripts/rerun_ride.py rides-raw/<ride-folder>
      [--out <file.rrd>]      default: <ride-folder>/ride.rrd
      [--no-deskew]           place all rays of a scan at the scan timestamp
      [--smooth N]            boxcar window over gps fixes, default 3, 0=off
      [--fov L:R]             keep bearings L..R deg from forward, default
                              -55:70 (measured clean wedge; legs, mount and
                              rider contaminate everything outside it).
                              use -180:180 for the full circle
      [--min-mm 300]          drop returns closer than this (mount self-hits)
      [--sensor-height 1.0]   scan plane height above ground, metres
      [--video-fps 2]         camera frames logged per second, 0=skip video
      [--video-width 480]     camera frame width after downscale
      [--max-t S]             only process the first S seconds
      [--style classic|demo]  demo: nuscenes-style presentation build (dark
                              views, turbo range colours, ego-tracking main
                              view) written to ride-demo.rrd
      [--nudge E:N]           shift the ride in metres onto the gis layers
      [--city DIR]            cambridge geojson dir (defaults to colook-city
                              raw data), '' to skip the context layers

open the result with the rerun app: open -a Rerun <file.rrd>

frames: world is enu (x east, y north, z up), origin at the first gps fix.
bike is x forward, y left, z up, origin at the lidar. lidar angles are
degrees clockwise from bike-forward (matches parseRide.ts bearings).
"""
import argparse
import json
import os
import sys

import numpy as np
import rerun as rr
import rerun.blueprint as rrb

M_PER_LAT = 110540.0  # same constants as parseRide.ts projectToPlate

# ride palette, darkest to lightest: cloud points fade along the ride
RAMP = np.array([[29, 29, 68], [89, 122, 193], [139, 203, 246]], dtype=float)


def load_jsonl(path):
    with open(path) as f:
        return [json.loads(line) for line in f if line.strip()]


# coarse turbo colormap for the demo style (nuscenes-like range colouring)
TURBO = np.array([[48, 18, 59], [70, 107, 227], [38, 170, 225],
                  [31, 212, 146], [146, 232, 57], [224, 181, 46],
                  [249, 97, 21], [122, 4, 3]], dtype=float)


def _lerp_stops(stops, f):
    f = np.clip(f, 0.0, 1.0) * (len(stops) - 1)
    i = np.minimum(f.astype(int), len(stops) - 2)
    w = (f - i)[:, None]
    return (stops[i] * (1 - w) + stops[i + 1] * w).astype(np.uint8)


def ramp_color(f):
    """0..1 -> colour along the three-stop ramp"""
    return _lerp_stops(RAMP, f)


def turbo_color(f):
    """0..1 -> colour along the turbo colormap"""
    return _lerp_stops(TURBO, f)


def yaw_quat(psi):
    """quaternion xyzw for a rotation of psi radians about +z"""
    return [0.0, 0.0, float(np.sin(psi / 2)), float(np.cos(psi / 2))]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('folder')
    ap.add_argument('--out', default=None)
    ap.add_argument('--no-deskew', action='store_true')
    ap.add_argument('--style', choices=['classic', 'demo'], default='classic')
    ap.add_argument('--smooth', type=int, default=3)
    ap.add_argument('--fov', default='-55:70')
    ap.add_argument('--min-mm', type=float, default=300)
    ap.add_argument('--sensor-height', type=float, default=1.0)
    ap.add_argument('--video-fps', type=float, default=2)
    ap.add_argument('--video-width', type=int, default=480)
    ap.add_argument('--max-t', type=float, default=None)
    ap.add_argument('--nudge', default='0:0',
                    help='shift the ride E:N metres to sit on the gis layers')
    ap.add_argument('--city', default=os.path.normpath(os.path.join(
        os.path.dirname(os.path.abspath(__file__)), '..', '..',
        'colook-city', 'data', 'raw', 'cambridge_2d')),
        help='cambridge gis geojson dir; pass an empty string to skip')
    args = ap.parse_args()

    folder = args.folder.rstrip('/')
    manifest = json.load(open(os.path.join(folder, 'ride.json')))
    gps = load_jsonl(os.path.join(folder, 'gps.jsonl'))
    imu = load_jsonl(os.path.join(folder, 'imu.jsonl'))
    scans = load_jsonl(os.path.join(folder, 'scans.jsonl'))
    cal = manifest.get('calibration') or {}
    mount_yaw = float(cal.get('lidar_yaw_deg') or 0.0)
    cam_rot = int(cal.get('camera_rotation_deg') or 0)
    fov_l, fov_r = (float(v) for v in args.fov.split(':'))

    if args.max_t:
        gps = [g for g in gps if g['t'] <= args.max_t]
        imu = [s for s in imu if s['t'] <= args.max_t]
        scans = [s for s in scans if s['t'] <= args.max_t]
    dur = scans[-1]['t'] if scans else 0.0
    print(f'{manifest.get("id")}: {dur:.0f}s, {len(scans)} scans, '
          f'{len(gps)} gps, {len(imu)} imu')

    # ---- gps -> enu metres, origin at first fix --------------------------
    fixes = [g for g in gps if (g.get('quality') or 0) > 0]
    if len(fixes) < 2:
        sys.exit('fewer than two valid gps fixes')
    lat0, lon0 = fixes[0]['lat'], fixes[0]['lon']
    m_per_lon = 111320.0 * np.cos(np.deg2rad(lat0))
    gt = np.array([g['t'] for g in fixes])
    ge = np.array([(g['lon'] - lon0) * m_per_lon for g in fixes])
    gn = np.array([(g['lat'] - lat0) * M_PER_LAT for g in fixes])
    gspeed = np.array([g.get('speed') or 0.0 for g in fixes])

    if args.smooth > 1:
        k = np.ones(args.smooth) / args.smooth
        pad = args.smooth // 2
        ge = np.convolve(np.pad(ge, pad, mode='edge'), k, mode='valid')[:len(gt)]
        gn = np.convolve(np.pad(gn, pad, mode='edge'), k, mode='valid')[:len(gt)]

    # manual shift onto the surveyed layers; the offset you end up needing
    # is the ride's absolute gps error
    nudge_e, nudge_n = (float(v) for v in args.nudge.split(':'))
    ge = ge + nudge_e
    gn = gn + nudge_n

    # course over ground: freeze below walking pace, where nmea heading is noise
    gh = []
    last = fixes[0].get('heading') or 0.0
    for g in fixes:
        if (g.get('speed') or 0.0) >= 0.8 and g.get('heading') is not None:
            last = g['heading']
        gh.append(last)
    gh = np.unwrap(np.deg2rad(np.array(gh)))

    def pose(t):
        """t (scalar or array) -> east, north, heading_rad"""
        e = np.interp(t, gt, ge)
        n = np.interp(t, gt, gn)
        h = np.interp(t, gt, gh)
        return e, n, h

    # ---- rerun setup ----------------------------------------------------
    demo = args.style == 'demo'
    out = args.out or os.path.join(
        folder, 'ride-demo.rrd' if demo else 'ride.rrd')
    rr.init(f'colook-{manifest.get("id", "ride")}')
    rr.save(out)

    accumulate = [rrb.VisibleTimeRange(
        'ride',
        start=rrb.TimeRangeBoundary.infinite(),
        end=rrb.TimeRangeBoundary.cursor_relative())]
    # plan view: eye parked straight above the route centre, north up
    ce, cn = float(ge.mean()), float(gn.mean())
    span = float(max(ge.max() - ge.min(), gn.max() - gn.min(), 60.0))
    plan_eye = rrb.EyeControls3D(position=[ce, cn, span * 1.4],
                                 look_target=[ce, cn, 0.0],
                                 eye_up=[0.0, 1.0, 0.0])
    if demo:
        NIGHT = [13, 16, 28]
        blueprint = rrb.Blueprint(
            rrb.Horizontal(
                rrb.Spatial3DView(
                    name='ride', origin='/world',
                    contents=['+ $origin/**', '- /world/bike/slice',
                              '- /world/cloud_rejected',
                              '- /world/bike/camera/image'],
                    background=NIGHT,
                    time_ranges=accumulate,
                    # follow the bike like the nuscenes ego vehicle
                    eye_controls=rrb.EyeControls3D(
                        tracking_entity='/world/bike')),
                rrb.Vertical(
                    rrb.Spatial2DView(
                        name='camera', origin='/world/bike/camera',
                        contents=['+ $origin/**', '+ /world/bike/slice'],
                        background=NIGHT),
                    rrb.Spatial3DView(
                        name='map', origin='/world',
                        contents=['+ $origin/**', '- /world/bike/slice',
                                  '- /world/cloud_rejected',
                                  '- /world/bike/camera/image'],
                        background=NIGHT,
                        time_ranges=accumulate,
                        eye_controls=plan_eye),
                    row_shares=[3, 2]),
                column_shares=[7, 3]),
            collapse_panels=True)
        rr.send_blueprint(blueprint)
        rr.log('/world', rr.ViewCoordinates.RIGHT_HAND_Z_UP, static=True)
    else:
        blueprint = rrb.Blueprint(
        rrb.Horizontal(
            rrb.Vertical(
                rrb.Spatial3DView(
                    name='world cloud', origin='/world',
                    contents=['+ $origin/**', '- /world/bike/slice'],
                    time_ranges=accumulate),
                rrb.Horizontal(
                    rrb.TimeSeriesView(name='speed km/h',
                                       origin='/plots/speed'),
                    rrb.TimeSeriesView(name='tilt deg', origin='/plots/tilt'),
                    rrb.Spatial2DView(name='compass', origin='/compass')),
                row_shares=[4, 1]),
            rrb.Vertical(
                rrb.Spatial2DView(
                    name='camera + lidar overlay',
                    origin='/world/bike/camera',
                    contents=['+ $origin/**', '+ /world/bike/slice']),
                rrb.Spatial3DView(
                    name='fpv ride', origin='/world',
                    # the slice is logged in the bike frame: in an
                    # accumulating view every past scan would re-render on
                    # the current pose as a fan, so leave it out here
                    contents=['+ $origin/**', '- /world/bike/camera/image',
                              '- /world/bike/slice'],
                    time_ranges=accumulate,
                    eye_controls=rrb.EyeControls3D(
                        tracking_entity='/world/bike/camera')),
                rrb.Spatial3DView(
                    name='map', origin='/world',
                    contents=['+ $origin/**', '- /world/bike/slice',
                              '- /world/bike/camera/image'],
                    time_ranges=accumulate,
                    eye_controls=plan_eye),
                row_shares=[3, 3, 3]),
            column_shares=[3, 2]),
        # keep the blueprint panel open: every entity (city layers, clouds)
        # has an eye icon there to toggle it per session
        collapse_panels=False)
    rr.send_blueprint(blueprint)

    rr.log('/world', rr.ViewCoordinates.RIGHT_HAND_Z_UP, static=True)

    # full route + raw fixes for context
    route = np.column_stack([ge, gn, np.zeros_like(ge)])
    rr.log('/world/track', rr.LineStrips3D([route], colors=[[76, 90, 162]],
                                           radii=0.08), static=True)
    rr.log('/world/gps_fixes', rr.Points3D(route, colors=[[139, 203, 246]],
                                           radii=0.15), static=True)
    rr.log('/world/bike', rr.TransformAxes3D(axis_length=1.5), static=True)

    # fov wedge: two 12 m edge rays + arc, drawn in the bike frame
    arc = np.deg2rad(np.linspace(fov_l, fov_r, 32))
    edge = np.column_stack([12 * np.cos(arc), -12 * np.sin(arc), np.zeros_like(arc)])
    wedge = np.vstack([[[0, 0, 0]], edge, [[0, 0, 0]]])
    rr.log('/world/bike/fov', rr.LineStrips3D([wedge], colors=[[55, 51, 119]],
                                              radii=0.03), static=True)

    # ---- cambridge gis layers: surveyed ground truth under the cloud -----
    if args.city and os.path.isdir(args.city):
        pad = 150.0
        lo_e, hi_e = ge.min() - pad, ge.max() + pad
        lo_n, hi_n = gn.min() - pad, gn.max() + pad

        def proj_ll(c):
            return (c[0] - lon0) * m_per_lon, (c[1] - lat0) * M_PER_LAT

        def crop_lines(name):
            path = os.path.join(args.city, name)
            if not os.path.exists(path):
                return []
            strips = []
            for ft in json.load(open(path))['features']:
                g = ft.get('geometry') or {}
                if g['type'] in ('LineString',):
                    rings = [g['coordinates']]
                elif g['type'] in ('MultiLineString', 'Polygon'):
                    rings = g['coordinates']
                elif g['type'] == 'MultiPolygon':
                    rings = [rg for poly in g['coordinates'] for rg in poly]
                else:
                    continue
                for coords in rings:
                    en = [proj_ll(c) for c in coords]
                    if any(lo_e <= e <= hi_e and lo_n <= n <= hi_n
                           for e, n in en):
                        strips.append([[e, n, 0.0] for e, n in en])
            return strips

        def crop_points(name):
            path = os.path.join(args.city, name)
            if not os.path.exists(path):
                return []
            pts = []
            for ft in json.load(open(path))['features']:
                g = ft.get('geometry') or {}
                if g.get('type') != 'Point':
                    continue
                e, n = proj_ll(g['coordinates'])
                if lo_e <= e <= hi_e and lo_n <= n <= hi_n:
                    pts.append([e, n, 0.0])
            return pts

        # translucent so the survey reads as context under the cloud, not
        # as data; gps error can put the ride on top of these
        city_layers = [
            ('BASEMAP_Buildings.geojson', 'buildings', crop_lines,
             rr.LineStrips3D, [55, 51, 119, 70], 0.06),
            ('BASEMAP_Curbs.geojson', 'curbs', crop_lines,
             rr.LineStrips3D, [76, 90, 162, 80], 0.05),
            ('TRANS_Centerlines.geojson', 'centerlines', crop_lines,
             rr.LineStrips3D, [139, 203, 246, 110], 0.04),
            ('INFRA_StreetLights.geojson', 'streetlights', crop_points,
             rr.Points3D, [200, 180, 90, 140], 0.25),
        ]
        if demo:  # lighter linework for the dark presentation build
            demo_city = {'buildings': [139, 203, 246, 60],
                         'curbs': [139, 203, 246, 95],
                         'centerlines': [246, 252, 254, 90],
                         'streetlights': [255, 214, 120, 180]}
            city_layers = [(f, e, c, a, demo_city.get(e, col), s)
                           for f, e, c, a, col, s in city_layers]
        counts = []
        for fname, ent, crop, arch, color, size in city_layers:
            geom = crop(fname)
            if geom:
                rr.log(f'/world/city/{ent}',
                       arch(geom, colors=[color], radii=size), static=True)
            counts.append(f'{ent} {len(geom)}')
        print('city layers:', ', '.join(counts))

    # ---- compass: cardinal ring, needle follows gps heading --------------
    ring = np.deg2rad(np.arange(0, 360, 10))
    rr.log('/compass/ring', rr.Points2D(
        np.column_stack([np.sin(ring), -np.cos(ring)]),
        colors=[[139, 203, 246]], radii=0.012), static=True)
    rr.log('/compass/cardinals', rr.Points2D(
        [[0, -1.15], [1.15, 0], [0, 1.15], [-1.15, 0]],
        labels=['n', 'e', 's', 'w'], colors=[[76, 90, 162]], radii=0.02),
        static=True)

    # ---- rider events as jump-to anchors on the track --------------------
    events = manifest.get('events') or []
    if events:
        pts, labels = [], []
        for ev in events:
            te = float(ev.get('t') or 0.0)
            ee, en_, _ = pose(te)
            pts.append([float(ee), float(en_), 2.2])
            labels.append(f"{ev.get('kind', 'event')} {te:.0f}s")
        rr.log('/world/events', rr.Points3D(pts, colors=[[246, 252, 254]],
                                            radii=0.3, labels=labels),
               static=True)
        print(f'{len(events)} ride events marked')

    # ---- diagnostics plots ----------------------------------------------
    def send_scalars(path, ts, vals):
        rr.send_columns(path, indexes=[rr.TimeColumn('ride', duration=ts)],
                        columns=rr.Scalars.columns(scalars=vals))

    send_scalars('/plots/speed/kmh', gt, gspeed * 3.6)
    send_scalars('/plots/heading/gps_deg', gt, np.rad2deg(gh) % 360)

    # imu: tilt of the sensor relative to its ride-average gravity, plus the
    # raw euler yaw. diagnostics only; the mount frame (imu_ref) is uncalibrated.
    from scipy.spatial.transform import Rotation as R
    it = np.array([s['t'] for s in imu])
    quats = np.array([[s['qx'], s['qy'], s['qz'], s['qw']] for s in imu])
    acc = np.array([[s['ax'], s['ay'], s['az']] for s in imu])
    rot = R.from_quat(quats)
    u_s = acc.mean(axis=0)
    u_s /= np.linalg.norm(u_s)  # bike-up as seen by the sensor
    g_s = rot.inv().apply([0, 0, 1.0])
    tilt = np.rad2deg(np.arccos(np.clip(g_s @ u_s, -1, 1)))
    yaw_imu = rot.as_euler('zyx', degrees=True)[:, 0] % 360
    send_scalars('/plots/tilt/deg', it, tilt)
    send_scalars('/plots/heading/imu_raw_deg', it, yaw_imu)
    print(f'imu tilt vs ride-average up: median {np.median(tilt):.1f} deg, '
          f'p95 {np.percentile(tilt, 95):.1f} deg')

    # ---- scans -> bike slice + world cloud ------------------------------
    st = np.array([s['t'] for s in scans])
    period = float(np.median(np.diff(st))) if len(st) > 1 else 0.1
    z = args.sensor_height
    n_near = 0
    prepared = []  # (t_scan, slice_pts, slice_rng, kept_world, rej_world)

    def project(pp, tp):
        """polar rows + per-ray times -> world enu points"""
        a = np.deg2rad(pp[:, 0] + mount_yaw)
        r = pp[:, 1] / 1000.0
        e, n, h = pose(tp)
        bearing = h + a  # cw from north
        return np.column_stack([e + r * np.sin(bearing),
                                n + r * np.cos(bearing),
                                np.full(len(pp), z)])

    for s in scans:
        p = np.array(s['p'], dtype=float)
        if p.size == 0:
            continue
        ok = (p[:, 1] >= args.min_mm) & (p[:, 1] <= 12000) & (p[:, 2] > 0)
        n_near += int((~ok).sum())
        p = p[ok]
        if p.size == 0:
            continue
        # signed bearing from bike-forward, -180..180, cw positive
        brg = (p[:, 0] + mount_yaw + 180.0) % 360.0 - 180.0
        in_fov = (brg >= fov_l) & (brg <= fov_r)
        t_scan = s['t']
        kept, rej = p[in_fov], p[~in_fov]

        def ray_times(pp):
            if args.no_deskew:
                return np.full(len(pp), t_scan)
            return t_scan + (pp[:, 0] % 360) / 360.0 * period

        a = np.deg2rad(kept[:, 0] + mount_yaw)
        r = kept[:, 1] / 1000.0
        slice_pts = np.column_stack([r * np.cos(a), -r * np.sin(a),
                                     np.zeros_like(r)])
        kw = project(kept, ray_times(kept)) if len(kept) else np.zeros((0, 3))
        rw = project(rej, ray_times(rej)) if len(rej) else np.zeros((0, 3))
        prepared.append((t_scan, slice_pts, r, kw, rw))

    n_kept = n_sector = 0
    for t_scan, slice_pts, r, kw, rw in prepared:
        rr.set_time('ride', duration=t_scan)

        # live slice in the bike frame (x forward, y left), kept wedge only,
        # coloured by range: close returns light, far returns dark
        slice_colors = (turbo_color(1.0 - r / 12.0) if demo
                        else ramp_color(1.0 - r / 12.0))
        rr.log('/world/bike/slice',
               rr.Points3D(slice_pts, colors=slice_colors, radii=0.06))

        # bike pose at the scan timestamp
        e0, n0, h0 = pose(t_scan)
        psi = np.pi / 2 - h0  # enu angle of bike-forward
        rr.log('/world/bike', rr.Transform3D(
            translation=[float(e0), float(n0), z],
            quaternion=yaw_quat(psi)))
        rr.log('/compass/needle', rr.Arrows2D(
            vectors=[[float(np.sin(h0)), float(-np.cos(h0))]],
            colors=[[29, 29, 68]]))

        if len(kw):
            n_kept += len(kw)
            cloud_colors = (turbo_color(1.0 - r / 12.0) if demo
                            else [[29, 29, 68]])
            rr.log('/world/cloud',
                   rr.Points3D(kw, colors=cloud_colors,
                               radii=0.045 if demo else 0.035))
        if len(rw):
            n_sector += len(rw)
            rr.log('/world/cloud_rejected',
                   rr.Points3D(rw, colors=[[90, 90, 100]], radii=0.025))

    print(f'cloud: {n_kept} points in the {fov_l:.0f}..{fov_r:.0f} deg '
          f'wedge, {n_sector} outside it (dim), {n_near} self/range-'
          f'filtered, scan period {period * 1000:.0f} ms')

    # ---- camera frames ---------------------------------------------------
    video = os.path.join(folder, 'video.mp4')
    if args.video_fps > 0 and os.path.exists(video):
        import cv2
        cap = cv2.VideoCapture(video)
        cap.set(cv2.CAP_PROP_ORIENTATION_AUTO, 1)
        fps = cap.get(cv2.CAP_PROP_FPS) or 25.0
        offset = float((manifest.get('video') or {}).get('offset') or 0.0)
        step = max(1, round(fps / args.video_fps))
        # mp4s muxed with a rotation flag are auto-rotated by opencv; only
        # rotate manually when the container carries no orientation metadata
        meta_rot = int(cap.get(cv2.CAP_PROP_ORIENTATION_META) or 0)
        rot = None if meta_rot else {
            90: cv2.ROTATE_90_CLOCKWISE, 180: cv2.ROTATE_180,
            270: cv2.ROTATE_90_COUNTERCLOCKWISE}.get(cam_rot % 360)
        i = n = 0
        while cap.grab():
            if i % step == 0:
                t = i / fps + offset
                if args.max_t and t > args.max_t:
                    break
                ok, frame = cap.retrieve()
                if ok:
                    if rot is not None:
                        frame = cv2.rotate(frame, rot)
                    sc = args.video_width / frame.shape[1]
                    frame = cv2.resize(frame, None, fx=sc, fy=sc,
                                       interpolation=cv2.INTER_AREA)
                    if n == 0:
                        # pinhole riding on the bike. rough intrinsics
                        # (~66 deg hfov landscape sensor) until calibrated;
                        # mat3x3 maps camera rdf -> bike flu (x fwd, y left)
                        fh, fw = frame.shape[:2]
                        raw_w = 1520.0 if fh > fw else 2028.0
                        focal = 1561.0 * fw / raw_w
                        rr.log('/world/bike/camera', rr.Transform3D(
                            mat3x3=[[0, 0, 1], [-1, 0, 0], [0, -1, 0]]),
                            static=True)
                        rr.log('/world/bike/camera', rr.Pinhole(
                            resolution=[fw, fh], focal_length=focal,
                            image_plane_distance=2.0), static=True)
                    ok2, jpg = cv2.imencode('.jpg', frame,
                                            [cv2.IMWRITE_JPEG_QUALITY, 70])
                    if ok2:
                        rr.set_time('ride', duration=t)
                        rr.log('/world/bike/camera/image', rr.EncodedImage(
                            contents=jpg.tobytes(), media_type='image/jpeg'))
                        n += 1
            i += 1
        cap.release()
        print(f'logged {n} camera frames at ~{args.video_fps}/s')

    # ---- offline perception tracks as labelled boxes on the camera -------
    tracks_path = os.path.join(folder, 'tracks.json')
    if args.video_fps > 0 and os.path.exists(tracks_path):
        tj = json.load(open(tracks_path))
        sc = args.video_width / 1520.0  # boxes live in the 1520-wide frame
        cls_colors = {
            'person': [233, 110, 80], 'bicycle': [89, 122, 193],
            'car': [55, 51, 119], 'motorcycle': [55, 51, 119],
            'bus': [29, 29, 68], 'truck': [29, 29, 68],
            'traffic light': [200, 180, 90], 'stop sign': [200, 100, 90],
            'dog': [110, 160, 110]}
        frames = {}
        for tr in tj.get('tracks', []):
            for bt, x, y, w, h, conf in tr['boxes']:
                frames.setdefault(bt, []).append(
                    ([x * sc, y * sc, w * sc, h * sc], tr['cls'], tr['id']))
        stride = tj.get('stride') or 2
        fps_t = tj.get('fps') or 25.0
        n_box = 0
        i = 0
        while True:
            bt = round(i * stride / fps_t, 2)  # same stamp as perceive.py
            if bt > dur or (args.max_t and bt > args.max_t):
                break
            boxes = frames.get(bt, [])
            rr.set_time('ride', duration=bt)
            if boxes:
                rr.log('/world/bike/camera/tracks', rr.Boxes2D(
                    array=[b[0] for b in boxes],
                    array_format=rr.Box2DFormat.XYWH,
                    labels=[f'{b[1]} {b[2]}' for b in boxes],
                    colors=[cls_colors.get(b[1], [90, 90, 100])
                            for b in boxes]))
                n_box += len(boxes)
            else:
                rr.log('/world/bike/camera/tracks', rr.Clear(recursive=False))
            i += 1
        print(f'{n_box} boxes from {len(tj.get("tracks", []))} offline tracks')

    print(f'wrote {out}')
    print(f'open with: open -a Rerun {out}')


if __name__ == '__main__':
    main()
