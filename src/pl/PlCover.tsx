import { useNavigate } from 'react-router-dom';
import { ProgressLine } from '../components/ProgressLine';
import { Chevron, Mark } from './glyphs';
import { useCity } from './useCity';
import { useLineage } from './PlCity';
import { framesAgain } from '../lib/hrefFor';
import './pl.css';

/* the way in (the palantir version's cover): what co-look is in a line, the two ends, and
   the whole chain from one rider's rides to the riders a decision tells, counted live from
   this browser: her rides and sends are real, the city's crowd is a labelled sample. */

const DEVICE = '/device/';

export function PlCover() {
  const navigate = useNavigate();
  const city = useCity();
  return (
    <div className="pl pl-cover">
      <p className="pl-row pl-cap">
        <Mark /> a studio prototype, harvard mde studio
      </p>
      <div className="pl-cover__hero">
        <div>
          <h1 className="pl-cover__name">co-look</h1>
          <p className="pl-cover__line">a handlebar unit records what cyclists meet on the street; this turns it into decisions a city can defend</p>
          <div className="pl-cover__go">
            <div>
              <button type="button" className="pl-btn" onClick={() => {
                  framesAgain();
                  navigate('/m/rides');
                }}>
                start as a rider <Chevron />
              </button>
              <span className="pl-cap">phone · ride, review, send</span>
            </div>
            <div>
              <button type="button" className="pl-btn2" onClick={() => {
                  framesAgain();
                  navigate('/city');
                }}>
                start as a planner <Chevron />
              </button>
              <span className="pl-cap">desktop · queue, decide, tell riders</span>
            </div>
          </div>
          <p className="pl-cover__watch">
            <button type="button" className="pl-link" onClick={() => {
                framesAgain();
                navigate('/m/rides?tour=1&play=1');
              }}>
              <svg width="10" height="12" viewBox="0 0 10 12" aria-hidden style={{ fill: 'currentColor' }}>
                <path d="M1 1 L9 6 L1 11 Z" />
              </svg>
              watch a demo · about a minute
            </button>
          </p>
        </div>
        <img className="pl-cover__img" src={`${DEVICE}unit-on-bar.webp`} alt="the co-look unit on a handlebar" />
      </div>
      {city.ready ? <Chain city={city} /> : <ProgressLine />}
      <p className="pl-cap pl-cover__foot pl-rule" style={{ paddingTop: 14 }}>
        a team project by roman bellisari, anqi wang and wandile mthiyane · both interfaces, the enclosure and its renders by anqi wang
      </p>
    </div>
  );
}

function Chain({ city }: { city: ReturnType<typeof useCity> }) {
  const L = useLineage(city);
  const cells: [string, string][] = [
    [L.rider ? String(L.rider.rides.length) : '…', 'rides'],
    [L.rider ? String(L.rider.moments) : '…', 'moments'],
    [String(L.mineSent.length), 'sent'],
  ];
  const city3: [string, string][] = [
    [L.month.length.toLocaleString('en-US'), 'reports'],
    [String(L.decided.length), L.decided.length === 1 ? 'decision' : 'decisions'],
    [String(L.told), 'riders told'],
  ];
  return (
    <>
      <div className="pl-cover__lin" style={{ borderTop: 0, marginTop: 72 }}>
        <div className="pl-row pl-cap" style={{ gridColumn: '1 / 4', padding: '0 0 10px' }}>
          <span className="pl-ink">one rider</span> anqi.rides, real rides
        </div>
        <div className="pl-cover__split" style={{ background: 'none' }} />
        <div className="pl-row pl-cap" style={{ gridColumn: '5 / 8', padding: '0 0 10px 24px', borderLeft: 0 }}>
          <span className="pl-ink">the city</span> sample
        </div>
      </div>
      <div className="pl-cover__lin" style={{ marginTop: 0 }}>
        {cells.map(([n, w]) => (
          <div key={w}>
            <p className="pl-num pl-num--big">{n}</p>
            <p className="pl-body">{w}</p>
          </div>
        ))}
        <div className="pl-cover__split" />
        {city3.map(([n, w]) => (
          <div key={w}>
            <p className="pl-num pl-num--big">{n}</p>
            <p className="pl-body">{w}</p>
          </div>
        ))}
      </div>
    </>
  );
}
