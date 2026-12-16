import { beforeEach, describe, expect, it } from 'vitest';
import { ENEMIES, HOUSES, ORIGINS } from '../src/game/data';
import { Combat } from '../src/game/engine';
import { TIER_ORDER, endRun, meta, migrateMeta, resetMeta, updateMeta, type RunRecord } from '../src/game/meta';
import { CORRUPTED, PORTAL, cellsCleared, cellsTotal, corruptedOpen, doorArt, dueScene, portalDamage, strikePortal, timeMult } from '../src/game/portal';
import { HOUSE_IDS, afterFight, corruptedBoxes, ensureStory, portalBoxes, sceneBoxes, type SceneKey } from '../src/game/story';

const MIN = 60000;

describe('Portal damage', () => {
  it('follows Khen\'s time and difficulty multipliers', () => {
    // Khen's example: Normal, 24 minutes, biggest hit 10 = 10
    expect(portalDamage(10, 'normal', 24 * MIN).dmg).toBe(10);
    expect(timeMult(14.9 * MIN)).toBe(3);
    expect(timeMult(15 * MIN)).toBe(2.5);
    expect(timeMult(17 * MIN)).toBe(2.5);
    expect(timeMult(19 * MIN)).toBe(2);
    expect(timeMult(22 * MIN)).toBe(1.5);
    expect(timeMult(24 * MIN)).toBe(1);
    expect(timeMult(29 * MIN)).toBe(0.8);
    expect(timeMult(30 * MIN)).toBe(0.5);
    expect(timeMult(undefined)).toBe(1);
    expect(portalDamage(20, 'easy', 40 * MIN).dmg).toBe(5);
    expect(portalDamage(40, 'nightmare', 10 * MIN)).toMatchObject({ dmg: 240, timeMult: 3, tierMult: 2 });
    expect(PORTAL.hp).toBe(5000);
  });

  it('counts wins from before the Portal at the stand-in biggest hit', () => {
    const old = (won: boolean, tier: RunRecord['tier'], time?: number): RunRecord => ({ at: 1, won, floors: 40, fights: 20, recipes: 0, coin: 100, relics: [], deck: 10, tier, time });
    const m = migrateMeta({ history: [old(true, 'normal'), old(true, 'nightmare', 12 * MIN), old(false, 'hard')] });
    const hit = PORTAL.old_win_hit;
    expect(m.portal.hp).toBe(PORTAL.hp - hit - hit * 3 * 2);
    expect(m.portal.hints).toEqual([]);
    // a saved Portal at today's full HP is kept as it is
    expect(migrateMeta({ portal: { hp: 1234, max: PORTAL.hp, hints: ['first'], broken: false, intro: false, corruptedWins: 0 } }).portal.hp).toBe(1234);
  });

  it('keeps the damage already dealt when the full HP changed from 10,000', () => {
    const save = (hp: number) => migrateMeta({ portal: { hp, hints: ['first'], broken: false, intro: false, corruptedWins: 0 } }).portal;
    // 10,000-HP saves (no max): 9,000 left = 1,000 dealt -> 4,000 of 5,000
    expect(save(9000)).toMatchObject({ hp: 4000, max: 5000 });
    // more than 5,000 already dealt -> the Door is at 0
    expect(save(4000).hp).toBe(0);
    expect(save(1234).hp).toBe(0);
    expect(save(10000).hp).toBe(5000);
  });
});

describe('Portal strikes and hints', () => {
  beforeEach(() => resetMeta());

  it('a win cracks it once and plays the first crack', () => {
    const run = { maxHit: 25, tier: 'normal' as const, time: 24 * MIN };
    const s = strikePortal(run)!;
    expect(s).toMatchObject({ hit: 25, dmg: 25, before: 5000, after: 4975, scene: 'first' });
    // the same run never strikes twice
    expect(strikePortal(run)).toBe(s);
    expect(meta().portal.hp).toBe(4975);
    // the next small win plays nothing new
    expect(strikePortal({ maxHit: 10, tier: 'normal', time: 24 * MIN })!.scene).toBeUndefined();
  });

  it('only the newest milestone crossed plays, and 0 breaks the Door', () => {
    updateMeta((m) => ({ ...m, portal: { ...m.portal, hp: 4000, hints: ['first'] } }));
    // 4000 -> 1000 passes 75, 50 and 25: only 25 plays, the older ones are skipped
    expect(strikePortal({ maxHit: 3000, tier: 'nightmare', time: 40 * MIN })!.scene).toBe('25');
    expect(meta().portal.hints).toEqual(expect.arrayContaining(['75', '50', '25']));
    expect(strikePortal({ maxHit: 550, tier: 'normal', time: 24 * MIN })!.scene).toBe('10');
    const last = strikePortal({ maxHit: 5000, tier: 'normal', time: 24 * MIN })!;
    expect(last).toMatchObject({ after: 0, scene: 'door_break' });
    expect(meta().portal.broken).toBe(true);
    // after the break, wins play nothing more
    expect(strikePortal({ maxHit: 5, tier: 'normal', time: 24 * MIN })!.scene).toBeUndefined();
    expect(doorArt(0)).toBe('open');
  });

  it('a save already past milestones plays the newest one after the next win', () => {
    expect(dueScene({ hp: 2000, hints: [], broken: false, intro: false, corruptedWins: 0 }).scene).toBe('50');
  });

  it('Corrupted runs leave the Portal alone; Corrupted needs the Door broken and all 128 cells', () => {
    expect(strikePortal({ maxHit: 999, corrupted: true })).toBeUndefined();
    expect(cellsTotal()).toBe(128);
    expect(corruptedOpen()).toBe(false);
    updateMeta((m) => ({ ...m, portal: { ...m.portal, hp: 0 } }));
    expect(corruptedOpen()).toBe(false);
    const wins = Object.fromEntries(Object.keys(ORIGINS).flatMap((o) => Object.keys(HOUSES).map((h) => [`${o}:${h}`, [...TIER_ORDER]])));
    updateMeta((m) => ({ ...m, wins: { ...wins, 'muggle:griffindale': ['easy'] } }));
    expect(cellsCleared()).toBe(125);
    expect(corruptedOpen()).toBe(false);
    updateMeta((m) => ({ ...m, wins }));
    expect(corruptedOpen()).toBe(true);
  });

  it('Corrupted wins pay more COIN and are counted', () => {
    const r = { floors: 40, fights: 20, elites: 4, recipes: 0, won: true, tier: 'nightmare' as const };
    const a = endRun(r);
    const b = endRun({ ...r, corrupted: true });
    expect(b).toBe(Math.round((a / 2) * CORRUPTED.coin));
    expect(meta().portal.corruptedWins).toBe(1);
  });
});

describe('Combat for the Portal and Corrupted', () => {
  it('keeps the biggest single hit dealt', () => {
    const c = new Combat('bobby', { seed: 3, deck: ['000', '001', '002', '002'] });
    c.start();
    for (let t = 0; t < 4 && !c.over; t++) {
      for (const h of [...c.hand]) if (c.canPlay(h)) c.play(h.uid);
      c.endTurn();
    }
    expect(c.maxHit).toBeGreaterThan(0);
  });

  it('scales foes on top of Nightmare (Cleverdore most)', () => {
    const nm = new Combat('bobby', { tier: 'nightmare' });
    const cor = new Combat('bobby', { tier: 'nightmare', corrupted: true });
    expect(cor.enemy.maxHp).toBe(Math.round(ENEMIES.bobby.hp * 2 * CORRUPTED.hp));
    expect(cor.enemy.maxHp).toBe(nm.enemy.maxHp * CORRUPTED.hp);
    const clev = new Combat('cleverdore', { tier: 'nightmare', corrupted: true });
    expect(clev.enemy.maxHp).toBe(Math.round(ENEMIES.cleverdore.hp * 2 * CORRUPTED.boss_hp));
    // attacks: Nightmare x dmg (capped below the HP boost)
    const atk = (c: Combat): number => c.intentParts(c.pattern()[0]).find((p) => p.kind === 'attack')?.value ?? 0;
    const base = new Combat('cleverdore', { tier: 'nightmare' });
    expect(atk(clev)).toBe(Math.round(atk(base) * CORRUPTED.boss_dmg));
  });
});

describe('Hollow Door story', () => {
  const p = { origin: 'muggle', face: 'muggle_1', house: 'griffindale' };
  const normal = { id: 'exam', cast: { friend: 'muggle_2', rival: 'pure_blood_2', ghostwise: 'gravewatch_1' }, others: HOUSE_IDS.slice(1), seen: [] };

  it('every Portal scene fills its tokens', () => {
    for (const key of ['first', '75', '50', '25', '10', 'door_break']) {
      const boxes = portalBoxes(key, normal, p);
      expect(boxes.length, key).toBeGreaterThanOrEqual(2);
      for (const b of boxes) expect(b.text, key).not.toMatch(/[{}]/);
    }
    const door = portalBoxes('door_break', normal, p);
    expect(door.some((b) => b.kind === 'oneiros')).toBe(true);
    expect(door.some((b) => b.img === 'portal_door_open')).toBe(true);
  });

  it('Corrupted runs follow their own story, cast and monologues', () => {
    const run = { seed: 77, ...p, corrupted: true, story: normal };
    const story = ensureStory(run);
    expect(story.id).toBe('corrupted');
    expect(Object.keys(story.cast).sort()).toEqual(['friend', 'ghostwise', 'seer']);
    expect(Object.values(story.cast)).not.toContain(p.face);
    for (const key of ['year1', 'year2', 'year3', 'finale_before', 'finale_after'] as SceneKey[]) {
      const boxes = sceneBoxes(story, key, p);
      expect(boxes.length, key).toBeGreaterThanOrEqual(4);
      for (const b of boxes) expect(b.text, key).not.toMatch(/[{}]/);
    }
    expect(sceneBoxes(story, 'finale_before', p).some((b) => b.dream && b.name === 'Dreaming Cleverdore')).toBe(true);
    for (const key of ['intro', 'end_seal', 'end_wake', 'end_dawn'] as const) expect(corruptedBoxes(key, story, p).length, key).toBeGreaterThanOrEqual(4);
    // a Corrupted Year boss says its dream line, not the storyline's
    expect(afterFight('bobby', 'Bobby', story, p, 1)[0].text).toMatch(/dragon/);
    expect(afterFight('animated_armor', 'Animated Armor', story, p, 1).length).toBeGreaterThan(0);
  });
});
