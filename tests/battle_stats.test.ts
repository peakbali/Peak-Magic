import { describe, expect, it } from 'vitest';
import { Combat } from '../src/game/engine';

// The battle screen's stats row: mana per turn, draw per turn, max hand size
describe('battle stats row', () => {
  it('shows the base rules', () => {
    const c = new Combat('grumpy_muffin', { seed: 1 });
    c.start();
    expect(c.manaPerTurn()).toBe(1);
    expect(c.drawPerTurn()).toBe(1);
    expect(c.maxHand()).toBe(6);
    expect(c.drawWhenLow()).toBe(3);
  });

  it('counts boss picks, relics and wands', () => {
    const c = new Combat('grumpy_muffin', {
      seed: 1,
      mods: { extra_mana: 1, extra_draw: 1 },
      relics: ['pocket_hourglass', 'driftwood', 'ever_full_inkwell'],
    });
    c.start();
    expect(c.manaPerTurn()).toBe(2);
    expect(c.drawPerTurn()).toBe(2);
    expect(c.maxHand()).toBe(8);
    expect(c.drawWhenLow()).toBe(4);
  });

  it('turn-1-only and every-few-turns bonuses do not count as per turn', () => {
    // Lion's Banner: +1 mana on turn 2 only; Stormborn title-style start_mana_bonus is turn 1 only
    const c = new Combat('grumpy_muffin', { seed: 1, relics: ['lion_s_banner'], mods: { start_mana_bonus: 1 } });
    c.start();
    expect(c.manaPerTurn()).toBe(1);
  });

  it('Sun Clock raises mana per turn once cast', () => {
    const c = new Combat('grumpy_muffin', { seed: 1, deck: ['gs_sun_clock', '002', '002', '002', '002'] });
    c.start();
    c.mana = 9;
    const sun = [...c.hand, ...c.draw].find((x) => x.def.id === 'gs_sun_clock')!;
    if (!c.hand.includes(sun)) c.hand.push(c.draw.splice(c.draw.indexOf(sun), 1)[0]);
    c.play(sun.uid);
    expect(c.manaPerTurn()).toBe(2);
  });

  it('Web shrinks max hand size for the turn', () => {
    const c = new Combat('grumpy_muffin', { seed: 1 });
    c.start();
    c.player.status.web = 1;
    expect(c.maxHand()).toBe(5);
  });

  it('Ever-full Inkwell refills a low hand to 4', () => {
    const deck = Array.from({ length: 12 }, () => '002');
    const c = new Combat('grumpy_muffin', { seed: 4, deck, relics: ['ever_full_inkwell'], playerMaxHp: 99 });
    c.start();
    c.discard.push(...c.hand.splice(0));
    c.endTurn();
    expect(c.hand.length).toBe(4);
  });
});
