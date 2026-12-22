// Balance simulator for elites and bosses (not part of the normal test run).
// A simple bot plays the starting deck (plus any EXTRA cards) 400 times per house.
// Run: SIM=1 [NORMALS=1] TIERS=easy,normal EXTRA=sp_sunflare,sp_tidal_wall npx vitest run tests/balance.sim.test.ts --silent=false
// TITLE=archmage (a milestone title id) plays with that title's passive.
// FAMILIAR=teacup_dragon plays with that familiar. FAMILIAR=all compares every
// familiar (and none) on the Year 1 elites and Bobby, 100 fights per house each.
// FAMSTAGE=1|2 plays the familiar at its PRO or MAX evolution.
// CORRUPTED=1 plays Corrupted mode (use TIERS=nightmare). HP=30 starts the player with that max HP.
// The deck is the real run start (Khen 2026-12-21): house card + the 5 origin cards, cycling all
// 8 origins x 3 portraits by seed (origin HP and passives, no starting relic). ORIGIN=muggle fixes
// the origin; BASICS=1 plays the old Basic Attack, Zap, 2 Ward + house card instead.
// TRAIL=1 makes the bot chase the Rune Trail: among cards of about equal worth it plays the rune already on it.
import { it } from 'vitest';
const ENV: Record<string, string | undefined> = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env;
import { Combat } from '../src/game/engine';
import { trailRune } from '../src/game/trail';
import { CONFIG, ENEMIES, FAMILIARS, ORIGINS, ORIGIN_ORDER, originStartCards } from '../src/game/data';

// NORMALS=1 runs every normal enemy instead (Year order); IDS=a,b runs just those.
const BOSSES = ['head_chef_golem', 'cake_of_many_tiers', 'bobby', 'grey_lady_of_the_stacks', 'animated_armor', 'rick', 'moonhowl_wolf', 'thornqueen_spider', 'acro', 'cleverdore'];
const NORMALS = Object.keys(ENEMIES).filter((id) => ENEMIES[id].tier === 'normal').sort((a, b) => ENEMIES[a].act - ENEMIES[b].act);
const IDS = ENV.IDS ? ENV.IDS.split(',') : ENV.NORMALS ? NORMALS : BOSSES;
const HOUSES = ['griffindale', 'ravencrest', 'huffleball', 'slytherwyn'];
const extra = (ENV.EXTRA ?? '').split(',').filter(Boolean);
const title = ENV.TITLE || undefined;
const familiarEnv = ENV.FAMILIAR || undefined;
const famStage = (Number(ENV.FAMSTAGE) || 0) as 0 | 1 | 2;

/** Answers a waiting Foresight (keep all) or Perfect Recall (the first cards). */
function answer(c: Combat): void {
  if (c.peek) c.foresightPick([]);
  if (c.choose) c.recallPick(c.choose.uids);
}

function fight(id: string, house: string, seed: number, tier: 'easy' | 'normal' | 'hard' | 'nightmare', familiar = familiarEnv === 'all' ? undefined : familiarEnv) {
  const k = Math.floor(seed / 7919);
  const origin = ENV.BASICS ? undefined : ENV.ORIGIN ?? ORIGIN_ORDER[k % ORIGIN_ORDER.length];
  const o = origin ? ORIGINS[origin] : undefined;
  const face = o ? o.faces[Math.floor(k / ORIGIN_ORDER.length) % o.faces.length] : undefined;
  const start = o ? originStartCards(origin, face) : [...CONFIG.starting_deck];
  const deck = [...start, CONFIG.house_starters[house], ...extra];
  const hp = Number(ENV.HP) || (o ? Math.max(1, CONFIG.start_hp + o.max_hp) : undefined);
  const c = new Combat(id, { seed, deck, house, tier, title, origin, familiar, familiarStage: famStage, corrupted: !!ENV.CORRUPTED, playerHp: hp, playerMaxHp: hp });
  c.start();
  let turns = 0;
  while (!c.over && turns < 60) {
    answer(c);
    let played = true;
    while (played && !c.over) {
      played = false;
      answer(c);
      const order = [...c.hand].filter((h) => c.canPlay(h)).sort((a, b) => score(b) - score(a));
      if (order.length) { c.play(order[0].uid); played = true; }
    }
    answer(c);
    c.endTurn();
    turns++;
  }
  return { win: c.won, hp: c.player.hp, maxHp: c.player.maxHp, turns };
  function score(h: (typeof c.hand)[number]) {
    const e = h.def.effects;
    let s = 0;
    if (ENV.SMART) {
      // SMART=1: block while the coming attack would get through, else hit
      const incoming = c.intentParts().filter((p) => p.kind === 'attack').reduce((n, p) => n + (p.value ?? 0) * (p.times ?? 1), 0);
      const need = incoming - c.player.block;
      const blocks = e.some((o) => o.op === 'block' || o.op === 'armor' || (o.op === 'gain' && (o as { status?: string }).status === 'evade'));
      if (need > 0 && blocks) s += 30;
      if (e.some((o) => o.op === 'heal') && c.player.hp < c.player.maxHp / 2) s += 20;
    }
    if (e.some((o) => o.op === 'cleanse') && Object.keys(c.player.status).some((k) => ['poison', 'bleed', 'burn'].includes(k))) s += 50;
    if (e.some((o) => o.op === 'damage' || o.op === 'apply')) s += 10;
    if (e.some((o) => o.op === 'block')) s += 5;
    // the rune most on the trail, or (first card) the one most in hand
    if (ENV.TRAIL) {
      const r = trailRune(h.def);
      const seen = c.trail.player.length ? c.trail.player : c.hand.map((x) => trailRune(x.def));
      s += 4 * seen.filter((x) => x === r).length;
    }
    return s - h.def.cost;
  }
}

it.skipIf(!ENV.SIM)('balance sim', () => {
  if (familiarEnv === 'all') {
    const y1 = ['head_chef_golem', 'cake_of_many_tiers', 'bobby'];
    console.log(`\n== familiars (stage ${famStage}), normal, Year 1 elites and Bobby (win %, starting deck)`);
    console.log(`${'familiar'.padEnd(20)} ${y1.map((x) => x.slice(0, 12).padStart(13)).join('')}`);
    for (const f of [undefined, ...FAMILIARS.map((x) => x.id)]) {
      const cells = y1.map((id) => {
        let w = 0, n = 0;
        for (const h of HOUSES) for (let s = 0; s < 100; s++) {
          n++;
          if (fight(id, h, s * 7919 + 13, 'normal', f).win) w++;
        }
        return `${Math.round((100 * w) / n)}%`.padStart(13);
      });
      console.log(`${(f ?? '(none)').padEnd(20)} ${cells.join('')}`);
    }
    return;
  }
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
          if (r.win) { w++; hw++; lost += r.maxHp - r.hp; }
        }
        row.push(`${h.slice(0, 4)} ${Math.round(hw / 4)}%`);
      }
      console.log(`${id.padEnd(24)} win ${String(Math.round((100 * w) / n)).padStart(3)}%  hp lost on win ${(lost / Math.max(1, w)).toFixed(1)}  turns ${(t / n).toFixed(1)}  | ${row.join('  ')}`);
    }
  }
}, 600000);
