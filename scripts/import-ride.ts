/* imports a recorded ride folder into the app.
   usage: npm run import:ride -- <ride-folder> [--plate <name>] [--fetch]
   reads <folder>/ride.json and <folder>/scans.jsonl, finds (or with --fetch builds) a plate that
   contains the ride, parses to the app's Ride shape, extracts video stills when ffmpeg and
   video.mp4 exist, and writes public/rides/<id>.json plus the rides index. */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { City, RideFile } from '../src/data/types';
import { parseRide, rideFitsPlate, type RecordedScan } from '../src/data/parseRide';
import { gpxToTrack, mergeTracks, parseGpx } from '../src/data/parseGpx';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const folder = args.find((a) => !a.startsWith('--'));
const plateArg = args.includes('--plate') ? args[args.indexOf('--plate') + 1] : null;
const gpxArg = args.includes('--gpx') ? args[args.indexOf('--gpx') + 1] : null;
const doFetch = args.includes('--fetch');
if (!folder) {
  console.log('usage: npm run import:ride -- <ride-folder> [--plate <name>] [--gpx <file>] [--fetch]');
  process.exit(1);
}

const rideFile: RideFile = JSON.parse(fs.readFileSync(path.join(folder, 'ride.json'), 'utf8'));

// the phone's redundant gps track, merged before anything else: the unit's fixes win,
// the phone fills gaps and whatever the unit missed entirely
if (gpxArg) {
  const phone = gpxToTrack(parseGpx(fs.readFileSync(gpxArg, 'utf8')), rideFile.startedAt);
  const before = rideFile.track.length;
  rideFile.track = mergeTracks(rideFile.track, phone);
  console.log(`gpx: ${phone.length} phone fixes, unit had ${before}, merged track has ${rideFile.track.length}`);
}
const scansPath = path.join(folder, 'scans.jsonl');
const scans: RecordedScan[] = fs.existsSync(scansPath)
  ? fs
      .readFileSync(scansPath, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l))
  : [];
console.log(`${rideFile.id}: ${rideFile.track.length} fixes, ${scans.length} scans, ${(rideFile.events || []).length} recorded events`);

// find a plate that contains the ride
const platesDir = path.join(root, 'public', 'plates');
const plates = fs.existsSync(platesDir) ? fs.readdirSync(platesDir).filter((f) => f.endsWith('.json')) : [];
let city: City | null = null;
let plateName = '';
const candidates = plateArg ? [`${plateArg}.json`] : plates;
for (const f of candidates) {
  const c: City = JSON.parse(fs.readFileSync(path.join(platesDir, f), 'utf8'));
  if (rideFitsPlate(rideFile, c)) {
    city = c;
    plateName = f.replace(/\.json$/, '');
    break;
  }
}
if (!city) {
  // the ride's extent plus about 400 m of margin
  const lats = rideFile.track.map((f) => f.lat);
  const lons = rideFile.track.map((f) => f.lon);
  const mLat = 0.0036;
  const mLon = 0.005;
  const S = (Math.min(...lats) - mLat).toFixed(4);
  const W = (Math.min(...lons) - mLon).toFixed(4);
  const N = (Math.max(...lats) + mLat).toFixed(4);
  const E = (Math.max(...lons) + mLon).toFixed(4);
  plateName = plateArg || 'ride-' + rideFile.id.replace(/[^a-z0-9-]/gi, '').toLowerCase();
  const cmd = ['scripts/build-plate.mjs', plateName, S, W, N, E];
  if (!doFetch) {
    console.log('no cached plate contains this ride. build one with:');
    console.log(`  node ${cmd.join(' ')}`);
    console.log('or rerun the import with --fetch to do it now.');
    process.exit(1);
  }
  console.log(`fetching a plate for the ride area (${S},${W}) to (${N},${E}) ...`);
  const res = spawnSync('node', cmd, { cwd: root, stdio: 'inherit' });
  if (res.status !== 0) process.exit(res.status || 1);
  city = JSON.parse(fs.readFileSync(path.join(platesDir, `${plateName}.json`), 'utf8'));
}

const ride = parseRide(rideFile, scans, city!);
console.log(`parsed on plate "${plateName}": ${ride.distanceKm} km, ${ride.events.length} events (${ride.events.filter((e) => e.kind === 'alert').length} alerts)`);

// video stills, when footage and ffmpeg exist
const outDir = path.join(root, 'public', 'rides');
fs.mkdirSync(outDir, { recursive: true });
const videoPath = path.join(folder, 'video.mp4');
if (fs.existsSync(videoPath)) {
  const hasFfmpeg = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status === 0;
  if (hasFfmpeg) {
    const frameDir = path.join(outDir, ride.id);
    fs.mkdirSync(frameDir, { recursive: true });
    const offset = rideFile.video?.offset || 0;
    const stills: { id: string; src: string }[] = [];
    for (const ev of ride.events) {
      const out = path.join(frameDir, `${ev.id}.jpg`);
      execFileSync('ffmpeg', ['-y', '-ss', String(Math.max(0, ev.t - offset)), '-i', videoPath, '-frames:v', '1', '-q:v', '4', out], { stdio: 'ignore' });
      stills.push({ id: ev.id, src: `/rides/${ride.id}/${ev.id}.jpg` });
    }
    const thumbs: string[] = [];
    const nThumbs = 12;
    for (let i = 0; i < nThumbs; i++) {
      const tt = ((i + 0.5) / nThumbs) * ride.durationS;
      const out = path.join(frameDir, `t${i}.jpg`);
      execFileSync('ffmpeg', ['-y', '-ss', String(Math.max(0, tt - offset)), '-i', videoPath, '-frames:v', '1', '-vf', 'scale=320:-1', '-q:v', '5', out], { stdio: 'ignore' });
      thumbs.push(`/rides/${ride.id}/t${i}.jpg`);
    }
    (ride as unknown as Record<string, unknown>).media = { stills, thumbs };
    console.log(`extracted ${stills.length} event stills and ${thumbs.length} thumbnails`);
  } else {
    console.log('video.mp4 found but ffmpeg is not installed; skipping stills');
  }
}

// imu trace, when the unit logged one: 2 hz peak linear-accel magnitude in g,
// plus roll and pitch degrees from the rotation vector (tilt in the inspector)
const imuPath = path.join(folder, 'imu.jsonl');
if (fs.existsSync(imuPath)) {
  const t: number[] = [];
  const g: number[] = [];
  const roll: number[] = [];
  const pitch: number[] = [];
  let bucket = -1;
  let peak = 0;
  let q: [number, number, number, number] | null = null;
  const flush = () => {
    if (bucket < 0) return;
    t.push(bucket / 2);
    g.push(Math.round(peak * 100) / 100);
    if (q) {
      const [qw, qx, qy, qz] = q;
      roll.push(Math.round((Math.atan2(2 * (qw * qx + qy * qz), 1 - 2 * (qx * qx + qy * qy)) * 180) / Math.PI));
      pitch.push(Math.round((Math.asin(Math.max(-1, Math.min(1, 2 * (qw * qy - qz * qx)))) * 180) / Math.PI));
    } else {
      roll.push(0);
      pitch.push(0);
    }
  };
  for (const line of fs.readFileSync(imuPath, 'utf8').split('\n')) {
    if (!line) continue;
    const s = JSON.parse(line);
    if (s.lx == null) continue;
    const m = Math.sqrt(s.lx * s.lx + s.ly * s.ly + s.lz * s.lz) / 9.81;
    const b = Math.floor(s.t * 2);
    if (b !== bucket) {
      flush();
      bucket = b;
      peak = m;
    } else if (m > peak) peak = m;
    if (s.qw != null) q = [s.qw, s.qx, s.qy, s.qz];
  }
  flush();
  (ride as unknown as Record<string, unknown>).imuTrace = { t, g, roll, pitch };
  console.log(`imu trace: ${t.length} samples at 2 hz (with tilt)`);
}

// granular lidar waterfall from the raw scans (not the 101 map scans):
// 1 s columns x 3 degree rays, nearest return per cell in decimetres
if (scans.length) {
  const dt = 1;
  const rays = 120;
  const cols = Math.max(1, Math.ceil(ride.durationS / dt));
  const grid: number[][] = Array.from({ length: cols }, () => new Array(rays).fill(0));
  for (const sc of scans) {
    const c = Math.floor(sc.t / dt);
    if (c < 0 || c >= cols) continue;
    for (const [a, d] of sc.p) {
      if (!d) continue;
      const r = Math.floor(((((a as number) % 360) + 360) % 360) / 3) % rays;
      const dm = Math.min(120, Math.max(1, Math.round((d as number) / 100)));
      if (grid[c][r] === 0 || dm < grid[c][r]) grid[c][r] = dm;
    }
  }
  (ride as unknown as Record<string, unknown>).lidarGram = { dt, rays, grid };
  console.log(`lidargram: ${cols} columns x ${rays} rays from ${scans.length} raw scans`);
}

// on-chip detections, straight through (boxes are in sensor frame pixels)
const detPath = path.join(folder, 'detections.jsonl');
if (fs.existsSync(detPath)) {
  const dets = fs
    .readFileSync(detPath, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l));
  if (dets.length) {
    (ride as unknown as Record<string, unknown>).detections = dets;
    console.log(`detections: ${dets.length} frames with boxes`);
  }
}

// offline perception tracks (scripts/perceive.py), straight through
const tracksPath = path.join(folder, 'tracks.json');
if (fs.existsSync(tracksPath)) {
  const tr = JSON.parse(fs.readFileSync(tracksPath, 'utf8'));
  (ride as unknown as Record<string, unknown>).tracks = tr;
  console.log(`offline tracks: ${tr.tracks.length} (${tr.model})`);
}

// camera mounting rotation, so the app can display the footage upright
(ride as unknown as Record<string, unknown>).cameraRotationDeg = rideFile.calibration?.camera_rotation_deg ?? 0;

// scrub copy of the video next to the ride json (never committed; teammates
// rebuild it by importing). the unit's stream has sparse keyframes, which
// makes browser seeking land in multi-second steps — re-encode at half res
// with a keyframe every 12 frames so any moment is one decode away.
if (fs.existsSync(videoPath) && spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status === 0) {
  const out = path.join(outDir, ride.id, 'video.mp4');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const fresh = fs.existsSync(out) && !fs.lstatSync(out).isSymbolicLink() && fs.statSync(out).mtimeMs > fs.statSync(videoPath).mtimeMs;
  if (fresh) {
    console.log('scrub video up to date');
  } else {
    if (fs.existsSync(out)) fs.unlinkSync(out);
    console.log('encoding the scrub video (half res, dense keyframes) ...');
    execFileSync(
      'ffmpeg',
      ['-y', '-i', videoPath, '-vf', 'scale=1014:-2', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-g', '12', '-keyint_min', '12', '-sc_threshold', '0', '-movflags', '+faststart', '-an', out],
      { stdio: 'ignore' },
    );
    console.log(`scrub video: ${(fs.statSync(out).size / 1e6).toFixed(0)} mb`);
  }
}

fs.writeFileSync(path.join(outDir, `${ride.id}.json`), JSON.stringify(ride));

// the index the app reads
const indexPath = path.join(outDir, 'index.json');
const index: { id: string; date: string; label: string; distanceKm: number; alerts: number; confirms: number; plate: string }[] = fs.existsSync(indexPath)
  ? JSON.parse(fs.readFileSync(indexPath, 'utf8'))
  : [];
const entry = {
  id: ride.id,
  date: ride.date,
  label: ride.label,
  distanceKm: ride.distanceKm,
  alerts: ride.events.filter((e) => e.kind === 'alert').length,
  confirms: ride.events.filter((e) => e.kind === 'confirm').length,
  plate: plateName,
};
const i = index.findIndex((r) => r.id === ride.id);
if (i >= 0) index[i] = entry;
else index.unshift(entry);
fs.writeFileSync(indexPath, JSON.stringify(index, null, 1));
console.log(`wrote public/rides/${ride.id}.json and updated the index (${index.length} ride${index.length === 1 ? '' : 's'})`);
