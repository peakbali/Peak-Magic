// How to play: the (?) Help button in the title screen's top bar. A small
// book of 5 chapters (The Run, Battle, Crafting, Upgrade, Modes): tabs on top,
// swipe left/right or tap the arrows to turn the page. Short rules with the
// game's own icons drawn inline, real map icons for the node legend, a
// tappable icon grid for every status and card word, and Khen's signature on
// the last page. Every number is read from the game's data so it stays true.

import gsap from 'gsap';
import { Container, FederatedPointerEvent, Graphics, Rectangle, Sprite, Text } from 'pixi.js';
import runesJson from '../../../data/runes.json';
import configJson from '../../../data/config.json';
import { MASTERY } from '../../game/mastery';
import { CONFIG, FAMILIARS, GRAND_SPELLS, ORIGINS, RELICS } from '../../game/data';
import { PORTAL, CORRUPTED, CORRUPTED_LEVELS } from '../../game/portalMath';
import { RIVAL } from '../../game/rival';
import { DAILY } from '../../game/daily';
import { SPELL_STEPS, STARTER_STEPS } from '../../game/evolve';
import { FAMILIAR_EVO } from '../../game/familiarEvo';
import { GATHER, RUNES, SPELL_TOTAL } from '../../game/craft';
import { MILESTONES, TIER_COIN } from '../../game/milestones';
import { TIERS, WANDS } from '../../game/meta';
import { POTIONS } from '../../game/potions';
import { FAMILIAR_EVENT_PICKS, OPENING_ROWS, ROWS, ROWS_Y1, SHOP_FAMILIARS, familiarPrice, type NodeKind } from '../../game/run';
import { TRAIL } from '../../game/trail';
import { iconFor } from '../assets';
import { trailChart } from '../trailView';
import { showGloss, glossOpen } from '../gloss';
import { glossary } from '../richText';
import { C, FONT_SIGN, bodyText, headText } from '../theme';
import { mapIcon } from './mapIcons';
import { Ctx, RT, SCREEN_BG, divider, panel } from './kit';
import { PageScreen, ScrollBox, tabRow } from './widgets';

/** Inline icon tokens: {mana}, {hand}, {block}, {coin}... Any status or card word id ({burn}) draws its icon too. */
const ICONS: Record<string, string> = {
  mana: 'hud_mana',
  hand: 'hud_deck',
  block: 'icon_block',
  coin: 'hud_coin',
  heart: 'hud_heart',
  book: 'hud_book',
  relic: 'icon_relic',
  spirit: 'icon_spirit',
};
const GLOSS_ICONS = new Set(['armor', 'bond', 'fury', 'burn', 'poison', 'bleed', 'ritual']);

type Block =
  | { kind: 'head' | 'text' | 'bullet' | 'label'; text: string }
  | { kind: 'node'; node: NodeKind; text: string }
  | { kind: 'icons'; keys: string[] }
  | { kind: 'trail' }
  | { kind: 'sign' };

interface Page {
  tab: string;
  title: string;
  blocks: Block[];
}

/** Statuses and card words shown in the Battle chapter's tap-to-read grids. */
const STATUS_KEYS = ['burn', 'poison', 'bleed', 'cursed', 'weak', 'exposed', 'frail', 'stun', 'paralyze', 'web', 'power', 'fury', 'focus', 'mend', 'armor', 'thorns', 'phoenix', 'evade', 'bond', 'intangible', 'ethereal'];
const WORD_KEYS = ['ready', 'vanish', 'fleeting', 'echo', 'rebound', 'channel', 'foresight', 'ritual', 'first_cast', 'overflow', 'brave', 'together', 'unstable', 'jinx'];

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];

/** The chapter last read, so the book opens where you left it. */
let lastPage = 0;

const b = (text: string): Block => ({ kind: 'bullet', text });
const label = (text: string): Block => ({ kind: 'label', text });
const node = (n: NodeKind, text: string): Block => ({ kind: 'node', node: n, text });

function recipeOf(id: string): Record<string, unknown> {
  return ((runesJson as unknown as { id: string; recipe: Record<string, unknown> }[]).find((r) => r.id === id)?.recipe ?? {}) as Record<string, unknown>;
}

function pages(): Page[] {
  const c = CONFIG;
  const x = configJson as unknown as { boss_bonus_max: number; shop_potions: number; revive_hp_pct: number; potion_slots: number };
  const P = c.prices;
  const ev = c.evolve_cost;
  const gr = c.evolve_grand_runes;
  const T = TIERS;
  const houseRecipe = recipeOf('courage');
  const rareRecipe = recipeOf('time');
  const baseCount = RUNES.filter((r) => r.group === 'base').length;
  const houseCount = RUNES.filter((r) => r.group === 'house').length;
  const rareCount = RUNES.filter((r) => r.group === 'rare').length;
  const baseRecipe = recipeOf('fire');
  const buyOrigins = Object.values(ORIGINS).filter((o) => (o as { price?: number }).price).length;
  const tiers = RIVAL.tiers;
  return [
    {
      tab: 'Run',
      title: 'The Run',
      blocks: [
        { kind: 'head', text: 'Welcome to Peak Magic! Everpeak awaits, so does your destiny.' },
        label('Goal'),
        { kind: 'text', text: 'Survive Years 1, 2 and 3, then beat Cleverdore at Graduation.' },
        label('Start a run'),
        b('Pick an origin and a portrait, then a wand.'),
        b('The Sorting quiz picks your house: you get its house card and house rune. Swap in a house card you bought, if you like.'),
        b("Your deck: your house card and your origin's 3 cards, plus 2 more of your portrait's own card."),
        b(`Pick a difficulty: Easy, Normal, Hard or Nightmare. A win opens the next one for that origin and house. COIN x${T.easy.coin} on Easy up to x${T.nightmare.coin} on Nightmare.`),
        b(`Each origin has its own HP, passive and starting relic. Muggle is free, ${buyOrigins} more are sold in the Store, and Runewright and Starfallen are earned with Nightmare wins.`),
        label('The map'),
        b(`Pick a path one step at a time. Year 1 has ${ROWS_Y1} steps, Years 2 and 3 have ${ROWS}, each ending with a boss. Graduation is a short climb to Cleverdore.`),
        b(`Year 1 opens with ${OPENING_ROWS} steps of gathering and events.`),
        node('fight', 'Battle: gold and materials.'),
        node('elite', 'Elite: a tough foe. Drops a relic, a rare material and sometimes a potion.'),
        node('rest', `Rest: heal ${c.rest_heal_pct}% of max HP, or craft a relic.`),
        node('shop', 'Shop: spend your gold.'),
        node('event', 'Event: a story with choices.'),
        node('gather', 'Gathering: tap fast for materials.'),
        node('familiar', 'Familiar Den: pick a familiar (Year 1).'),
        node('boss', 'Boss: gold, a blessing and 1 of 3 relics.'),
        b(`Blessing: +1 Mana, +1 Draw or +1 Hand Size, each up to ${x.boss_bonus_max} times a run. Each new Year starts at full HP.`),
        label('Shop'),
        b(`${SHOP_FAMILIARS} familiars (${familiarPrice()} gold), materials, House Thread, Hourglass Sand, Starless Shard, Moonsilver, sometimes a rune, the other 3 houses' runes (${P.house_rune} gold) and ${x.shop_potions} potions.`),
        b(`Remove a card: ${P.remove} gold, +${P.remove_step} for every card removed this run.`),
        label('Events'),
        b('Cast a fitting spell from your deck for a better outcome: gold = Very useful, silver = Useful. The spell stays in your deck.'),
        b('Some choices only show for your house or origin.'),
        label('End of a run'),
        b('COIN {coin} for steps climbed, fights, elites, new recipes and a win. Your run time is on the report.'),
        b(`On Android, watch an ad to double your COIN, or once a run to revive at ${x.revive_hp_pct}% HP after you fall.`),
      ],
    },
    {
      tab: 'Battle',
      title: 'Battle',
      blocks: [
        label('Your turn'),
        b(`Start with ${c.start_mana} {mana}, gain +${c.mana_per_turn} {mana} each turn. Unspent {mana} carries over.`),
        b(`First {hand}: ${c.start_hand} cards. Then draw ${c.draw_per_turn} each turn, or up to ${c.draw_when_low} if you hold fewer than ${c.low_hand_threshold}.`),
        b(`Max {hand}: ${c.max_hand} cards. Max ${c.max_plays_per_turn} cards played per turn (Fleeting and Echo's 2nd cast don't count).`),
        b('Drag a card up to cast it, or tap it to zoom in and tap again. Tap any icon to read it.'),
        label('Rune Trail'),
        b(`Every card you play adds its left rune (gold ring) to the trail. Only the latest ${TRAIL.slots} stay.`),
        b('When your turn ends the trail fires, then empties: a pair is small, three of a kind is big, no match does nothing.'),
        b('Cards without runes stand for one too, shown in their corner. Tap the trail in battle for this chart.'),
        { kind: 'trail' },
        label('Defence'),
        b('{block} soaks damage first and is gone at your next turn. {armor} soaks after Block and stays.'),
        b('Poison, Burn and Bleed hit Block and Armor too. Only Ritual HP costs go straight to HP.'),
        label('Enemies'),
        b('Tap the intent to see its next move, its name for its info, and its body for the battle log.'),
        b('Some foes Resist a status (half: half the stacks, or Bleed 1 per stack) or are Prone to one (double: twice the stacks, or Bleed 4 per stack). Tap the tags under their HP bar.'),
        label('Help in battle'),
        b(`Potions: a belt of ${x.potion_slots}. Free to use and not a card play. ${POTIONS.length} kinds, from elites, bosses, shops and events.`),
        b('{relic} Relics sit on the right edge. Tap one to read it.'),
        b('{bond} Bond: the Hearth Spirit hits for half your Bond and gives half as Block at the end of your turn, then Bond drops by 1.'),
        b('Your familiar acts on its own.'),
        label('Statuses'),
        { kind: 'icons', keys: STATUS_KEYS },
        label('Card words'),
        { kind: 'icons', keys: WORD_KEYS },
      ],
    },
    {
      tab: 'Craft',
      title: 'Crafting',
      blocks: [
        label('Materials, runes, spells'),
        b('Get materials from battles, events, gathering and the shop.'),
        b(`${baseCount} base runes: ${baseRecipe.count ?? 3} matching materials make one.`),
        b(`${houseCount} house runes: ${houseRecipe.house_thread ?? 2} House Thread + ${houseRecipe.any_base ?? 1} base material. Other houses' runes come from the shop.`),
        b(`${rareCount} rare runes, Time and Void: ${Object.values(rareRecipe)[0] ?? 2} of their rare material + 1 Moonsilver. Elites drop rare materials and shops sell them.`),
        b(`2 runes make a spell, which joins your deck as a card (${SPELL_TOTAL} spells).`),
        b('The first rune leads: it is the one the card adds to the Rune Trail. Tap the arrows between two runes to swap them.'),
        b(`3 runes can make a Grand Spell (${GRAND_SPELLS.length} to find). A wrong mix is a dud: 2 runes are lost, 1 comes back, and the mix is remembered.`),
        b('A "Once per run" Grand Spell leaves your deck after one cast.'),
        b('Events give clues: a hint (1 rune), a riddle (all 3 traits) or the full recipe. Recipes are also sold in the Store.'),
        label('What you keep'),
        b('Materials, runes and spells reset every run.'),
        b('Every recipe you find stays in your Spellbook forever.'),
        b('Each run has a hidden season: some materials are plentiful, others scarce.'),
        label('Spellbook'),
        b('Tap {book} on the run bar to craft. Craft all makes every rune you can.'),
        label('Gathering'),
        b(`Tap fast for ${GATHER.seconds} seconds. Sparkles count x${GATHER.sparkle}. Half a bar gives +1 material, a full bar +2.`),
        b(`Base haul: ${GATHER.base} in Year 1, ${GATHER.base + 1} in Year 2, ${GATHER.base + 2} in Year 3.`),
      ],
    },
    {
      tab: 'Upgrade',
      title: 'Upgrade',
      blocks: [
        label('Evolution'),
        b(`Each play or event cast is a use. After ${SPELL_STEPS.join(', ')} uses (house cards ${STARTER_STEPS.join(', ')}) a card is ready to evolve.`),
        b(`Evolving costs gold: Lv 2 ${ev['2']}, Lv 3 ${ev['3']}, Lv 4 ${ev['4']}. At Lv 3 pick Power or Flow.`),
        b(`Grand Spells also spend runes from their recipe: Lv 2 ${gr['2']}, Lv 3 ${gr['3']}, Lv 4 ${gr['4']}.`),
        b('Short on gold or runes? The card stays ready: tap it in your deck later. Each copy levels on its own.'),
        label('Mastery'),
        b(`A permanent level, M1 to M${MASTERY.max_level}, bought with COIN in the Library. It stays in every run.`),
        b(`At the start of your turn, each mastered card in your {hand} has ${MASTERY.chance_per_level}% per level to fire its passive (M${MASTERY.max_level}: ${MASTERY.chance_per_level * MASTERY.max_level}%). Fire Burns, Water gives Block, Light heals...`),
        b(`Stronger at M${MASTERY.band_b} and M${MASTERY.band_c}. Zoom in on a card to see it.`),
        b(`XP: ${MASTERY.xp_per_use.normal} per play, ${MASTERY.xp_per_win.normal} for every deck card on a won run (Normal; harder gives more). Fill the bar to buy the next level.`),
        label('Familiars'),
        b(`Pick 1 of ${FAMILIAR_EVENT_PICKS} at a Familiar Den (3 in Year 1, one on every route), paying max HP, runes or a Grand Spell. Shops sell ${SHOP_FAMILIARS} for ${familiarPrice()} gold.`),
        b(`One at a time, this run only. A new one replaces the old. ${FAMILIARS.length} to find.`),
        b(`Each evolves twice into new forms. XP: ${FAMILIAR_EVO.xp_per_fight.normal} per fight won, ${FAMILIAR_EVO.xp_per_win.normal} per won run (Normal). At ${FAMILIAR_EVO.xp_total[0]} and ${FAMILIAR_EVO.xp_total[1]} XP unlock them in the Bestiary for ${FAMILIAR_EVO.cost[0]} and ${FAMILIAR_EVO.cost[1]} COIN.`),
        b('A familiar joins in its 1st form and evolves once each new Year, up to what you unlocked. Name colour shows the form: yellow, blue, red.'),
        label('Relics'),
        b(`Elites drop one, Year bosses offer 1 of 3, some events give one. Craft one at a rest site from 6 different runes. Some origins start with one. ${RELICS.length} in all.`),
        label('Wands'),
        b(`${WANDS.length} wands, bought with COIN in the Store. Each has a passive and an active skill.`),
        b('Tap the wand button on the map to use its skill: heal, gold, a potion, remove a card or a boost for your next fight. Once per Year.'),
        label('Titles'),
        b('Every milestone grants a title at Diamond, each with a small passive. Pick yours on the title screen, above Play.'),
      ],
    },
    {
      tab: 'Modes',
      title: 'Modes',
      blocks: [
        label('Draft'),
        b("One run a day, the same for everyone: Normal, a random origin and house."),
        b(`Start with the origin's 3 cards and draft ${DAILY.draft.length} spells, 1 of ${DAILY.offers} each (${DAILY.draft.filter((k) => k === 'normal').length} spells, then ${DAILY.draft.filter((k) => k === 'grand').length} Grand Spells). Short maps, no gathering, no events, no materials.`),
        b(`A win pays ${DAILY.coin_mult}x COIN and locks it until tomorrow. Lost? Try again.`),
        b(`Streak: +${DAILY.streak_pct}% COIN per day in a row with a win (max +${DAILY.streak_max_pct}%). Only a day with no win breaks it.`),
        label('Duel'),
        b("A card duel against one house master, a new house each day. Start new, pick a character, and begin with 1 of each of that origin's 3 cards."),
        b(`Spirit {spirit} is the Duel's money: start with ${RIVAL.start_spirit}. The Shop holds ${RIVAL.shop_size} cards (+${RIVAL.shop_per_win} per win): Grand ${RIVAL.prices.grand}, spell ${RIVAL.prices.spell}, house card ${RIVAL.prices.house}, basic ${RIVAL.prices.basic} Spirit.`),
        b(`Shop extras: +1 Mana, +1 Draw, +1 Hand (${RIVAL.boosts.mana} each, once a run), remove a card (${RIVAL.remove}), upgrade a card (Lv2 ${RIVAL.upgrade['2']}, Lv3 ${RIVAL.upgrade['3']}, Lv4 ${RIVAL.upgrade['4']}).`),
        b(`Beat ${tiers.map((t) => t.name).join(', ')} in order. Wins pay ${tiers.map((t) => `${t.spirit ? `${t.spirit} Spirit + ` : ''}${t.coin}`).join(' / ')} COIN, replays too. Nightmare ends the run.`),
        b(`Both sides ${RIVAL.hp} HP, you go first: ${RIVAL.start_mana} mana, +${RIVAL.mana_per_turn} each turn. No relics, familiars, titles, wands or Mastery, but both have a Rune Trail. Any win marks the Duel calendar.`),
        label('The Portal'),
        b(`Something sleeps under Everpeak, behind a Door with ${PORTAL.hp.toLocaleString('en-US')} HP. Tap the Portal on the title screen.`),
        b(`Every win cracks it: biggest single hit (Poison, Burn, Bleed count) x run time (x${PORTAL.time[0][1]} under ${PORTAL.time[0][0]} min, down to x${PORTAL.slow} past ${PORTAL.time[PORTAL.time.length - 1][0]}) x difficulty (Easy x${PORTAL.tier.easy} to Nightmare x${PORTAL.tier.nightmare}). Draft wins count as Normal.`),
        label('Corrupted'),
        b(`Break the Door and clear every Achievements cell to open Corrupted, beside Play. Far stronger foes, COIN x${CORRUPTED.coin}. A win opens ${CORRUPTED_LEVELS > 2 ? 'Corrupted II and III' : 'Corrupted II'}.`),
        label('Main menu'),
        b('Store: wands, origins, house cards and Grand Spell recipes, for COIN.'),
        b('Library: every material, rune, spell, relic and potion you found. Buy Mastery here.'),
        b('Bestiary: foes met and beaten, familiars and their evolutions. Showcase a familiar on the home screen.'),
        b(`History: your Runs, the Achievements grid (origin x house, best difficulty) and ${MILESTONES.length} Milestones (Bronze to Diamond, ${TIER_COIN.join('/')} COIN).`),
        b('House Cup: the 4 houses ranked by wins on this device.'),
        b('Gear: music and sound. Install or get the APK from the side buttons.'),
        { kind: 'sign' },
      ],
    },
  ];
}

/**
 * Lays out words and {icon} tokens left to right, wrapping at `w`. Returns
 * the block and its height. Everything is passive (eventMode 'none') so it
 * never catches a drag meant for the scroll box.
 */
function flow(text: string, w: number, size: number, color: number, opts: { bold?: boolean; center?: boolean } = {}): { c: Container; h: number } {
  const c = new Container();
  c.eventMode = 'none';
  const lineH = Math.round(size * 1.35);
  const icon = Math.round(size * 1.25);
  const space = size * 0.28;
  // words and icon tokens; pieces with no space between them (an icon and its
  // comma) form one group that never splits across lines
  const groups: { items: { o: Container; w: number }[]; w: number }[] = [];
  let joined = false;
  for (const p of text.match(/\{\w+\}|[^\s{]+|\s+/g) ?? []) {
    if (/^\s+$/.test(p)) {
      joined = false;
      continue;
    }
    const o = new Container();
    let pw: number;
    const m = /^\{(\w+)\}$/.exec(p);
    if (m && (ICONS[m[1]] || GLOSS_ICONS.has(m[1]))) {
      const s = new Sprite(ICONS[m[1]] ? RT(ICONS[m[1]]) : iconFor(m[1]));
      s.anchor.set(0.5);
      s.width = s.height = icon;
      s.position.set(icon / 2, lineH / 2);
      o.addChild(s);
      pw = icon;
    } else {
      const t: Text = bodyText(p, size, color, opts.bold ? { fontWeight: '600' } : {});
      t.anchor.set(0, 0.5);
      t.y = lineH / 2;
      o.addChild(t);
      pw = t.width;
    }
    const g = joined ? groups[groups.length - 1] : undefined;
    if (g) {
      g.items.push({ o, w: pw });
      g.w += pw;
    } else groups.push({ items: [{ o, w: pw }], w: pw });
    joined = true;
  }
  const lines: (typeof groups)[] = [[]];
  let x = 0;
  for (const g of groups) {
    const cur = lines[lines.length - 1];
    if (cur.length && x + space + g.w > w) {
      lines.push([g]);
      x = g.w;
    } else {
      x += (cur.length ? space : 0) + g.w;
      cur.push(g);
    }
  }
  lines.forEach((ln, li) => {
    const total = ln.reduce((a, g) => a + g.w, 0) + space * Math.max(0, ln.length - 1);
    let px = opts.center ? (w - total) / 2 : 0;
    for (const g of ln) {
      for (const it of g.items) {
        it.o.position.set(px, li * lineH);
        c.addChild(it.o);
        px += it.w;
      }
      px += space;
    }
  });
  return { c, h: lines.length * lineH };
}

/** A round arrow button for turning the page. */
function pageArrow(dir: -1 | 1, onTap: () => void): Container {
  const c = new Container();
  const g = new Graphics().circle(0, 0, 17).fill({ color: 0x2a1a0c, alpha: 0.9 }).stroke({ width: 2, color: C.gold });
  const a = new Graphics()
    .moveTo(-4 * dir, -7)
    .lineTo(5 * dir, 0)
    .lineTo(-4 * dir, 7)
    .stroke({ width: 3, color: C.goldLight, cap: 'round', join: 'round' });
  c.addChild(g, a);
  c.eventMode = 'static';
  c.cursor = 'pointer';
  c.hitArea = new Rectangle(-26, -24, 52, 48);
  c.label = dir < 0 ? 'helpPrev' : 'helpNext';
  c.on('pointerdown', (e) => e.stopPropagation());
  c.on('pointertap', (e) => {
    e.stopPropagation();
    onTap();
  });
  return c;
}

export class HowToPlayScene extends PageScreen {
  private book = pages();
  private at = Math.max(0, Math.min(lastPage, this.book.length - 1));
  private boxes = new Map<number, ScrollBox>();
  private tabs = new Container();
  private chapter: Text | null = null;
  private pageNo: Text | null = null;
  private dots = new Graphics();
  private sheet = new Container();
  private iw = 0;
  private boxH = 0;
  private boxX = 0;
  private boxY = 0;

  constructor(ctx: Ctx, onExit: () => void) {
    super(ctx, SCREEN_BG.help, onExit, 0.6);
    this.build();
  }

  build(): void {
    this.clear();
    this.boxes.clear();
    const y0 = this.header('How to play') + 12;

    // chapter tabs
    this.tabs = new Container();
    this.tabs.position.set(12, y0);
    this.body.addChild(this.tabs);

    const top = y0 + 50;
    const pw = Math.min(this.W - 28, 560);
    const px = (this.W - pw) / 2;
    const ph = this.H - top - 14;

    // the book: a stack of page edges behind the open page
    const edges = new Graphics();
    for (let i = 3; i >= 1; i--) {
      edges.roundRect(px + i * 2.5, top + i * 2.5, pw, ph, 12).fill({ color: i === 1 ? 0xcdb88a : 0xa8925e, alpha: 0.55 - i * 0.1 });
    }
    edges.eventMode = 'none';
    this.body.addChild(edges);
    const bg = panel(pw, ph, 12, 0.93);
    bg.position.set(px, top);
    bg.eventMode = 'none';
    this.body.addChild(bg);
    // a gold spine down the left edge
    const spine = new Graphics().rect(px + 7, top + 14, 2, ph - 28).fill({ color: C.gold, alpha: 0.45 });
    spine.eventMode = 'none';
    this.body.addChild(spine);

    // the page: chapter title, rules, page number. Swipe anywhere on it to turn.
    this.sheet = new Container();
    this.sheet.eventMode = 'static';
    this.sheet.hitArea = new Rectangle(px, top, pw, ph);
    this.sheet.label = 'helpBook';
    this.body.addChild(this.sheet);

    this.chapter = headText('', 26);
    this.chapter.position.set(this.W / 2, top + 26);
    this.chapter.eventMode = 'none';
    this.sheet.addChild(this.chapter);
    const d = divider(pw - 60);
    d.position.set(this.W / 2, top + 50);
    d.eventMode = 'none';
    this.sheet.addChild(d);

    const pad = 20;
    this.iw = pw - pad * 2;
    this.boxX = px + pad;
    this.boxY = top + 60;
    this.boxH = ph - 60 - 52;

    // footer: arrows, dots and the page number
    const fy = top + ph - 27;
    const prev = pageArrow(-1, () => this.turn(this.at - 1));
    prev.position.set(px + 30, fy);
    const next = pageArrow(1, () => this.turn(this.at + 1));
    next.position.set(px + pw - 30, fy);
    this.sheet.addChild(prev, next);
    this.dots.position.set(this.W / 2, fy - 7);
    this.dots.eventMode = 'none';
    this.sheet.addChild(this.dots);
    this.pageNo = bodyText('', 13, C.textDim);
    this.pageNo.anchor.set(0.5);
    this.pageNo.position.set(this.W / 2, fy + 10);
    this.pageNo.eventMode = 'none';
    this.sheet.addChild(this.pageNo);

    // swipe left / right to turn the page
    let start: { x: number; y: number } | null = null;
    this.sheet.on('pointerdown', (e: FederatedPointerEvent) => {
      start = { x: e.global.x, y: e.global.y };
    });
    const end = (e: FederatedPointerEvent): void => {
      if (!start) return;
      const s = this.worldTransform.a || 1;
      const dx = (e.global.x - start.x) / s;
      const dy = (e.global.y - start.y) / s;
      start = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) this.turn(this.at + (dx < 0 ? 1 : -1));
    };
    this.sheet.on('pointerup', end);
    this.sheet.on('pointerupoutside', end);

    this.show(0);
  }

  /** Opens chapter `i` (wraps around the ends). */
  private turn(i: number): void {
    const n = this.book.length;
    const to = ((i % n) + n) % n;
    if (to === this.at) return;
    const dir = to > this.at === Math.abs(to - this.at) < n / 2 || (this.at === n - 1 && to === 0) ? 1 : -1;
    this.at = to;
    this.show(dir);
  }

  private show(dir: number): void {
    lastPage = this.at;
    const pg = this.book[this.at];
    for (const ch of this.tabs.removeChildren()) ch.destroy({ children: true });
    this.tabs.addChild(tabRow(this.book.map((p) => p.tab), this.at, this.W - 24, (i) => this.turn(i)));
    if (this.chapter) this.chapter.text = `${ROMAN[this.at]}. ${pg.title}`;
    if (this.pageNo) this.pageNo.text = `${this.at + 1} / ${this.book.length}`;
    this.dots.clear();
    const gap = 14;
    this.book.forEach((_, k) => {
      const x = (k - (this.book.length - 1) / 2) * gap;
      if (k === this.at) this.dots.circle(x, 0, 4.5).fill(C.gold);
      else this.dots.circle(x, 0, 3).fill({ color: C.textDim, alpha: 0.6 });
    });
    for (const [k, box] of this.boxes) box.visible = k === this.at;
    let box = this.boxes.get(this.at);
    if (!box) {
      box = this.makePage(pg);
      this.boxes.set(this.at, box);
    }
    box.visible = true;
    gsap.killTweensOf(box);
    if (dir) {
      // the page turns in from the side it came from
      gsap.fromTo(box, { x: this.boxX + dir * 70, alpha: 0 }, { x: this.boxX, alpha: 1, duration: 0.26, ease: 'power2.out' });
      if (this.chapter) gsap.fromTo(this.chapter, { alpha: 0 }, { alpha: 1, duration: 0.3 });
    } else {
      box.x = this.boxX;
      box.alpha = 1;
    }
  }

  private makePage(pg: Page): ScrollBox {
    const iw = this.iw;
    const box = new ScrollBox(iw, this.boxH);
    box.position.set(this.boxX, this.boxY);
    box.label = `helpPage${this.book.indexOf(pg)}`;
    this.sheet.addChildAt(box, 0);
    const SIZE = 16;
    let y = 2;
    for (const bl of pg.blocks) {
      if (bl.kind === 'head') {
        const f = flow(bl.text, iw, 17, C.goldLight, { center: true });
        f.c.position.set(0, y);
        box.inner.addChild(f.c);
        y += f.h + 2;
      } else if (bl.kind === 'label') {
        const t = headText(bl.text, 20);
        t.anchor.set(0, 0);
        t.position.set(0, y + 8);
        t.eventMode = 'none';
        box.inner.addChild(t);
        y += 34;
      } else if (bl.kind === 'text') {
        const f = flow(bl.text, iw, SIZE, C.text);
        f.c.position.set(0, y);
        box.inner.addChild(f.c);
        y += f.h + 4;
      } else if (bl.kind === 'bullet') {
        const dot = new Graphics().circle(5, 11, 3.2).fill(C.gold);
        dot.position.set(0, y);
        dot.eventMode = 'none';
        box.inner.addChild(dot);
        const f = flow(bl.text, iw - 16, SIZE, C.text);
        f.c.position.set(16, y);
        box.inner.addChild(f.c);
        y += f.h + 5;
      } else if (bl.kind === 'trail') {
        const chart = trailChart(iw);
        chart.position.set(0, y + 2);
        box.inner.addChild(chart);
        y += chart.chartH + 6;
      } else if (bl.kind === 'node') {
        const ic = mapIcon(bl.node, 24);
        ic.position.set(13, y + 12);
        ic.eventMode = 'none';
        box.inner.addChild(ic);
        const f = flow(bl.text, iw - 34, SIZE, C.text);
        f.c.position.set(34, y + Math.max(0, (24 - Math.round(SIZE * 1.35)) / 2));
        box.inner.addChild(f.c);
        y += Math.max(28, f.h + 6);
      } else if (bl.kind === 'icons') {
        y += this.iconGrid(box, bl.keys, y);
      } else {
        y += this.signature(box, y);
      }
    }
    box.setContentHeight(y + 8);
    return box;
  }

  /** A grid of status / card word icons with names; tap one to read it. Returns its height. */
  private iconGrid(box: ScrollBox, keys: string[], y0: number): number {
    const iw = this.iw;
    const cols = Math.max(4, Math.min(7, Math.floor(iw / 62)));
    const cw = iw / cols;
    const ch = 58;
    keys.forEach((key, i) => {
      const cell = new Container();
      cell.position.set((i % cols) * cw, y0 + Math.floor(i / cols) * ch);
      const s = new Sprite(iconFor(key));
      s.anchor.set(0.5);
      s.width = s.height = 32;
      s.position.set(cw / 2, 20);
      const name = bodyText(glossary(key).name, 11, C.textDim);
      name.anchor.set(0.5, 0);
      name.position.set(cw / 2, 39);
      if (name.width > cw - 4) name.scale.set((cw - 4) / name.width);
      cell.addChild(s, name);
      for (const ch2 of cell.children) ch2.eventMode = 'none';
      cell.eventMode = 'static';
      cell.cursor = 'pointer';
      cell.hitArea = new Rectangle(2, 0, cw - 4, ch - 2);
      cell.label = `helpIcon-${key}`;
      cell.on('pointertap', (e) => {
        e.stopPropagation();
        if (box.dragged() || glossOpen()) return;
        showGloss(key);
      });
      box.inner.addChild(cell);
    });
    return Math.ceil(keys.length / cols) * ch + 4;
  }

  /** The closing note and Khen's signature. Returns its height. */
  private signature(box: ScrollBox, y0: number): number {
    const iw = this.iw;
    let y = y0 + 12;
    const d = divider(iw);
    d.position.set(iw / 2, y);
    d.eventMode = 'none';
    box.inner.addChild(d);
    y += 14;
    const end = flow('Have fun! I hope you enjoy the game as much as I do!', iw, 18, C.goldLight, { bold: true, center: true });
    end.c.position.set(0, y);
    box.inner.addChild(end.c);
    y += end.h + 2;
    const sign = new Text({ text: 'Khen', style: { fontFamily: FONT_SIGN, fontSize: 24, fill: C.gold, padding: 10 } });
    sign.anchor.set(1, 0);
    sign.position.set(iw - 6, y);
    sign.eventMode = 'none';
    box.inner.addChild(sign);
    y += sign.height + 6;
    return y - y0;
  }
}
