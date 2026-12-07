// Balance simulator for elites and bosses (not part of the normal test run).
// A simple bot plays the starting deck (plus any EXTRA cards) 400 times per house.
// Run: SIM=1 TIERS=easy,normal EXTRA=sp_sunflare,sp_tidal_wall npx vitest run tests/balance.sim.test.ts --silent=false
// TITLE=archmage (a milestone title id) plays with that title's passive.
import { it } from 'vitest';
const ENV: Record<string, string | undefined> = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env;
import { Combat } from '../src/game/engine';
import { CONFIG } from '../src/game/data';

const IDS = ['head_chef_golem', 'cake_of_many_tiers', 'bobby', 'grey_lady_of_the_stacks', 'animated_armor', 'rick', 'moonhowl_wolf', 'thornqueen_spider', 'acro', 'cleverdore'];
const HOUSES = ['griffindale', 'ravencrest', 'huffleball', 'slytherwyn'];
const extra = (ENV.EXTRA ?? '').split(',').filter(Boolean);
const title = ENV.TITLE || undefined;

function fight(id: string, house: string, seed: number, tier: 'easy' | 'normal' | 'hard' | 'nightmare') {
  const deck = [...CONFIG.starting_deck, CONFIG.house_starters[house], ...extra];
  const c = new Combat(id, { seed, deck, house, tier, title });
  c.start();
  let turns = 0;
  while (!c.over && turns < 60) {
    if (c.peek) c.foresightPick([]);
    let played = true;
    while (played && !c.over) {
      played = false;
      if (c.peek) c.foresightPick([]);
      const order = [...c.hand].filter((h) => c.canPlay(h)).sort((a, b) => score(b) - score(a));
      if (order.length) { c.play(order[0].uid); played = true; }
    }
    if (c.peek) c.foresightPick([]);
    c.endTurn();
    turns++;
  }
  return { win: c.won, hp: c.player.hp, turns };
  function score(h: (typeof c.hand)[number]) {
    const e = h.def.effects;
    let s = 0;
    if (e.some((o) => o.op === 'cleanse') && Object.keys(c.player.status).some((k) => ['poison', 'bleed', 'burn'].includes(k))) s += 50;
    if (e.some((o) => o.op === 'damage' || o.op === 'apply')) s += 10;
    if (e.some((o) => o.op === 'block')) s += 5;
    return s - h.def.cost;
  }
}

it.skipIf(!ENV.SIM)('balance sim', () => {
  for (const tier of (ENV.TIERS ?? 'normal').split(',') as ('easy' | 'normal' | 'hard' | 'nightmare')[]) {
    console.log(`\n== ${tier} ${extra.length ? '+ ' + extra.join(',') : ''}${title ? ' title ' + title : ''}`);
    for (const id of IDS) {
      const row: string[] = [];
      let w = 0, n = 0, lost = 0, t = 0;
      for (const h of HOUSES) {
        let hw = 0;
        for (let s = 0; s < 400; s++) {
          const r = fight(id, h, s * 7919 + 13, tier);
          n++; t += r.turns;
          if (r.win) { w++; hw++; lost += CONFIG.start_hp - r.hp; }
        }
        row.push(`${h.slice(0, 4)} ${Math.round(hw / 4)}%`);
      }
      console.log(`${id.padEnd(24)} win ${String(Math.round((100 * w) / n)).padStart(3)}%  hp lost on win ${(lost / Math.max(1, w)).toFixed(1)}  turns ${(t / n).toFixed(1)}  | ${row.join('  ')}`);
    }
  }
}, 600000);
