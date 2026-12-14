import { useEffect, useRef, useState } from 'react';
import type { Ride, RideEvent } from '../data/types';
import { rideKit } from '../data/rideKit';
import { TAGS } from '../data/tags';
import { cx, clamp } from '../lib/util';
import { TextLink } from './TextLink';
import { TextInput } from './TextInput';
import { OptionList } from './OptionList';
import { SummaryList } from './SummaryList';
import { Filmstrip } from './Filmstrip';
import { SensorStrips } from './SensorStrips';
import { MiniRoute } from './MiniRoute';
import './MomentView.css';

export interface MomentViewProps {
  ride: Ride;
  /** the shared playhead; the view follows it */
  time: number;
  /** lets the expanded view scrub the shared playhead */
  onScrub?: (seconds: number) => void;
  /** event selection, so the expanded view works like the main screen */
  selectedId?: string | null;
  onSelectEvent?: (event: RideEvent) => void;
  onTagChange?: (tag: string, event: RideEvent) => void;
  className?: string;
}

/** boxes below this confidence are coco noise, not street objects */
const MIN_CONF = 0.6;
/** tracked boxes already survived a persistence filter; a person emerging
 * from occlusion scores low exactly when it matters most */
const TRACK_MIN_CONF = 0.4;
/* ground-plane projection of the sweep: camera horizontal fov and height */
const HFOV = 66;
const CAM_H = 1.0;

/* sensor frame: the imx500 main stream the unit records. the camera is
   mounted sideways; the stream carries a rotate-90 display matrix, so
   players show upright portrait (1520x2028) while detection boxes stay in
   the unrotated sensor frame. display(x,y) = (sensor_y, 2028 - sensor_x),
   derived from the stream's display matrix and verified against footage. */
const SW = 2028;
const SH = 1520;

/** one moment of the ride with every sensor on top of the footage: video
 * (when the full file is linked locally) or the nearest thumbnail, on-chip
 * detection boxes, the lidar sweep projected into the camera frame, and a
 * lean line from the imu. drawn in sensor space and rotated as mounted. */
export function MomentView({ ride, time, onScrub, selectedId, onSelectEvent, onTagChange, className }: MomentViewProps) {
  const kit = rideKit(ride);
  const [hasVideo, setHasVideo] = useState(false);
  const [metaReady, setMetaReady] = useState(false);
  const [portrait, setPortrait] = useState(true);
  const [show, setShow] = useState({ video: true, offline: true, chip: false, lidar: true, lean: true, people: false });
  const [hideCls, setHideCls] = useState<Record<string, boolean>>({});
  const vref = useRef<HTMLVideoElement>(null);
  const cref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let on = true;
    setHasVideo(false);
    setMetaReady(false);
    if (!ride.media) return;
    // the dev server answers missing paths with the app's html and a 200,
    // so the status alone cannot prove the file exists
    fetch(`/rides/${ride.id}/video.mp4`, { method: 'HEAD' })
      .then((r) => on && setHasVideo(r.ok && (r.headers.get('content-type') || '').startsWith('video')))
      .catch(() => on && setHasVideo(false));
    return () => {
      on = false;
    };
  }, [ride.id, ride.media]);

  useEffect(() => {
    const v = vref.current;
    // safari shows nothing if currentTime lands before metadata is loaded.
    // the scrub encode keyframes every 12 frames, so fine seeks are cheap.
    if (v && hasVideo && metaReady && Math.abs(v.currentTime - time) > 0.09) v.currentTime = time;
  }, [time, hasVideo, metaReady]);

  const [big, setBig] = useState(false);
  const [tagDraft, setTagDraft] = useState<Record<string, string>>({});
  const [noteDraft, setNoteDraft] = useState<Record<string, string>>({});
  const [tDraft, setTDraft] = useState<Record<string, number>>({});
  const [extraFlags, setExtraFlags] = useState<{ id: string; t: number }[]>([]);
  const [draftSel, setDraftSel] = useState<string | null>(null);
  useEffect(() => {
    if (!big) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setBig(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [big]);

  // the overlay, in sensor coordinates
  useEffect(() => {
    const cv = cref.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;
    const styles = getComputedStyle(cv);
    const stop = (n: number) => styles.getPropertyValue(`--stop-${n}`).trim();
    const S = 0.25; // canvas is the display frame at quarter scale
    const DW = portrait ? SH : SW;
    const DH = portrait ? SW : SH;
    cv.width = DW * S;
    cv.height = DH * S;
    ctx.clearRect(0, 0, cv.width, cv.height);
    // sensor box -> display box (see the header note)
    const toDisplay = (x: number, y: number, w: number, h: number) => (portrait ? [y, SW - x - w, h, w] : [x, y, w, h]);

    ctx.lineWidth = 2;
    ctx.font = '700 11px Arial';
    if (show.offline && ride.tracks?.tracks.length) {
      // offline perception: persistent tracks in display space already
      ctx.strokeStyle = stop(80);
      ctx.fillStyle = stop(80);
      for (const tr of ride.tracks.tracks) {
        if (show.people && tr.cls !== 'person') continue;
        if (hideCls[tr.cls]) continue;
        let bb: number[] | null = null;
        for (const b of tr.boxes) {
          if (b[0] > time + 0.3) break;
          if (Math.abs(b[0] - time) < 0.3 && (!bb || Math.abs(b[0] - time) < Math.abs(bb[0] - time))) bb = b;
        }
        if (!bb || bb[5] < TRACK_MIN_CONF) continue;
        ctx.strokeRect(bb[1] * S, bb[2] * S, bb[3] * S, bb[4] * S);
        ctx.fillText(`${tr.cls} ${tr.id}`, bb[1] * S + 4, bb[2] * S + 12);
      }
    }
    if (show.chip && ride.detections?.length) {
      // the unit's own eyes, for the side-by-side story
      ctx.strokeStyle = stop(40);
      ctx.fillStyle = stop(40);
      let best = null as null | (typeof ride.detections)[number];
      for (const d of ride.detections) if (Math.abs(d.t - time) < 0.6 && (!best || Math.abs(d.t - time) < Math.abs(best.t - time))) best = d;
      if (best)
        for (const det of best.d) {
          if (det.conf < MIN_CONF) continue;
          const [dx, dy, dw, dh] = toDisplay(...det.box);
          ctx.strokeRect(dx * S, dy * S, dw * S, dh * S);
          ctx.fillText(`chip: ${det.label}`, dx * S + 4, dy * S + dh * S - 6);
        }
    }

    const gram = ride.lidarGram;
    if (show.lidar && gram && gram.grid.length) {
      const col = gram.grid[clamp(Math.floor(time / gram.dt), 0, gram.grid.length - 1)];
      // forward rays projected onto the road surface in display space:
      // pinhole with a nominal fov and camera height, so near returns sit
      // low in frame and far ones recede to the horizon. straight ahead the
      // open street usually exceeds the 12 m range, so the side returns
      // carry most of the signal (the lidargram strip shows all 360).
      const rad = Math.PI / 180;
      const hfov = portrait ? 52 : HFOV; // the sensor's short axis faces the street horizontally on this mount
      const fx = DW / 2 / Math.tan((hfov / 2) * rad);
      for (let r = 0; r < gram.rays; r++) {
        const dm = col[r];
        if (!dm) continue;
        const a = (r * 3 > 180 ? r * 3 - 360 : r * 3) * rad; // 0 ahead
        const d = dm / 10;
        const zc = d * Math.cos(a);
        const xc = d * Math.sin(a);
        if (zc < 0.5) continue;
        const u = DW / 2 + fx * (xc / zc);
        const v = DH / 2 + fx * (CAM_H / zc);
        if (u < 0 || u > DW || v < 0 || v > DH) continue;
        const prox = clamp(1 - dm / 120, 0, 1);
        ctx.fillStyle = stop([80, 60, 40, 20][Math.min(3, Math.floor(prox * 4))]);
        ctx.beginPath();
        ctx.arc(u * S, v * S, 2.5 + prox * 5, 0, 7);
        ctx.fill();
      }
    }

    const tr = ride.imuTrace;
    if (show.lean && tr?.roll?.length) {
      const i = clamp(Math.round(time * 2), 0, tr.roll.length - 1);
      // mounting offset: this ride's median roll is "upright"
      const sorted = [...tr.roll].sort((a, b) => a - b);
      const lean = tr.roll[i] - sorted[sorted.length >> 1];
      ctx.strokeStyle = stop(40);
      ctx.lineWidth = 1.5;
      ctx.save();
      ctx.translate((DW * S) / 2, (DH * S) / 2);
      ctx.rotate((lean * Math.PI) / 180);
      ctx.beginPath();
      ctx.moveTo(-DW * S * 0.35, 0);
      ctx.lineTo(DW * S * 0.35, 0);
      ctx.stroke();
      ctx.restore();
    }
  }, [ride, time, show, hideCls, hasVideo, portrait]);

  const frames = ride.media?.thumbs;
  const fallback = frames && frames.length ? frames[clamp(Math.round((time / kit.dur) * frames.length - 0.5), 0, frames.length - 1)] : null;
  const rot = ride.cameraRotationDeg || 0;
  const tr = ride.imuTrace;
  const ti = tr ? clamp(Math.round(time * 2), 0, tr.g.length - 1) : 0;
  let speed: number | null = null;
  if (ride.t.length) {
    let lo = 0;
    for (let i = 0; i < ride.t.length; i++) if (ride.t[i] <= time) lo = i;
    speed = ride.speed[lo];
  }

  if (!fallback && !hasVideo) return null;
  const stage = (
    <div className="cl-moment__stage" style={{ aspectRatio: portrait ? '3 / 4' : '4 / 3' }}>
      {!show.video ? null : hasVideo ? (
        <video
          key={ride.id}
          ref={vref}
          src={`/rides/${ride.id}/video.mp4`}
          muted
          playsInline
          preload="auto"
          onLoadedMetadata={(e) => {
            setMetaReady(true);
            setPortrait(e.currentTarget.videoHeight > e.currentTarget.videoWidth);
            e.currentTarget.currentTime = time;
          }}
          onError={() => setHasVideo(false)}
        />
      ) : (
        <img src={fallback!} alt="" onLoad={(e) => setPortrait(e.currentTarget.naturalHeight > e.currentTarget.naturalWidth)} />
      )}
      <canvas ref={cref} className="cl-moment__overlay" />
      {!big ? (
        <button className="cl-moment__expand" onClick={() => setBig(true)}>
          expand
        </button>
      ) : null}
    </div>
  );
  const readout = (
    <p className="meta cl-moment__readout">
      {kit.clock(time)}
      {speed != null ? ` · ${speed.toFixed(0)} km/h` : ''}
      {tr ? ` · ${tr.g[ti].toFixed(1)} g` : ''}
      {hasVideo ? '' : ' · nearest frame'}
    </p>
  );
  const toggles = (
    <p className="cl-moment__toggles">
      {(['video', 'offline', 'chip', 'lidar', 'lean', 'people'] as const).map((k) => (
        <TextLink key={k} quiet={!show[k]} active={show[k]} onClick={() => setShow({ ...show, [k]: !show[k] })}>
          {k}
        </TextLink>
      ))}
    </p>
  );
  const presentClasses = [...new Set((ride.tracks?.tracks || []).map((tr) => tr.cls))];
  const classFilter = presentClasses.length ? (
    <p className="cl-moment__toggles">
      {presentClasses.map((c) => (
        <TextLink key={c} quiet={!!hideCls[c]} active={!hideCls[c]} onClick={() => setHideCls({ ...hideCls, [c]: !hideCls[c] })}>
          {c}
        </TextLink>
      ))}
    </p>
  ) : null;
  if (big) {
    const sel = draftSel == null && selectedId != null ? ride.events.find((e) => e.id === selectedId) : undefined;
    const draft = draftSel != null ? extraFlags.find((f) => f.id === draftSel) : undefined;
    const selKey = draft?.id ?? sel?.id ?? null;
    // the rider's own button presses (plus viewer-added drafts), not the
    // detector's alerts, which stay on the filmstrip ticks
    const flags = [
      ...kit.events.filter((e) => e.kind === 'confirm').map((e) => ({ id: e.id, t: tDraft[e.id] ?? e.t, real: e })),
      ...extraFlags.map((f) => ({ id: f.id, t: tDraft[f.id] ?? f.t, real: undefined as RideEvent | undefined })),
    ].sort((a, b) => a.t - b.t);
    const open = (item: (typeof flags)[number]) => {
      if (item.real) {
        setDraftSel(null);
        onSelectEvent && onSelectEvent(item.real);
      } else setDraftSel(item.id);
      onScrub && onScrub(item.t);
    };
    const seli = flags.findIndex((f) => f.id === selKey);
    const cycle = (d: number) => {
      if (flags.length) open(flags[(seli + d + flags.length) % flags.length]);
    };
    const addFlag = () => {
      const f = { id: `d${extraFlags.length + 1}`, t: time };
      setExtraFlags([...extraFlags, f]);
      setDraftSel(f.id);
    };
    const left = (
      <div className="cl-moment__incidents">
        <p className="cl-moment__inchead">
          <span className="subheading">flags</span>
          <span className="cl-moment__incnav">
            <TextLink quiet onClick={() => cycle(-1)}>
              prev
            </TextLink>
            <TextLink quiet onClick={() => cycle(1)}>
              next
            </TextLink>
          </span>
        </p>
        <div className="cl-moment__inclist">
          {!flags.length ? <p className="small cl-moment__sidehint">no flags on this ride. the right handlebar button drops one.</p> : null}
          {flags.map((f) => (
            <p key={f.id} className={cx('cl-moment__inc', f.id === selKey && 'cl-moment__inc--sel')} onClick={() => open(f)}>
              flag incident at <b>{kit.clock(f.t)}</b>
              {!f.real ? <span className="cl-moment__incmoved"> draft</span> : tDraft[f.id] != null ? <span className="cl-moment__incmoved"> moved</span> : null}
              {noteDraft[f.id] ? <span className="cl-moment__incnote">{noteDraft[f.id]}</span> : null}
            </p>
          ))}
        </div>
        <p className="cl-moment__incactions">
          <TextLink onClick={addFlag}>flag this moment · {kit.clock(time)}</TextLink>
        </p>
        {selKey ? (
          <div className="cl-moment__incedit">
            <TextInput placeholder="describe the incident" value={noteDraft[selKey] ?? ''} onChange={(v: string) => setNoteDraft({ ...noteDraft, [selKey]: v })} />
            <p className="cl-moment__incactions">
              <TextLink quiet onClick={() => setTDraft({ ...tDraft, [selKey]: time })}>
                set time to playhead
              </TextLink>
              {tDraft[selKey] != null ? (
                <TextLink
                  quiet
                  onClick={() => {
                    const d = { ...tDraft };
                    delete d[selKey];
                    setTDraft(d);
                  }}
                >
                  reset
                </TextLink>
              ) : null}
            </p>
            <div className="cl-moment__sidetag">
              <p className="cl-moment__sidehead">
                <span className="subheading">{draft ? 'flag (draft)' : sel!.kind === 'confirm' ? 'rider confirmation' : 'system alert'}</span>
                <span className="meta">{kit.clock(tDraft[selKey] ?? (sel ? sel.t : draft!.t))}</span>
              </p>
              {sel ? <p className="small cl-moment__sideplace">{sel.place}</p> : null}
              <p className="small cl-moment__sidelabel">what was it</p>
              <OptionList
                options={TAGS}
                value={tagDraft[selKey] ?? sel?.tag ?? null}
                onChange={(v: string) => {
                  setTagDraft({ ...tagDraft, [selKey]: v });
                  if (sel) onTagChange && onTagChange(v, sel);
                }}
                label="tag"
              />
            </div>
          </div>
        ) : (
          <p className="small cl-moment__sidehint">select a flag to describe, tag or re-time it.</p>
        )}
      </div>
    );
    // live stats at the playhead for the right column
    let closestS = 'n/a';
    let bearingS = 'n/a';
    const g2 = ride.lidarGram;
    if (g2?.grid.length) {
      const col = g2.grid[clamp(Math.floor(time / g2.dt), 0, g2.grid.length - 1)];
      let bi = -1;
      for (let i = 0; i < col.length; i++) if (col[i] && (bi < 0 || col[i] < col[bi])) bi = i;
      if (bi >= 0) {
        closestS = (col[bi] / 10).toFixed(1) + ' m';
        const a = bi * 3 > 180 ? bi * 3 - 360 : bi * 3;
        bearingS = a === 0 ? 'ahead' : `${Math.abs(a)}° ${a > 0 ? 'right' : 'left'}`;
      }
    }
    const ri = tr?.roll?.length ? clamp(ti, 0, tr.roll.length - 1) : 0;
    const pos = kit.posAt(time);
    const headingDeg = (Math.atan2(Math.cos(pos.ang), -Math.sin(pos.ang)) * 180) / Math.PI;
    const hdg = (headingDeg + 360) % 360;
    return (
      <div className={cx('cl-moment', 'cl-moment--big', `cl-moment--r${rot}`, className)}>
        <button className="cl-moment__x" onClick={() => setBig(false)} aria-label="close">
          x
        </button>
        <div className="cl-moment__bigmain">
          {left}
          {stage}
          <div className="cl-moment__side">
            {toggles}
            <div className="cl-moment__statsrow">
              <SummaryList
                className="cl-sum--tight"
                items={[
                  { label: 'time', value: kit.clock(time) },
                  { label: 'speed', value: (speed ?? 0).toFixed(1) + ' km/h' },
                  { label: 'closest', value: closestS },
                  { label: 'bearing', value: bearingS },
                  { label: 'jolt', value: tr ? tr.g[ti].toFixed(2) + ' g' : 'n/a' },
                  { label: 'roll', value: tr?.roll?.length ? tr.roll[ri] + '°' : 'n/a' },
                  { label: 'pitch', value: tr?.pitch?.length ? tr.pitch[ri] + '°' : 'n/a' },
                ]}
              />
              <div className="cl-moment__compass">
                <svg viewBox="0 0 56 56" width={56} height={56} aria-label="heading">
                  <circle cx={28} cy={28} r={21} className="cl-compass-ring" />
                  <text x={28} y={9} textAnchor="middle" className="cl-compass-n">
                    n
                  </text>
                  <g transform={`rotate(${hdg.toFixed(0)} 28 28)`}>
                    <line x1={28} y1={41} x2={28} y2={16} className="cl-compass-needle" />
                    <path d="M28 11 L24 20 L32 20 Z" className="cl-compass-tip" />
                  </g>
                </svg>
                <span className="meta">{Math.round(hdg)}°</span>
              </div>
            </div>
            <div className="cl-moment__sidebottom">
              {classFilter}
              <MiniRoute ride={ride} time={time} onScrub={onScrub} width={220} />
            </div>
          </div>
        </div>
        {onScrub ? (
          <div className="cl-moment__bigfilm">
            <Filmstrip ride={ride} time={time} onScrub={onScrub} selectedId={selectedId} onSelect={onSelectEvent} speedLine={false} hint={false} thumbHeight={56} />
            <SensorStrips ride={ride} time={time} onScrub={onScrub} />
          </div>
        ) : null}
      </div>
    );
  }
  return (
    <div className={cx('cl-moment', `cl-moment--r${rot}`, className)}>
      {stage}
      {readout}
      {toggles}
    </div>
  );
}
