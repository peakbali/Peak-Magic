import { describe, expect, it } from 'vitest';
import { GRAND_SPELLS, SPELLS, cardDef } from '../src/game/data';
import { cardText, iconHitRects, numbersFirst } from '../src/ui/richText';

const all = (): boolean => true;

describe('numbers sit before their icon', () => {
  it('moves the amount in front of a status or keyword', () => {
    expect(numbersFirst('Gain 3 Block. Mend 1.', all)).toBe('Gain 3 Block. 1 Mend.');
    expect(numbersFirst('Bond 2, and Rebound. Mend 2 and Bond 4', all)).toBe('2 Bond, and Rebound. 2 Mend and 4 Bond');
    expect(numbersFirst('Overflow 3: deal 4 instead. (Ritual 1 instead)', all)).toBe('3 Overflow: deal 4 instead. (1 Ritual instead)');
    expect(numbersFirst('Foresight 2 at the start of each turn.', all)).toBe('2 Foresight at the start of each turn.');
  });
  it('leaves counts of something else and names without icons alone', () => {
    expect(numbersFirst('Vanish 1 Jinx from your hand', all)).toBe('Vanish 1 Jinx from your hand');
    expect(numbersFirst('Mend 2.', () => false)).toBe('Mend 2.');
    expect(numbersFirst('Apply 2 Weak and 2 Frail.', all)).toBe('Apply 2 Weak and 2 Frail.');
  });
});

describe('Ritual cards show their HP cost', () => {
  it('puts the cost before the Ritual icon', () => {
    expect(cardText({ text: 'Ritual. Deal 9 damage. Vanish.', hp_cost: 3 })).toBe('3 Ritual. Deal 9 damage. Vanish.');
    expect(cardText({ text: 'Deal 3 damage.', hp_cost: 0 })).toBe('Deal 3 damage.');
  });
  it('every card whose text opens with Ritual has a cost to show, evolved ones too', () => {
    const ids = [...SPELLS, ...GRAND_SPELLS].map((s) => s.id).flatMap((id) => [id, ...['2', '3a', '3b', '4a', '4b'].map((t) => `${id}@${t}`)]);
    const ritual = ids.map((id) => cardDef(id)).filter((d) => d?.text.startsWith('Ritual'));
    expect(ritual.length).toBeGreaterThan(0);
    for (const d of ritual) expect(cardText(d), d.id).toMatch(/^[1-9] Ritual\./);
  });
});

describe('icon tap boxes', () => {
  const box = (cx: number, line: number) => ({ cx, cy: 20 + line * 40, half: 15, line, top: line * 40, bottom: line * 40 + 40 });
  const overlap = (a: { x: number; y: number; w: number; h: number }, b: typeof a): boolean =>
    a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

  it('never overlap and each covers its own icon', () => {
    const icons = [box(20, 0), box(60, 0), box(130, 0), box(20, 1), box(52, 1)];
    const rects = iconHitRects(icons, 10);
    rects.forEach((r, i) => {
      const b = icons[i];
      expect(r.x).toBeLessThanOrEqual(b.cx - b.half + 0.01 + (i && icons[i - 1].line === b.line ? 15 : 0));
      expect(r.x + r.w).toBeGreaterThanOrEqual(b.cx);
      expect(r.y).toBeLessThanOrEqual(b.cy);
      for (let j = i + 1; j < rects.length; j++) expect(overlap(r, rects[j])).toBe(false);
    });
  });
  it('splits close neighbours at the midpoint', () => {
    const [a, b] = iconHitRects([box(20, 0), box(52, 0)], 10);
    expect(a.x + a.w).toBe(36);
    expect(b.x).toBe(36);
    expect(a.x).toBe(-5);
  });
});
