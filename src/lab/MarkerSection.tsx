import { Marker } from '../components/Marker';

const xs = [60, 190, 320, 450, 580];
const labels = ['system alert', 'rider confirmation', 'shared hazard', 'selected', 'playhead'];

/* version a: the five kinds in a row on a straight route, as in the reference lab */
function VersionA() {
  return (
    <svg width={660} height={110} style={{ display: 'block', margin: '8px 16px' }}>
      <line x1={20} y1={44} x2={640} y2={44} className="cl-route" />
      <Marker kind="alert" x={xs[0]} y={44} />
      <Marker kind="confirm" x={xs[1]} y={44} />
      <Marker kind="hazard" x={xs[2]} y={44} count={41} />
      <Marker kind="confirm" x={xs[3]} y={44} selected />
      <Marker kind="playhead" x={xs[4]} y={44} angle={0} />
      {labels.map((l, i) => (
        <text key={i} x={xs[i]} y={88} textAnchor="middle" className="meta" style={{ fill: 'var(--ink-muted)' }}>
          {l}
        </text>
      ))}
    </svg>
  );
}

/* version b: the same language in context, along a curved route */
function VersionB() {
  // a gentle s-curve; marker positions evaluated on the beziers so they sit on the line
  const path = 'M 20 80 C 180 20, 300 110, 420 60 S 600 30, 640 44';
  return (
    <svg width={660} height={110} style={{ display: 'block', margin: '8px 16px' }}>
      <path d={path} className="cl-route" />
      <Marker kind="alert" x={66.8} y={66.2} />
      <Marker kind="alert" x={133.1} y={58.6} selected />
      <Marker kind="confirm" x={235} y={66.3} />
      <Marker kind="hazard" x={384} y={71.1} count={14} selected />
      <Marker kind="playhead" x={560} y={28} angle={0.014} />
      <Marker kind="hazard" x={613.3} y={35.5} count={6} />
    </svg>
  );
}

/* version c: the hazard count scale, a pixel per doubling, capped */
function VersionC() {
  const counts = [2, 5, 11, 41, 128];
  const cxs = [60, 170, 280, 390, 500];
  return (
    <svg width={660} height={110} style={{ display: 'block', margin: '8px 16px' }}>
      <line x1={20} y1={44} x2={560} y2={44} className="cl-route" />
      {counts.map((c, i) => (
        <Marker key={c} kind="hazard" x={cxs[i]} y={44} count={c} />
      ))}
      {counts.map((c, i) => (
        <text key={'l' + c} x={cxs[i]} y={88} textAnchor="middle" className="meta" style={{ fill: 'var(--ink-muted)' }}>
          {c}
        </text>
      ))}
    </svg>
  );
}

export function MarkerSection() {
  return (
    <div>
      <VersionA />
      <p className="cl-caption" style={{ padding: '0 32px' }}>
        version a. the five kinds on the route: open circle alert, solid confirmation, counted hazard, highlight ring selected, playhead tick.
      </p>
      <VersionB />
      <p className="cl-caption" style={{ padding: '0 32px' }}>
        version b. the same language in context on a curved route, with selected states on an alert and a hazard and the playhead set to the curve.
      </p>
      <VersionC />
      <p className="cl-caption" style={{ padding: '0 32px' }}>
        version c. the hazard circle grows a pixel per doubling of its count and never past size-hazard plus 6px.
      </p>
    </div>
  );
}
