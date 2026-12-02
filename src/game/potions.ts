// Potions (Khen, 2026-12-02): single-use, free (no mana, not a card play),
// carried on a belt of 3 slots for one run only. Data in data/potions.json.
// Sources: elite and boss drops (sometimes), the shop (cheap gold) and events.

import potionsJson from '../../data/potions.json';
import configJson from '../../data/config.json';
import type { Op } from './types';

export interface PotionDef {
  id: string;
  name: string;
  rarity: 'common' | 'uncommon' | 'rare';
  /** Drunk by you, or thrown at the enemy (decides the animation and the button word). */
  kind: 'drink' | 'throw';
  /** Liquid colour for the drawn placeholder flask and the splash. */
  color: string;
  /** What the painting should show (art prompts). */
  look: string;
  text: string;
  /** A shorter text for tight rows (falls back to text). */
  short?: string;
  effects: Op[];
}

export const POTIONS: PotionDef[] = potionsJson as unknown as PotionDef[];
export const POTION_BY_ID: Record<string, PotionDef> = Object.fromEntries(POTIONS.map((p) => [p.id, p]));

const cfg = configJson as unknown as {
  potion_slots: number;
  potion_drop: { elite: number; boss: number };
  potion_odds: Record<string, number>;
  shop_potions: number;
  prices: { potion: Record<string, number> };
};

/** Belt size before relics. */
export const BASE_POTION_SLOTS = cfg.potion_slots;
/** Chance (0..100) an elite or a year's boss drops a potion. */
export const POTION_DROP = cfg.potion_drop;
/** How many potions the shop stocks. */
export const SHOP_POTIONS = cfg.shop_potions;

export function potionPrice(id: string): number {
  return cfg.prices.potion[POTION_BY_ID[id]?.rarity ?? 'common'] ?? 20;
}

/** A random potion, weighted by rarity (most are common, Phoenix Tonic is rare). */
export function rollPotion(r: () => number, rarity?: PotionDef['rarity']): string {
  const odds = cfg.potion_odds;
  let pick = rarity;
  if (!pick) {
    const total = Object.values(odds).reduce((a, b) => a + b, 0);
    let x = r() * total;
    for (const [k, w] of Object.entries(odds)) {
      x -= w;
      if (x < 0) {
        pick = k as PotionDef['rarity'];
        break;
      }
    }
  }
  const pool = POTIONS.filter((p) => p.rarity === (pick ?? 'common'));
  const list = pool.length ? pool : POTIONS;
  return list[Math.floor(r() * list.length)].id;
}

/**
 * A potion's effects made stronger by a percentage (Birch Wand: +50%).
 * Every amount is raised and rounded up, so even +1 mana becomes +2.
 */
export function scaledEffects(def: PotionDef, bonusPct: number): Op[] {
  if (!bonusPct) return def.effects;
  const k = 1 + bonusPct / 100;
  return def.effects.map((o) => (typeof o.amount === 'number' ? { ...o, amount: o.op === 'phoenix' ? Math.min(100, Math.ceil(o.amount * k)) : Math.ceil(o.amount * k) } : o));
}
