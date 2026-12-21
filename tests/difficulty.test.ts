import { beforeEach, describe, expect, it } from 'vitest';
import { Combat } from '../src/game/engine';
import { ENEMIES, ORIGINS } from '../src/game/data';
import { coinFor, endRun, meta, migrateMeta, resetMeta, tierDmg, tierHp, tierUnlocked, topTier } from '../src/game/meta';
import { chooseTier, newRun, runResult, sortInto, toTierPick } from '../src/game/run';

beforeEach(() => resetMeta());

// a full run: 3 years of 13 floors, Graduation's 2, about 19 fights
const win = { floors: 41, fights: 19, elites: 3, recipes: 15, won: true } as const;

describe('difficulty tiers', () => {
  const as = (origin: string, house: string) => ({ at: 1, origin, house, relics: [], deck: 5 });

  it('starts with only Easy open; each win opens the next for that origin and house', () => {
    expect(topTier('muggle', 'griffindale')).toBe('easy');
    expect(tierUnlocked('normal', 'muggle', 'griffindale')).toBe(false);
    endRun({ ...win, tier: 'easy' }, as('muggle', 'griffindale'));
    expect(tierUnlocked('normal', 'muggle', 'griffindale')).toBe(true);
    expect(tierUnlocked('hard', 'muggle', 'griffindale')).toBe(false);
    endRun({ ...win, tier: 'normal', won: false }, as('muggle', 'griffindale'));
    expect(tierUnlocked('hard', 'muggle', 'griffindale')).toBe(false);
    endRun({ ...win, tier: 'normal' }, as('muggle', 'griffindale'));
    expect(topTier('muggle', 'griffindale')).toBe('hard');
    endRun({ ...win, tier: 'hard' }, as('muggle', 'griffindale'));
    expect(topTier('muggle', 'griffindale')).toBe('nightmare');
    // every other pairing is still on Easy only
    expect(topTier('muggle', 'ravencrest')).toBe('easy');
    expect(topTier('pure_blood', 'griffindale')).toBe('easy');
    expect(tierUnlocked('easy', 'pure_blood', 'slytherwyn')).toBe(true);
    expect(tierUnlocked('normal', undefined, 'griffindale')).toBe(false);
  });

  it('a win with no origin or house opens nothing, but still counts for wands', () => {
    endRun({ ...win, tier: 'easy' });
    expect(tierUnlocked('normal', 'muggle', 'griffindale')).toBe(false);
    expect(meta().cleared.easy).toBe(true);
  });

  it('pays about 120 / 200 / 300 / 400 COIN for a full win', () => {
    expect(coinFor({ ...win, tier: 'easy' })).toBeGreaterThan(100);
    expect(coinFor({ ...win, tier: 'easy' })).toBeLessThan(140);
    expect(coinFor({ ...win, tier: 'nightmare' })).toBeGreaterThan(360);
  });

  it('scales enemy HP and attack damage, Normal unchanged', () => {
    const id = 'grumpy_muffin';
    const base = ENEMIES[id].hp;
    expect(new Combat(id, { seed: 1 }).enemy.maxHp).toBe(base);
    expect(new Combat(id, { seed: 1, tier: 'nightmare' }).enemy.maxHp).toBe(tierHp(base, 'nightmare'));
    expect(tierHp(base, 'nightmare')).toBeGreaterThan(base);
    expect(tierHp(base, 'easy')).toBeLessThan(base);
    expect(tierDmg(1, 'easy')).toBe(1);
    expect(tierDmg(4, 'hard')).toBe(6);
    expect(tierDmg(0, 'hard')).toBe(0);
    const c = new Combat(id, { seed: 1, tier: 'hard' });
    c.start();
    const plain = new Combat(id, { seed: 1 });
    plain.start();
    const atk = (x: Combat) => x.intentParts().find((p) => p.kind === 'attack')?.value ?? 0;
    if (atk(plain) > 0) expect(atk(c)).toBe(tierDmg(atk(plain), 'hard'));
  });

  it('Nightmare hits big moves at Hard values, small ones stay at 2x', () => {
    const c = new Combat('cleverdore', { seed: 1, tier: 'nightmare' });
    c.start();
    expect(c.enemyDmg(8)).toBe(tierDmg(8, 'hard'));
    expect(c.enemyDmg(2, 3)).toBe(tierDmg(2, 'hard'));
    expect(c.enemyDmg(3)).toBe(tierDmg(3, 'nightmare'));
    const h = new Combat('cleverdore', { seed: 1, tier: 'hard' });
    h.start();
    expect(h.enemyDmg(8)).toBe(tierDmg(8, 'hard'));
  });

  it('picks the difficulty after the house card, only if unlocked', () => {
    const run = newRun(5, 'willow', 'muggle');
    sortInto(run, 'griffindale');
    toTierPick(run);
    expect(run.screen.kind).toBe('tier');
    expect(chooseTier(run, 'hard')).toBe(false);
    expect(chooseTier(run, 'easy')).toBe(true);
    expect(run.screen.kind).toBe('map');
    expect(runResult(run, true).tier).toBe('easy');
  });

  it('only lets the pairing that won pick the next tier', () => {
    endRun({ ...win, tier: 'easy' }, as('muggle', 'griffindale'));
    const other = newRun(5, 'willow', 'muggle');
    sortInto(other, 'ravencrest');
    toTierPick(other);
    expect(chooseTier(other, 'normal')).toBe(false);
    const same = newRun(5, 'willow', 'muggle');
    sortInto(same, 'griffindale');
    toTierPick(same);
    expect(chooseTier(same, 'normal')).toBe(true);
  });

  it('migrates old saves: wins per pairing kept, won history added, global clears open no pairing', () => {
    const m = migrateMeta({
      cleared: { easy: true, normal: true, hard: true },
      wins: { 'muggle:griffindale': ['easy', 'normal'] },
      history: [
        { at: 2, won: true, floors: 41, fights: 19, recipes: 0, coin: 0, origin: 'pure_blood', house: 'slytherwyn', tier: 'hard', relics: [], deck: 5 },
        { at: 1, won: false, floors: 9, fights: 3, recipes: 0, coin: 0, origin: 'muggle', house: 'ravencrest', tier: 'normal', relics: [], deck: 5 },
        { at: 0, won: true, floors: 41, fights: 19, recipes: 0, coin: 0, relics: [], deck: 5 },
      ],
    });
    expect(m.wins).toEqual({ 'muggle:griffindale': ['easy', 'normal'], 'pure_blood:slytherwyn': ['hard'] });
    expect(topTier('muggle', 'griffindale', m)).toBe('hard');
    expect(tierUnlocked('nightmare', 'pure_blood', 'slytherwyn', m)).toBe(true);
    expect(tierUnlocked('normal', 'pure_blood', 'slytherwyn', m)).toBe(true);
    expect(topTier('muggle', 'ravencrest', m)).toBe('easy');
    expect(topTier('stormborn', 'huffleball', m)).toBe('easy');
    // the global clears stay for wand unlocks
    expect(m.cleared).toEqual({ easy: true, normal: true, hard: true });
  });

  it('moves an old Extreme clear to Nightmare', () => {
    const m = migrateMeta({ cleared: { normal: true, extreme: true } as never });
    expect(m.cleared).toEqual({ normal: true, nightmare: true });
    expect(m.wins).toEqual({});
  });
});

describe('origins and achievements', () => {
  it('applies the origin HP, relic and portrait', () => {
    const mug = newRun(3, 'willow', 'muggle', 'muggle_2');
    expect(mug.maxHp).toBe(11);
    expect(mug.relics).toContain('lucky_charm');
    expect(mug.face).toBe('muggle_2');
    const pure = newRun(3, 'willow', 'pure_blood');
    expect(pure.maxHp).toBe(9);
    expect(pure.relics).toContain('wing_dust_pouch');
    expect(ORIGINS.pure_blood.faces).toContain(pure.face);
  });

  it('Pure blood starts each fight with 4 cards; Wing-dust Pouch makes the first spell cheaper', () => {
    const deck = ['sp_inferno', 'sp_inferno', 'sp_inferno', 'sp_inferno', 'sp_inferno', 'sp_inferno'];
    const c = new Combat('grumpy_muffin', { seed: 2, deck, origin: 'pure_blood', relics: ['wing_dust_pouch'] });
    c.start();
    expect(c.hand.length).toBe(4);
    const cost = c.hand[0].def.cost;
    if (cost > 0) {
      expect(c.costOf(c.hand[0])).toBe(cost - 1);
      c.play(c.hand[0].uid);
      expect(c.costOf(c.hand[0])).toBe(cost);
    }
  });

  it('records wins by origin, house and tier', () => {
    endRun({ ...win, tier: 'easy' }, { at: 1, house: 'ravencrest', origin: 'muggle', relics: [], deck: 5 });
    endRun({ ...win, tier: 'easy', won: false }, { at: 2, house: 'griffindale', origin: 'muggle', relics: [], deck: 5 });
    expect(meta().wins).toEqual({ 'muggle:ravencrest': ['easy'] });
    expect(meta().history[1]).toMatchObject({ origin: 'muggle', tier: 'easy' });
  });
});
