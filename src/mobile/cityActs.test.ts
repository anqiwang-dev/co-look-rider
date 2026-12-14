import { describe, expect, it } from 'vitest';
import { cityAct, cityActOf, cityEvents, citySet, withCity } from './cityActs';
import { finds, inCambridge, placeKind } from './cityRead';
import { today, type MyHazard } from './store';

const report = (id: string, over: Partial<MyHazard> = {}): MyHazard => ({
  id,
  tag: 'vehicle in bike lane',
  place: 'western avenue at jay street',
  date: 'dec 1',
  confirmations: 3,
  status: 'sent',
  source: 'phone',
  sentOn: 'dec 1',
  channel: 'dashboard',
  ...over,
});

describe('what the city does, on the phone', () => {
  it('dates a status and a reply by the day they were given, so today sorts first', () => {
    cityAct('t1', { seen: 'dec 1', thumbs: 'dec 2' });
    cityAct('t1', { status: 'in progress' });
    cityAct('t1', { note: 'a crew is booked for thursday.' });
    const h = withCity(report('t1'));
    const ev = cityEvents([h]);
    expect(h.statusOn).toBe(today());
    expect(h.noteOn).toBe(today());
    expect(ev[0].kind).toBe('note');
    expect(ev[0].date).toBe(today());
    expect(ev.find((e) => e.kind === 'working')?.date).toBe(today());
    expect(ev.find((e) => e.kind === 'seen')?.text).toBe('a planner marked it seen');
  });

  it('keeps earlier replies when a new one is sent', () => {
    cityAct('t2', { note: 'first line' });
    cityAct('t2', { note: 'second line' });
    const a = cityActOf('t2')!;
    expect(a.note).toBe('second line');
    expect(a.earlier?.map((x) => x.text)).toEqual(['first line']);
  });

  it('a relook goes with the status and leaves the reply alone', () => {
    cityAct('t3', { note: 'we measured the lane.' });
    cityAct('t3', { status: 'in progress', statusNote: 'planning is taking another look at this street' });
    const h = withCity(report('t3'));
    expect(h.cityNote).toBe('we measured the lane.');
    expect(cityEvents([h]).find((e) => e.kind === 'working')?.text).toBe('being worked on: planning is taking another look at this street');
  });

  it('undo puts a report back as it was', () => {
    const before = cityActOf('t4');
    cityAct('t4', { status: 'resolved', note: 'done' });
    citySet('t4', before);
    expect(cityActOf('t4')).toBeUndefined();
  });
});

describe('the city line and the search', () => {
  it('knows cambridge from boston and somerville', () => {
    expect(inCambridge(42.3736, -71.119)).toBe(true); // harvard square
    expect(inCambridge(42.3625, -71.0843)).toBe(true); // kendall square
    expect(inCambridge(42.3505, -71.081)).toBe(false); // back bay, boston
    expect(inCambridge(42.3967, -71.1223)).toBe(false); // davis square, somerville
  });

  it('finds streets the way planners type them', () => {
    expect(finds('mass ave', 'massachusetts avenue at hancock street')).toBe(true);
    expect(finds('memorial dr', 'memorial drive at fowler street')).toBe(true);
    expect(finds('river st', 'river street at putnam avenue')).toBe(true);
    expect(finds('mass ave', 'memorial drive')).toBe(false);
    expect(finds('glass', 'putnam avenue glass debris')).toBe(true);
  });

  it('names a place by its kind', () => {
    expect(placeKind('memorial drive')).toBe('street');
    expect(placeKind('putnam avenue at magee street')).toBe('intersection');
    expect(placeKind('anderson bridge')).toBe('bridge');
  });
});
