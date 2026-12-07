/**
 * Battle relic column layout: how many relic icons fit between the enemy bar
 * and the hand, and whether the last slot becomes a "+N" button for the rest.
 * Pure, so it can be unit tested without Pixi.
 */
export function relicColumn(count: number, top: number, bottom: number, gap: number): { slots: number; shown: number; more: number } {
  const slots = Math.max(2, Math.floor((bottom - top) / gap) + 1);
  const shown = count > slots ? slots - 1 : count;
  return { slots, shown, more: count - shown };
}
