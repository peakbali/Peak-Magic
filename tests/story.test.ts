import { describe, expect, it } from 'vitest';
import { ENEMIES, ORIGINS } from '../src/game/data';
import { ACTS } from '../src/game/run';
import { HOUSE_IDS, STORY, afterFight, pickStory, sceneBoxes, type SceneKey } from '../src/game/story';

const SCENES: SceneKey[] = ['year1', 'year2', 'year3', 'finale_before', 'finale_after'];
const players = Object.entries(ORIGINS).flatMap(([origin, o]) => o.faces.flatMap((face) => HOUSE_IDS.map((house) => ({ origin, face, house }))));

describe('story layer', () => {
  it('every portrait has a story role and every slot names real portraits', () => {
    const faces = Object.values(ORIGINS).flatMap((o) => o.faces);
    const cast = new Set(STORY.storylines.flatMap((s) => Object.values(s.slots).flat()));
    for (const f of faces) expect(cast.has(f), f).toBe(true);
    for (const f of cast) expect(faces.includes(f), f).toBe(true);
    for (const f of faces) expect(STORY.characters[f]?.quips.hello, f).toBeTruthy();
  });

  it('scenes fill every token for every origin, portrait and house, at 4-8 boxes', () => {
    for (const s of STORY.storylines) {
      for (const p of players) {
        // this storyline, cast from its own slots (never the player's face)
        const cast = Object.fromEntries(Object.entries(s.slots).map(([k, v]) => [k, v.find((f) => f !== p.face)!]));
        const story = { id: s.id, cast, others: HOUSE_IDS.filter((h) => h !== p.house), seen: [] };
        for (const key of SCENES) {
          const boxes = sceneBoxes(story, key, p);
          expect(boxes.length, `${s.id}.${key}`).toBeGreaterThanOrEqual(4);
          expect(boxes.length, `${s.id}.${key}`).toBeLessThanOrEqual(8);
          for (const b of boxes) {
            expect(b.text, `${s.id}.${key}`).not.toMatch(/[{}]/);
            expect(b.text.length).toBeGreaterThan(1);
            if (b.kind === 'cast') expect(b.face).not.toBe(p.face);
          }
        }
      }
    }
  });

  it('never casts the player, never repeats a face, never repeats the last storyline', () => {
    for (let seed = 1; seed < 300; seed++) {
      const p = players[seed % players.length];
      const last = STORY.storylines[seed % STORY.storylines.length].id;
      const st = pickStory(seed, p, last);
      expect(st.id).not.toBe(last);
      const faces = Object.values(st.cast);
      expect(faces).not.toContain(p.face);
      expect(new Set(faces).size).toBe(faces.length);
      expect(st.others).toHaveLength(3);
      expect(st.others).not.toContain(p.house);
    }
  });

  it('origins with an affinity get their storyline more often', () => {
    const count = (origin: string, id: string): number => {
      let n = 0;
      for (let seed = 1; seed <= 2000; seed++) if (pickStory(seed, { origin, face: ORIGINS[origin].faces[0], house: 'ravencrest' }).id === id) n++;
      return n;
    };
    expect(count('starfallen', 'star')).toBeGreaterThan(count('muggle', 'star') * 1.4);
    expect(count('gravewatch', 'ghosts')).toBeGreaterThan(count('muggle', 'ghosts') * 1.4);
  });

  it('every elite and Year boss has after-fight lines', () => {
    const p = players[0];
    for (const a of [1, 2, 3]) {
      for (const id of [...ACTS[a].elites, ACTS[a].boss]) {
        expect(afterFight(id, ENEMIES[id].name, undefined, p, 3).length, id).toBeGreaterThan(0);
        for (const s of STORY.storylines) {
          const boxes = afterFight(id, ENEMIES[id].name, { ...pickStory(1, p), id: s.id }, p, 3);
          expect(boxes.length, `${s.id} ${id}`).toBeGreaterThan(0);
          expect(boxes.length).toBeLessThanOrEqual(3);
        }
      }
    }
  });

  it('picking a story leaves the run seed and nothing else to chance', () => {
    const a = pickStory(42, players[5]);
    const b = pickStory(42, players[5]);
    expect(a).toEqual(b);
  });
});
