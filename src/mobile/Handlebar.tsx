/* the bar from the rider's seat: grips, stem, the unit in the middle, and a button at each
   hand. the two buttons are the whole interface on the bike; there is no screen. */
export function Handlebar() {
  return (
    <svg viewBox="0 0 320 170" className="cl-w__draw" aria-label="the handlebar from above, with the unit in the middle and a button at each hand">
      <path pathLength={1} d="M20 112 C70 96 110 92 160 92 C210 92 250 96 300 112" />
      <path pathLength={1} d="M14 108 L44 100 M276 100 L306 108" />
      <path pathLength={1} d="M160 92 V150" />
      <path pathLength={1} d="M126 40 H194 V86 H126 Z M138 40 V28 H182 V40" />
      <path pathLength={1} d="M150 62 a10 10 0 1 0 20 0 a10 10 0 1 0 -20 0" />
      <path pathLength={1} d="M66 86 h22 v14 h-22 Z M232 86 h22 v14 h-22 Z" />
      <text x={77} y={130} textAnchor="middle" className="cl-w__draw-label">
        left: hold
      </text>
      <text x={243} y={130} textAnchor="middle" className="cl-w__draw-label">
        right: press
      </text>
    </svg>
  );
}
