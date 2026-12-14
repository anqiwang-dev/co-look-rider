import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import type { Ride } from '../data/types';
import { readMoment } from './reading';
import { recommend } from './ReportBatch';
import { letterFor, stepOf } from './ReportFlow';
import type { MyHazard } from './store';

const real = (id: string): Ride | null => {
  const p = `public/rides/${id}.json`;
  return fs.existsSync(p) ? (JSON.parse(fs.readFileSync(p, 'utf8')) as Ride) : null;
};

describe('recommend (dec 13 walk: one of each kind first)', () => {
  it('suggests every kind the unit read on the ride, potholes included', () => {
    const ride = real('r-2026-11-15-1409');
    if (!ride) return;
    const read = new Set(
      ride.events
        .filter((e) => e.kind !== 'confirm')
        .map((e) => readMoment(ride, e).tag)
        .filter((t): t is string => !!t && t !== 'other'),
    );
    const got = new Set(recommend(ride, new Set()).map((x) => x.tag));
    expect(read.has('pothole or surface defect')).toBe(true);
    read.forEach((t) => expect(got.has(t)).toBe(true));
  });
});

const h = (over: Partial<MyHazard>): MyHazard => ({ id: 'x', tag: 'debris', place: 'river street at howard street', date: 'dec 9', confirmations: 3, status: 'draft', source: 'phone', ...over });

describe('letterFor', () => {
  it('labels sample reports as samples in the letter itself', () => {
    const { subject, body } = letterFor([h({ source: 'fixture', week: true })], '');
    expect(subject.startsWith('sample')).toBe(true);
    expect(body).toContain('(sample, not a real report)');
    expect(body).toContain('sample count');
  });
  it('says nothing of samples when there are none', () => {
    const { body } = letterFor([h({})], '');
    expect(body).not.toContain('sample');
  });
});

describe('stepOf: the shared words', () => {
  it('walks new, in a letter, sent, seen, backed, being worked on, fixed', () => {
    expect(stepOf(h({}))).toBe('new');
    expect(stepOf(h({ letterOn: 'dec 13', channel: 'email' }))).toBe('in a letter');
    expect(stepOf(h({ sentOn: 'dec 13', status: 'sent' }))).toBe('sent');
    expect(stepOf({ ...h({ sentOn: 'dec 13', status: 'acknowledged' }) })).toBe('seen');
    expect(stepOf({ ...h({ sentOn: 'dec 13', status: 'acknowledged' }), thumbsOn: 'dec 13' } as MyHazard)).toBe('backed');
    expect(stepOf(h({ sentOn: 'dec 13', status: 'in progress' }))).toBe('being worked on');
    expect(stepOf(h({ sentOn: 'dec 13', status: 'resolved' }))).toBe('fixed');
  });
});
