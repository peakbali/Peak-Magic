import { describe, expect, test } from 'vitest';
import numbers from '../data/familiar_numbers.json';
import { FAMILIARS, familiarAt, familiarSerial } from '../src/game/data';

const STAGES = [0, 1, 2] as const;

describe('familiar serial numbers', () => {
  test('run from 1 with no gaps, each form of a real familiar once', () => {
    expect(numbers.forms.map((f) => f.no)).toEqual(numbers.forms.map((_, i) => i + 1));
    expect(new Set(numbers.forms.map((f) => `${f.id}:${f.stage}`)).size).toBe(numbers.forms.length);
    expect(numbers.forms.filter((f) => !familiarAt(f.id))).toEqual([]);
  });
  test('every form has one (new familiars go at the end of data/familiar_numbers.json)', () => {
    expect(FAMILIARS.flatMap((f) => STAGES.filter((s) => !familiarSerial(f.id, s)).map((s) => `${f.id}:${s}`))).toEqual([]);
  });
  test('count along an evolution line, then on to the next familiar', () => {
    expect(STAGES.map((s) => familiarSerial('teacup_dragon', s))).toEqual(['F001', 'F002', 'F003']);
    expect(familiarSerial('mist_toad')).toBe('F004');
  });
});
