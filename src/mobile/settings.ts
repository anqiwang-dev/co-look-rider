import { useEffect, useState } from 'react';

/* the rider's settings on the me tab, kept on this phone. the ones that change the app do
   so (share: whether your sent reports show on the community map); the notifications are
   kept for when the app can send them, and the me tab says they are coming later. */
export interface Settings {
  /** your sent reports on the community map, for other riders to see */
  share: boolean;
  /** tell me when the city answers one of my reports (coming later) */
  notifyCity: boolean;
  /** tell me when a place I follow changes (coming later) */
  notifyFollow: boolean;
}

const KEY = 'colook-m-settings';
const DEFAULTS: Settings = { share: true, notifyCity: true, notifyFollow: true };

function read(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Settings>) } : DEFAULTS;
  } catch {
    return DEFAULTS;
  }
}

let current = read();
const listeners = new Set<() => void>();

export function setSetting<K extends keyof Settings>(k: K, v: Settings[K]) {
  current = { ...current, [k]: v };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    /* kept for this visit */
  }
  listeners.forEach((f) => f());
}

/** how many settings differ from how the app comes: what "clear" on the me tab puts back */
export function changedSettings(s: Settings = current): number {
  return (Object.keys(DEFAULTS) as (keyof Settings)[]).filter((k) => s[k] !== DEFAULTS[k]).length;
}

/** back to how the app comes (the me tab's "clear") */
export function resetSettings() {
  current = DEFAULTS;
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing kept */
  }
  listeners.forEach((f) => f());
}

export function useSettings(): Settings {
  const [, tick] = useState(0);
  useEffect(() => {
    const f = () => tick((n) => n + 1);
    listeners.add(f);
    return () => {
      listeners.delete(f);
    };
  }, []);
  return current;
}

/* ---------------- setting up the unit ---------------- */

/* the first-run checklist on the unit page (dec 13, after wahoo's and hammerhead's first
   screens): five steps from unit/README.md, each ticked when the rider taps "done", kept on
   this phone. the me tab's unit card reads "set up 2 of 5" until all five are ticked. */
export const SETUP_STEPS = ['hotspot', 'power', 'mount', 'record', 'pull'] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];

const SETUP_KEY = 'colook-m-unit-setup';
function readSetup(): SetupStep[] {
  try {
    const raw = JSON.parse(localStorage.getItem(SETUP_KEY) || '[]') as string[];
    return SETUP_STEPS.filter((s) => raw.includes(s));
  } catch {
    return [];
  }
}
let setup = readSetup();
const setupListeners = new Set<() => void>();

export function setSetupDone(step: SetupStep, done: boolean) {
  setup = SETUP_STEPS.filter((s) => (s === step ? done : setup.includes(s)));
  try {
    localStorage.setItem(SETUP_KEY, JSON.stringify(setup));
  } catch {
    /* kept for this visit */
  }
  setupListeners.forEach((f) => f());
}

/** the steps ticked so far, in order */
export function useSetup(): SetupStep[] {
  const [, tick] = useState(0);
  useEffect(() => {
    const f = () => tick((n) => n + 1);
    setupListeners.add(f);
    return () => {
      setupListeners.delete(f);
    };
  }, []);
  return setup;
}
