import { beforeEach, expect, it, vi } from 'vitest';

const store = new Map<string, string>();
const load = async () => {
  vi.resetModules();
  return import('../src/warnings');
};

beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
});

it('warnings are on for a new player', async () => {
  expect((await load()).warningsOn()).toBe(true);
});

it('the switch is remembered after a restart, both ways', async () => {
  (await load()).setWarnings(false);
  const w = await load();
  expect(w.warningsOn()).toBe(false);
  w.setWarnings(true);
  expect((await load()).warningsOn()).toBe(true);
});
