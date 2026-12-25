import { beforeEach, describe, expect, it } from 'vitest';
import { ENEMIES, HOUSES, ORIGINS } from '../src/game/data';
import { Combat } from '../src/game/engine';
import { TIER_ORDER, endRun, meta, migrateMeta, resetMeta, updateMeta, type RunRecord } from '../src/game/meta';
import { CORRUPTED, CORRUPTED_LEVELS, PORTAL, corruptedMult, corruptedName, cellsCleared, cellsTotal, corruptedOpen, doorArt, dueScene, portalDamage, strikePortal } from '../src/game/portal';
import { HOUSE_IDS, afterFight, corruptedBoxes, ensureStory, portalBoxes, sceneBoxes, type SceneKey } from '../src/game/story';

const MIN = 60000;

describe('Portal damage', () => {
  it('is the biggest hit x difficulty, whatever the run time', () => {
    expect(portalDamage(20, 'easy').dmg).toBe(10);
    expect(portalDamage(10, 'normal').dmg).toBe(10);
    expect(portalDamage(20, 'hard').dmg).toBe(30);
    expect(portalDamage(40, 'nightmare')).toEqual({ hit: 40, tierMult: 2, dmg: 80 });
    expect(PORTAL.hp).toBe(500);
  });

  it('counts wins from before the Portal at the stand-in biggest hit', () => {
    const old = (won: boolean, tier: RunRecord['tier'], time?: number): RunRecord => ({ at: 1, won, floors: 40, fights: 20, recipes: 0, coin: 100, relics: [], deck: 10, tier, time });
    const m = migrateMeta({ history: [old(true, 'normal'), old(true, 'nightmare', 12 * MIN), old(false, 'hard')] });
    const hit = PORTAL.old_win_hit;
    expect(m.portal.hp).toBe(PORTAL.hp - hit - hit * 2);
    expect(m.portal.hints).toEqual([]);
    // a saved Portal at today's full HP is kept as it is
    expect(migrateMeta({ portal: { hp: 434, max: PORTAL.hp, hints: ['first'], broken: false, intro: false, corruptedWins: 0 } }).portal.hp).toBe(434);
  });

  it('keeps the damage already dealt when the full HP changed from 10,000', () => {
    const save = (hp: number) => migrateMeta({ portal: { hp, hints: ['first'], broken: false, intro: false, corruptedWins: 0 } }).portal;
    // 10,000-HP saves (no max): 9,800 left = 200 dealt -> 300 of 500
    expect(save(9800)).toMatchObject({ hp: 300, max: 500 });
    // more than 500 already dealt -> 1 HP left, so the next win breaks it with its scene
    expect(save(9000).hp).toBe(1);
    expect(save(1234).hp).toBe(1);
    expect(save(0).hp).toBe(0);
    expect(save(10000).hp).toBe(500);
  });

  it('keeps the damage already dealt when the full HP changed from 5,000', () => {
    const save = (hp: number) => migrateMeta({ portal: { hp, max: 5000, hints: ['first'], broken: false, intro: false, corruptedWins: 0 } }).portal;
    expect(save(4700)).toMatchObject({ hp: 200, max: 500 });
    expect(save(3000).hp).toBe(1);
    expect(save(5000).hp).toBe(500);
  });

  it('keeps the damage already dealt when the full HP changed from 2,000', () => {
    const save = (hp: number) => migrateMeta({ portal: { hp, max: 2000, hints: ['first'], broken: false, intro: false, corruptedWins: 0 } }).portal;
    expect(save(1700)).toMatchObject({ hp: 200, max: 500 });
    expect(save(1000).hp).toBe(1);
    expect(save(2000).hp).toBe(500);
  });

  it('keeps the damage already dealt when the full HP changed from 1,000, and a broken Door stays broken', () => {
    const save = (hp: number, broken = false) => migrateMeta({ portal: { hp, max: 1000, hints: ['first'], broken, intro: false, corruptedWins: 0 } }).portal;
    expect(save(900)).toMatchObject({ hp: 400, max: 500 });
    expect(save(300).hp).toBe(1);
    expect(save(0, true).hp).toBe(0);
  });
});

describe('Portal strikes and hints', () => {
  // the Door is open once Nightmare is won
  beforeEach(() => {
    resetMeta();
    updateMeta((m) => ({ ...m, cleared: { nightmare: true } }));
  });

  it('is locked until a Nightmare win: earlier wins, and the one that opens it, do not hit it', () => {
    resetMeta();
    updateMeta((m) => ({ ...m, cleared: { easy: true, normal: true, hard: true } }));
    expect(strikePortal({ maxHit: 50, tier: 'hard' })).toBeUndefined();
    expect(strikePortal({ maxHit: 50, tier: 'nightmare' })).toBeUndefined();
    endRun({ floors: 40, fights: 20, elites: 3, recipes: 0, won: true, tier: 'nightmare' });
    expect(meta().portal.hp).toBe(500);
    expect(strikePortal({ maxHit: 50, tier: 'nightmare' })).toMatchObject({ dmg: 100, after: 400 });
  });

  it('a win cracks it once and plays the first crack', () => {
    const run = { maxHit: 25, tier: 'normal' as const };
    const s = strikePortal(run)!;
    expect(s).toMatchObject({ hit: 25, dmg: 25, before: 500, after: 475, scene: 'first' });
    // the same run never strikes twice
    expect(strikePortal(run)).toBe(s);
    expect(meta().portal.hp).toBe(475);
    // the next small win plays nothing new
    expect(strikePortal({ maxHit: 10, tier: 'normal' })!.scene).toBeUndefined();
  });

  it('a Draft win strikes it too, counted as Normal', () => {
    const s = strikePortal({ maxHit: 30, tier: 'nightmare', daily: '2026-12-21' })!;
    expect(s).toMatchObject({ hit: 30, tierMult: 1, dmg: 30, before: 500, after: 470 });
    expect(meta().portal.hp).toBe(470);
  });

  it('only the newest milestone crossed plays, and 0 breaks the Door', () => {
    updateMeta((m) => ({ ...m, portal: { ...m.portal, hp: 400, hints: ['first'] } }));
    // 400 -> 100 passes 75, 50 and 25: only 25 plays, the older ones are skipped
    expect(strikePortal({ maxHit: 150, tier: 'nightmare' })!.scene).toBe('25');
    expect(meta().portal.hints).toEqual(expect.arrayContaining(['75', '50', '25']));
    expect(strikePortal({ maxHit: 55, tier: 'normal' })!.scene).toBe('10');
    const last = strikePortal({ maxHit: 5000, tier: 'normal' })!;
    expect(last).toMatchObject({ after: 0, scene: 'door_break' });
    expect(meta().portal.broken).toBe(true);
    // after the break, wins play nothing more
    expect(strikePortal({ maxHit: 5, tier: 'normal' })!.scene).toBeUndefined();
    expect(doorArt(0)).toBe('open');
  });

  it('a save already past milestones plays the newest one after the next win', () => {
    expect(dueScene({ hp: 200, hints: [], broken: false, intro: false, corruptedWins: 0 }).scene).toBe('50');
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
    // Corrupted II / III pay COIN x their level too
    const c3 = endRun({ ...r, corrupted: true, corruptedLevel: 3 });
    expect(c3).toBe(Math.round((a / 2) * CORRUPTED.coin * corruptedMult(3)));
  });

  it('has three Corrupted levels: x1, x1.2, x1.5', () => {
    expect(CORRUPTED_LEVELS).toBe(3);
    expect([1, 2, 3].map(corruptedMult)).toEqual([1, 1.2, 1.5]);
    expect([undefined, 1, 2, 3, 9].map(corruptedName)).toEqual(['Corrupted', 'Corrupted', 'Corrupted II', 'Corrupted III', 'Corrupted III']);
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
    // Corrupted keeps the full 2x Nightmare base (the Nightmare-to-Hard nerf on big hits doesn't apply)
    const nmHit = 2 * Number(ENEMIES.cleverdore.pattern[0].ops[0].amount);
    expect(atk(clev)).toBe(Math.round(nmHit * CORRUPTED.boss_dmg));
    // Corrupted II / III: every boost x the level
    const clev3 = new Combat('cleverdore', { tier: 'nightmare', corrupted: true, corruptedLevel: 3 });
    expect(clev3.enemy.maxHp).toBe(Math.round(ENEMIES.cleverdore.hp * 2 * CORRUPTED.boss_hp * 1.5));
    expect(atk(clev3)).toBe(Math.round(nmHit * CORRUPTED.boss_dmg * 1.5));
    const bob2 = new Combat('bobby', { tier: 'nightmare', corrupted: true, corruptedLevel: 2 });
    expect(bob2.enemy.maxHp).toBe(Math.round(ENEMIES.bobby.hp * 2 * CORRUPTED.hp * 1.2));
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
