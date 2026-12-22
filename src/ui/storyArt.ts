// Per-storyline paintings (Khen 2026-12-22): each storyline has its own Year
// bosses, battle backgrounds and maps. data/story_art.json lists what exists
// (written by tools/art/import_story_art.py); anything else, like all of The
// Stolen Crests, keeps the original painting.
import names from '../../data/story_art.json';

const HAVE = new Set<string>(names as string[]);

/** `bobby` -> `bobby_star` when that storyline painted the enemy, else the id itself. */
export function storyEnemy(id: string, story?: string): string {
  return story && HAVE.has(`enemy_${id}_${story}`) ? `${id}_${story}` : id;
}

/** The changed faces an enemy painting has: `_angry` (half HP or the first phase), `_angry2` (the second phase). */
export function enemyFaces(art: string): string[] {
  return ['_angry', '_angry2'].map((v) => art + v).filter((n) => HAVE.has(`enemy_${n}`));
}

/** Whether a painting belongs to a storyline (these carry their own colours). */
export function isStoryArt(name: string): boolean {
  return HAVE.has(name);
}

/**
 * Puts the storyline's paintings for this year in front of the originals in a
 * background list. A boss without a storyline arena fights in the storyline's
 * hall. Other years' storyline paintings are never used as a stand-in.
 */
export function storyBg(chain: string[], act: number, story?: string): string[] {
  if (!story) return chain;
  const year = act >= 4 ? 'finale' : `act${act}`;
  const out: string[] = [];
  const add = (n: string): void => {
    if (!out.includes(n)) out.push(n);
  };
  for (const n of chain) {
    const own = `${n}_${story}`;
    const hall = `bg_${year}_${story}`;
    if (n.endsWith(year) && HAVE.has(own)) add(own);
    else if (n === `bg_boss_${year}` && HAVE.has(hall)) add(hall);
    add(n);
  }
  return out;
}
