// How to play: the (?) Help button in the title screen's top bar. A small
// picture book of 5 chapters (The Run, Battle, Crafting, Upgrade, Modes):
// tabs on top, swipe left/right or tap the arrows to turn the page. Each
// chapter opens with a banner of game art and a playful line, then short tip
// rows (a picture + a title + one line), little "recipes" drawn with the real
// materials, runes and cards, stat tiles, a Rune Trail demo, and tap-to-read
// icon grids. Khen's signature closes the book. Every number is read from the
// game's data so it stays true when the data is tuned.

import gsap from 'gsap';
import { Container, FederatedPointerEvent, Graphics, Rectangle, Sprite, Text, Texture } from 'pixi.js';
import runesJson from '../../../data/runes.json';
import configJson from '../../../data/config.json';
import { MASTERY } from '../../game/mastery';
import { CONFIG, FAMILIARS, GRAND_SPELLS, ORIGINS, RELICS, familiarAt } from '../../game/data';
import { PORTAL, CORRUPTED, CORRUPTED_LEVELS } from '../../game/portalMath';
import { RIVAL } from '../../game/rival';
import { DAILY } from '../../game/daily';
import { SPELL_STEPS, STARTER_STEPS } from '../../game/evolve';
import { FAMILIAR_EVO, stageColor } from '../../game/familiarEvo';
import { GATHER, SPELL_TOTAL, spellFor } from '../../game/craft';
import { MILESTONES, TIER_COIN } from '../../game/milestones';
import { TIERS, WANDS, modeLockText } from '../../game/meta';
import { POTIONS } from '../../game/potions';
import { FAMILIAR_EVENT_PICKS, OPENING_ROWS, ROWS, ROWS_Y1, SHOP_FAMILIARS, familiarPrice, type NodeKind } from '../../game/run';
import { TRAIL } from '../../game/trail';
import { T, freeOneOff, has, iconFor, loadOneOff } from '../assets';
import { familiarBadge } from '../familiarArt';
import { runeRing, trailChart } from '../trailView';
import { showGloss, glossOpen } from '../gloss';
import { glossary } from '../richText';
import { C, FONT_SIGN, bodyText, headText } from '../theme';
import { mapIcon } from './mapIcons';
import { Ctx, RT, SCREEN_BG, cardSprite, divider, panel, relicTex } from './kit';
import { PageScreen, ScrollBox, popup, tabRow } from './widgets';

/** Inline icon tokens: {mana}, {hand}, {block}, {coin}... Some status ids ({burn}) draw their icon too. */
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

/** A picture drawn centred on (0, 0), about `size` across. */
type Pic = (size: number) => Container;

type Block =
  | { kind: 'banner'; pics: Pic[]; tag: string }
  | { kind: 'label'; text: string }
  | { kind: 'text'; text: string }
  | { kind: 'tip'; pic: Pic; title: string; text: string }
  | { kind: 'grid'; items: { pic: Pic; text: string }[] }
  | { kind: 'recipe'; items: Pic[]; ops: string[]; caption: string; cards?: number; pic?: number }
  | { kind: 'stats'; items: { pic: Pic; value: string; caption: string }[] }
  | { kind: 'chips'; items: { text: string; color: number }[]; caption?: string }
  | { kind: 'trailDemo' }
  | { kind: 'icons'; keys: string[] }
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
const DIFF_COLOR = { easy: 0x6ee07a, normal: 0x6ab4ff, hard: 0xffa040, nightmare: 0xff5a5a };

/** The chapter last read, so the book opens where you left it. */
let lastPage = 0;

// ------------------------------------------------------------------ pictures

/** Any loaded texture by name (src/art, UI, icons), fitted into `size`. */
const tex =
  (name: string, k = 1): Pic =>
  (size) => {
    const c = new Container();
    if (!has(name) && !RT(name)) return c;
    const s = new Sprite(has(name) ? T(name) : RT(name));
    s.anchor.set(0.5);
    const t = s.texture;
    s.scale.set(((size * k) / Math.max(t.width || 1, t.height || 1)) * (t === Texture.WHITE ? 0 : 1));
    c.addChild(s);
    return c;
  };
const rune = (id: string, ring = false): Pic => (size) => {
  const c = tex(`rune_${id}`)(size);
  if (ring) c.addChild(runeRing(size));
  return c;
};
const mapPic = (kind: NodeKind): Pic => (size) => mapIcon(kind, size * 0.8);
const status = (key: string): Pic => (size) => {
  const c = new Container();
  const s = new Sprite(iconFor(key));
  s.anchor.set(0.5);
  s.width = s.height = size;
  c.addChild(s);
  return c;
};
const relicPic = (id: string): Pic => (size) => {
  const c = new Container();
  const s = new Sprite(relicTex(id));
  s.anchor.set(0.5);
  s.width = s.height = size;
  c.addChild(s);
  return c;
};
/** A card, `size` tall. */
const card = (id: string): Pic => (size) => {
  const v = cardSprite(id, size / 632);
  const c = new Container();
  c.addChild(v);
  return c;
};
const fam = (id: string, stage = 0): Pic => (size) => familiarBadge(id, size, stage as 0 | 1 | 2);
/** An enemy cut-out, loaded for this page and freed with it. */
const enemy = (id: string): Pic => (size) => {
  const name = `enemy_${id}`;
  const s = new Sprite(Texture.EMPTY);
  s.anchor.set(0.5);
  void loadOneOff(name).then((ok) => {
    if (!ok || s.destroyed || !has(name)) return;
    s.texture = T(name);
    s.scale.set(size / Math.max(s.texture.width, s.texture.height));
  });
  s.on('destroyed', () => freeOneOff(name));
  const c = new Container();
  c.addChild(s);
  return c;
};
/** A round portrait (src/art/players). */
const face = (f: string): Pic => (size) => {
  const c = new Container();
  const name = `player_${f}`;
  if (!has(name)) return c;
  const s = new Sprite(T(name));
  s.anchor.set(0.5, 0.42);
  s.scale.set(size / Math.min(s.texture.width, s.texture.height));
  const m = new Graphics().circle(0, 0, size / 2).fill(0xffffff);
  s.mask = m;
  const ring = new Graphics().circle(0, 0, size / 2).stroke({ width: 2, color: C.gold });
  c.addChild(s, m, ring);
  return c;
};

const tip = (pic: Pic, title: string, text: string): Block => ({ kind: 'tip', pic, title, text });
const label = (text: string): Block => ({ kind: 'label', text });

function recipeOf(id: string): Record<string, unknown> {
  return ((runesJson as unknown as { id: string; recipe: Record<string, unknown> }[]).find((r) => r.id === id)?.recipe ?? {}) as Record<string, unknown>;
}

// ------------------------------------------------------------------ the book

function pages(): Page[] {
  const c = CONFIG;
  const x = configJson as unknown as { boss_bonus_max: number; shop_potions: number; revive_hp_pct: number; potion_slots: number };
  const P = c.prices;
  const ev = c.evolve_cost;
  const gr = c.evolve_grand_runes;
  const houseRecipe = recipeOf('courage');
  const rareRecipe = recipeOf('time');
  const baseRecipe = recipeOf('fire');
  const buyOrigins = Object.values(ORIGINS).filter((o) => (o as { price?: number }).price).length;
  const tiers = RIVAL.tiers;
  const steam = spellFor('fire', 'water')?.id ?? 'sp_steam_burst';
  const grand = GRAND_SPELLS.find((g) => g.id === 'gs_sunburst') ?? GRAND_SPELLS[0];
  const gRunes = grand.runes ?? ['fire', 'air', 'light'];
  const famId = FAMILIARS.some((f) => f.id === 'badger_pup') ? 'badger_pup' : FAMILIARS[0].id;
  const famNames = [0, 1, 2].map((s) => familiarAt(famId, s as 0 | 1 | 2)?.name ?? '');
  const evoId = 'sp_inferno';
  return [
    {
      tab: 'Run',
      title: 'The Run',
      blocks: [
        { kind: 'banner', pics: [face('muggle_1'), tex('wand_willow'), tex('crest_griffindale'), mapPic('boss')], tag: 'Three Years. One graduation. Zero easy days.' },
        tip(tex('trophy_gold'), 'Your goal', 'Survive Years 1, 2 and 3, then beat Cleverdore at Graduation.'),
        label('Getting ready'),
        { kind: 'recipe', items: [face('pure_blood_2'), tex('wand_oak'), tex('crest_ravencrest'), status('power')], ops: ['›', '›', '›'], caption: 'Origin  ›  Wand  ›  House  ›  Difficulty' },
        tip(face('stormborn_1'), 'Origin', `Your HP, passive and starting relic. Muggle is free, ${buyOrigins} wait in the Store, 2 are earned on Nightmare.`),
        tip(tex('crest_huffleball'), 'Sorting', 'A quick quiz picks your house. Its card and rune are yours. Bought a fancier house card? Swap it in.'),
        tip(RTpic('hud_deck'), 'Starting deck', "Your house card, your origin's 3 cards, plus 2 extra of your portrait's own card."),
        { kind: 'chips', items: (['easy', 'normal', 'hard', 'nightmare'] as const).map((t) => ({ text: `${TIERS[t].name} x${TIERS[t].coin}`, color: DIFF_COLOR[t] })), caption: 'COIN per difficulty. Win one to open the next, per origin and house.' },
        label('The map'),
        tip(RTpic('hud_map'), 'Pick a path', `Year 1 has ${ROWS_Y1} steps, Years 2 and 3 have ${ROWS}. Year 1 opens with ${OPENING_ROWS} steps of gathering and events.`),
        {
          kind: 'grid',
          items: [
            { pic: mapPic('fight'), text: 'Battle: gold + materials' },
            { pic: mapPic('elite'), text: 'Elite: relic + rare loot' },
            { pic: mapPic('rest'), text: `Rest: heal ${c.rest_heal_pct}% or craft a relic` },
            { pic: mapPic('shop'), text: 'Shop: spend gold' },
            { pic: mapPic('event'), text: 'Event: story + choices' },
            { pic: mapPic('gather'), text: 'Gathering: tap for loot' },
            { pic: mapPic('familiar'), text: 'Familiar Den (Year 1)' },
            { pic: mapPic('boss'), text: 'Boss: the big one' },
          ],
        },
        tip(face('tideborn_2'), 'Tap your portrait', 'On the map it shows your passive, and your title if you hold one.'),
        tip(mapPic('boss'), 'Beat the boss', `Gold, 1 of 3 relics and a blessing: +1 Mana, Draw or Hand (max ${x.boss_bonus_max} each). Next Year starts at full HP.`),
        tip(RTpic('hud_book'), 'Four storylines', 'Each run follows one story, some with their own maps and bosses.'),
        label('Shops and events'),
        tip(mapPic('shop'), 'Shop', `${SHOP_FAMILIARS} familiars (${familiarPrice()} gold), materials, rare materials, other houses' runes (${P.house_rune}) and ${x.shop_potions} potions.`),
        tip(status('vanish'), 'Remove a card', `${P.remove} gold, then +${P.remove_step} every time this run.`),
        tip(mapPic('event'), 'Events', 'Cast a spell that fits: gold = Very useful, silver = Useful. It stays in your deck. Some choices are just for your house or origin.'),
        label('After the run'),
        tip(RTpic('hud_coin'), 'COIN', 'Steps, fights, elites, new recipes and a win all pay. Your run time is on the report.'),
        tip(RTpic('icon_upgrade'), 'XP report', 'See which cards and familiars grew, and what you can buy now.'),
        tip(RTpic('hud_heart'), 'Android bonus', `Watch an ad to double your COIN, or once a run to get back up at ${x.revive_hp_pct}% HP.`),
      ],
    },
    {
      tab: 'Battle',
      title: 'Battle',
      blocks: [
        { kind: 'banner', pics: [enemy('bobby'), RTpic('mana_medallion'), card('000'), enemy('jelly_wobbler')], tag: 'Cards out, wands up!' },
        label('Your turn'),
        {
          kind: 'stats',
          items: [
            { pic: RTpic('hud_mana'), value: `${c.start_mana}`, caption: `mana, +${c.mana_per_turn} a turn` },
            { pic: RTpic('hud_deck'), value: `${c.start_hand}`, caption: 'cards to start' },
            { pic: RTpic('hud_deck'), value: `${c.max_hand}`, caption: 'max hand' },
            { pic: status('first_cast'), value: `${c.max_plays_per_turn}`, caption: 'plays a turn' },
          ],
        },
        tip(RTpic('hud_deck'), 'Drawing', `Draw ${c.draw_per_turn} a turn, or refill to ${c.draw_when_low} when you hold fewer than ${c.low_hand_threshold}.`),
        tip(card('001'), 'Casting', 'Drag a card up, or tap to zoom in and tap again. Leftover mana carries over.'),
        tip(status('echo'), 'Free extras', "Fleeting cards and Echo's second cast don't count toward the play limit."),
        label('Rune Trail'),
        { kind: 'trailDemo' },
        tip(rune('fire', true), 'Leave a trail', `Every card drops its leading rune (gold ring). Only the last ${TRAIL.slots} stay.`),
        tip(rune('water'), 'Turn ends, trail fires', '2 alike is a Double, 3 alike a Triple. Tap the trail in battle for every rune.'),
        label('Stay alive'),
        tip(RTpic('icon_block'), 'Block', 'Soaks hits first. Gone at your next turn.'),
        tip(status('armor'), 'Armor', 'Soaks after Block, and stays.'),
        tip(status('poison'), 'No sneaking past', 'Poison, Burn and Bleed hit Block and Armor too.'),
        tip(status('ritual'), 'Ritual', 'Costs HP (the red number) instead of mana.'),
        label('Know your foe'),
        tip(RTpic('intent_attack'), 'Intent', 'Tap it to see the next move. Tap the name for info, the body for the battle log.'),
        tip(status('weak'), 'Resist / Prone', 'Half or double a status. Check the tags under its HP bar.'),
        tip(enemy('bobby_angry'), 'Bosses get angry', 'They change face when things get serious.'),
        label('Helpers'),
        tip(tex('potion_healing_draught'), 'Potions', `A belt of ${x.potion_slots}. Free to drink, not a play. ${POTIONS.length} kinds.`),
        tip(RTpic('icon_relic'), 'Relics', 'Line the right edge. Tap one to read it.'),
        tip(tex('spirit_hearth'), 'Hearth Spirit', 'With Bond, it hits and shields for half your Bond each turn end.'),
        tip(fam(famId), 'Familiar', 'Does its own thing. Good pet.'),
        label('Statuses'),
        { kind: 'text', text: 'Tap any icon to read it.' },
        { kind: 'icons', keys: STATUS_KEYS },
        label('Card words'),
        { kind: 'icons', keys: WORD_KEYS },
      ],
    },
    {
      tab: 'Craft',
      title: 'Crafting',
      blocks: [
        { kind: 'banner', pics: [rune('fire'), rune('water'), rune('light'), rune('void')], tag: 'Find it. Mix it. Cast it.' },
        { kind: 'recipe', items: [tex('mat_ember_coal'), tex('mat_dragon_pepper'), tex('mat_ember_coal'), rune('fire')], ops: ['+', '+', '='], caption: `${baseRecipe.count ?? 3} materials make a rune` },
        { kind: 'recipe', items: [rune('fire', true), rune('water'), card(steam)], ops: ['+', '='], caption: `2 runes make a spell (${SPELL_TOTAL} to find)`, cards: 1 },
        { kind: 'recipe', items: [rune(gRunes[0]), rune(gRunes[1]), rune(gRunes[2]), card(grand.id)], ops: ['+', '+', '='], caption: `3 runes make a Grand Spell (${GRAND_SPELLS.length} to find)`, cards: 1 },
        label('Good to know'),
        tip(rune('fire', true), 'Leading rune', 'The first rune goes into the Rune Trail. Tap the arrows to swap.'),
        tip(rune('courage'), 'House runes', `${houseRecipe.house_thread ?? 2} House Thread + ${houseRecipe.any_base ?? 1} material. Other houses' runes: the shop.`),
        tip(rune('time'), 'Time and Void', `${Object.values(rareRecipe)[0] ?? 2} rare material + 1 Moonsilver. Elites drop them, shops sell them.`),
        tip(status('jinx'), 'Dud!', 'A wrong 3-rune mix loses 2 runes, 1 comes back. The book remembers.'),
        tip(RTpic('hud_book'), 'Clues', 'Events give a hint, a riddle or the full recipe. Or buy recipes in the Store.'),
        tip(status('vanish'), 'Once per run', 'Some Grand Spells leave your deck after one cast.'),
        tip(tex('mat_glow_crystal'), 'Seasons', 'Every run, some materials are plentiful and some scarce. Shh, it is a secret.'),
        label('Kept forever'),
        tip(RTpic('hud_book'), 'Spellbook', 'Materials, runes and spells reset each run. Every recipe you find stays. Craft all makes every rune you can.'),
        label('Gathering'),
        tip(mapPic('gather'), 'Tap tap tap!', `${GATHER.seconds} seconds. Sparkles count x${GATHER.sparkle}. Half a bar +1, full bar +2. Later Years give more.`),
      ],
    },
    {
      tab: 'Upgrade',
      title: 'Upgrade',
      blocks: [
        { kind: 'banner', pics: [fam(famId, 2), tex('wand_sunwood'), card(`${evoId}@2`), relicPic('lucky_acorn')], tag: 'Everything grows. Even you.' },
        label('Evolution'),
        { kind: 'recipe', items: [card(evoId), card(`${evoId}@2`), card(`${evoId}@3a`)], ops: ['›', '›'], caption: `Lv 2 ${ev['2']} gold  ›  Lv 3 ${ev['3']}  ›  Lv 4 ${ev['4']}`, cards: 3 },
        tip(RTpic('icon_upgrade'), 'Use it to grow it', `Ready after ${SPELL_STEPS.join(', ')} uses (house cards ${STARTER_STEPS.join(', ')}). At Lv 3 pick Power or Flow.`),
        tip(rune(gRunes[0]), 'Grand Spells', `Also spend runes from their recipe: ${gr['2']}, ${gr['3']}, ${gr['4']}.`),
        tip(RTpic('hud_coin'), 'Short on gold?', 'The card stays ready. Tap it in your deck later. Each copy levels on its own.'),
        label('Mastery'),
        tip(RTpic('bar_mastery_lit'), 'Forever levels', `M1 to M${MASTERY.max_level}, bought with COIN in the Library. They stay in every run.`),
        tip(status('burn'), 'Surprise passives', `Each turn, a mastered card in hand has ${MASTERY.chance_per_level}% per level to fire (M${MASTERY.max_level}: ${MASTERY.chance_per_level * MASTERY.max_level}%). Fire Burns, Water Blocks...`),
        tip(RTpic('icon_upgrade'), 'Mastery XP', `${MASTERY.xp_per_use.normal} per play, ${MASTERY.xp_per_win.normal} per won run (Normal). Fill the bar to buy the next level.`),
        label('Familiars'),
        { kind: 'recipe', items: [fam(famId, 0), fam(famId, 1), fam(famId, 2)], ops: ['›', '›'], caption: famNames.join('  ›  '), pic: 72 },
        tip(mapPic('familiar'), 'Find one', `Pick 1 of ${FAMILIAR_EVENT_PICKS} at a Year 1 Den (pay HP, runes or a Grand Spell) or buy one in a shop. ${FAMILIARS.length} to meet.`),
        tip(fam(famId, 1), 'Grow it', `XP: ${FAMILIAR_EVO.xp_per_fight.normal} a fight, ${FAMILIAR_EVO.xp_per_win.normal} a win. Unlock forms in the Bestiary (${FAMILIAR_EVO.cost[0]} / ${FAMILIAR_EVO.cost[1]} COIN). It evolves each new Year.`),
        { kind: 'chips', items: [0, 1, 2].map((s) => ({ text: ['1st form', '2nd form', '3rd form'][s], color: stageColor(s) })), caption: 'The name colour shows its form. One familiar at a time, this run only.' },
        label('Relics, wands, titles'),
        tip(relicPic('lucky_acorn'), 'Relics', `Elites drop them, bosses offer 1 of 3, rest sites craft one from 6 different runes. ${RELICS.length} in all.`),
        tip(tex('wand_holly'), 'Wands', `${WANDS.length} in the Store. ${modeLockText('wands')}. Each has a passive and a map skill, once per Year.`),
        tip(RTpic('trophy_gold'), 'Titles', 'Every Diamond milestone gives one, with a tiny passive. Pick it above Play.'),
      ],
    },
    {
      tab: 'Modes',
      title: 'Modes',
      blocks: [
        { kind: 'banner', pics: [RTpic('side_daily'), RTpic('icon_spirit'), RTpic('side_cup'), RTpic('nav_library')], tag: 'More ways to play.' },
        label('Draft'),
        tip(RTpic('side_daily'), 'One a day', `${modeLockText('draft')}. Same run for everyone: Normal, a random origin and house. Start with the origin's 3 cards.`),
        tip(card(steam), 'Draft your deck', `Pick ${DAILY.draft.length} spells, 1 of ${DAILY.offers} each (the last ${DAILY.draft.filter((k) => k === 'grand').length} are Grand). Short maps, no gathering or events.`),
        tip(status('burn'), 'Streak', `A win pays ${DAILY.coin_mult}x COIN, +${DAILY.streak_pct}% per day in a row (max +${DAILY.streak_max_pct}%). Lost? Try again.`),
        label('Duel'),
        tip(RTpic('icon_spirit'), 'Card duel', `${modeLockText('duel')}. A house master waits, a new one each day. Pick a character and start with that origin's 3 cards.`),
        tip(RTpic('hud_coin'), 'Spirit shop', `Start with ${RIVAL.start_spirit} Spirit. Buy cards (${RIVAL.prices.basic}-${RIVAL.prices.grand}), boosts, removals and upgrades. +${RIVAL.shop_per_win} cards per win.`),
        tip(status('power'), 'Climb', `Beat ${tiers.map((t) => t.name).join(', ')}. Wins pay up to ${Math.max(...tiers.map((t) => t.coin))} COIN. Both sides ${RIVAL.hp} HP and a Rune Trail.`),
        label('The Portal'),
        tip(RTpic(has('portal_door_sealed_s') ? 'portal_door_sealed_s' : 'icon_debuff'), 'Crack the Door', `${modeLockText('door')}. Something sleeps behind a Door with ${PORTAL.hp.toLocaleString('en-US')} HP. Each win then hits it: your biggest hit x difficulty.`),
        tip(status('power'), 'Harder hits harder', `Easy x${PORTAL.tier.easy} to Nightmare x${PORTAL.tier.nightmare}. Draft counts.`),
        tip(status('cursed'), 'Corrupted', `Break the Door and clear every Achievement. Far nastier foes, COIN x${CORRUPTED.coin}, then ${CORRUPTED_LEVELS > 2 ? 'II and III' : 'II'}.`),
        label('Main menu'),
        {
          kind: 'grid',
          items: [
            { pic: RTpic('nav_store'), text: 'Store: wands, origins, cards, recipes' },
            { pic: RTpic('nav_library'), text: 'Library: all you found + Mastery' },
            { pic: RTpic('nav_bestiary'), text: 'Bestiary: foes + familiars' },
            { pic: RTpic('nav_history'), text: `History: runs + ${MILESTONES.length} milestones` },
            { pic: RTpic('side_cup'), text: 'House Cup: wins by house' },
            { pic: RTpic('hud_gear'), text: 'Gear: sound, vibration + warnings' },
          ],
        },
        { kind: 'text', text: `Milestones pay ${TIER_COIN.join(' / ')} COIN from Bronze to Diamond. Show off a familiar on the home screen from the Bestiary.` },
        { kind: 'sign' },
      ],
    },
  ];
}

function RTpic(name: string): Pic {
  return (size) => {
    const c = new Container();
    const s = new Sprite(RT(name));
    s.anchor.set(0.5);
    const t = s.texture;
    s.scale.set(size / Math.max(t.width || 1, t.height || 1));
    c.addChild(s);
    return c;
  };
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
  /** Looping page animations (banner bob, Rune Trail demo), stopped when the book closes. */
  private loops: (gsap.core.Timeline | gsap.core.Tween)[] = [];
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

  override destroy(options?: Parameters<Container['destroy']>[0]): void {
    for (const t of this.loops) t.kill();
    this.loops = [];
    super.destroy(options);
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
    const add = (o: Container, px: number, py: number): void => {
      o.position.set(px, py);
      o.eventMode = 'none';
      box.inner.addChild(o);
    };
    let y = 2;
    let row = 0;
    for (const bl of pg.blocks) {
      if (bl.kind === 'banner') {
        y += this.banner(box, bl.pics, bl.tag, y);
      } else if (bl.kind === 'label') {
        const t = headText(bl.text, 20);
        t.anchor.set(0, 0);
        add(t, 0, y + 10);
        // a short gold rule after the heading
        const g = new Graphics().rect(0, 0, Math.max(0, iw - t.width - 12), 1.5).fill({ color: C.gold, alpha: 0.35 });
        add(g, t.width + 10, y + 24);
        y += 38;
        row = 0;
      } else if (bl.kind === 'text') {
        const f = flow(bl.text, iw, 14, C.textDim, { center: true });
        add(f.c, 0, y);
        y += f.h + 6;
      } else if (bl.kind === 'tip') {
        y += this.tipRow(box, bl.pic, bl.title, bl.text, y, row++);
      } else if (bl.kind === 'grid') {
        y += this.grid(box, bl.items, y);
      } else if (bl.kind === 'recipe') {
        y += this.recipe(box, bl.items, bl.ops, bl.caption, y, bl.cards ?? 0, bl.pic);
      } else if (bl.kind === 'stats') {
        y += this.stats(box, bl.items, y);
      } else if (bl.kind === 'chips') {
        y += this.chips(box, bl.items, bl.caption, y);
      } else if (bl.kind === 'trailDemo') {
        y += this.trailDemo(box, y);
      } else if (bl.kind === 'icons') {
        y += this.iconGrid(box, bl.keys, y);
      } else {
        y += this.signature(box, y);
      }
    }
    box.setContentHeight(y + 8);
    return box;
  }

  /** A strip of game art with a playful line under it. Returns its height. */
  private banner(box: ScrollBox, pics: Pic[], tag: string, y0: number): number {
    const iw = this.iw;
    const h = 104;
    const c = new Container();
    c.eventMode = 'none';
    const bg = new Graphics()
      .roundRect(0, 0, iw, h, 12)
      .fill({ color: 0x000000, alpha: 0.32 })
      .stroke({ width: 1.5, color: C.gold, alpha: 0.5 });
    c.addChild(bg);
    const n = pics.length;
    const step = iw / n;
    pics.forEach((p, i) => {
      const o = p(62);
      o.position.set(step * (i + 0.5), 42 + (i % 2 ? 4 : -2));
      o.rotation = (i % 2 ? 1 : -1) * 0.06;
      c.addChild(o);
    });
    const t = bodyText(tag, 16, C.goldLight, { fontWeight: '700', fontStyle: 'italic' });
    t.anchor.set(0.5);
    if (t.width > iw - 16) t.scale.set((iw - 16) / t.width);
    t.position.set(iw / 2, h - 15);
    c.addChild(t);
    c.position.set(0, y0);
    box.inner.addChild(c);
    // a gentle bob, so the page feels alive (no particles)
    c.children.slice(1, 1 + n).forEach((o, i) => this.loops.push(gsap.to(o, { y: o.y - 3, duration: 1.6 + i * 0.25, yoyo: true, repeat: -1, ease: 'sine.inOut' })));
    return h + 8;
  }

  /** Picture on the left, a gold title and one short line. Returns its height. */
  private tipRow(box: ScrollBox, pic: Pic, title: string, text: string, y0: number, n: number): number {
    const iw = this.iw;
    const c = new Container();
    c.eventMode = 'none';
    const tx = 52;
    const tt = bodyText(title, 16, C.goldLight, { fontWeight: '700' });
    tt.position.set(tx, 5);
    const f = flow(text, iw - tx - 6, 14, C.text);
    f.c.position.set(tx, 26);
    const h = Math.max(50, 30 + f.h + 4);
    if (n % 2 === 0) c.addChild(new Graphics().roundRect(0, 0, iw, h, 8).fill({ color: 0xffffff, alpha: 0.045 }));
    const o = pic(36);
    o.position.set(24, h / 2);
    c.addChild(o, tt, f.c);
    c.position.set(0, y0);
    box.inner.addChild(c);
    return h + 3;
  }

  /** Two columns of small pictures with a few words each. Returns its height. */
  private grid(box: ScrollBox, items: { pic: Pic; text: string }[], y0: number): number {
    const iw = this.iw;
    const cw = iw / 2;
    let y = y0;
    for (let i = 0; i < items.length; i += 2) {
      let rh = 34;
      const cells = items.slice(i, i + 2).map((it, k) => {
        const c = new Container();
        c.eventMode = 'none';
        const o = it.pic(28);
        o.position.set(16, 0);
        const f = flow(it.text, cw - 40, 13, C.text);
        f.c.position.set(34, -f.h / 2);
        c.addChild(o, f.c);
        rh = Math.max(rh, f.h + 8);
        c.x = k * cw;
        return c;
      });
      for (const c of cells) {
        c.y = y + rh / 2;
        box.inner.addChild(c);
      }
      y += rh + 2;
    }
    return y - y0 + 4;
  }

  /** Pictures with + / = / › between them and a caption: a little recipe. Returns its height. */
  private recipe(box: ScrollBox, items: Pic[], ops: string[], caption: string, y0: number, cards: number, pic?: number): number {
    const iw = this.iw;
    const c = new Container();
    c.eventMode = 'none';
    const n = items.length;
    const opW = 20;
    // trailing cards are drawn full height, the pictures before them smaller
    const CARD = 96;
    const sizes = items.map((_, i) => (i >= n - cards ? CARD : pic ?? (cards ? 50 : 46)));
    const widths = sizes.map((sz, i) => (i >= n - cards ? sz * 0.7 : sz));
    const size = Math.max(...sizes);
    const total = widths.reduce((a, b) => a + b, 0) + ops.length * (opW + 6);
    let x = (iw - total) / 2;
    const h = size + 4;
    items.forEach((p, i) => {
      const o = p(sizes[i]);
      o.position.set(x + widths[i] / 2, h / 2);
      c.addChild(o);
      x += widths[i] + 3;
      if (i < ops.length) {
        const t = headText(ops[i], 24, { fill: C.gold });
        t.anchor.set(0.5);
        t.position.set(x + opW / 2, h / 2);
        c.addChild(t);
        x += opW + 3;
      }
    });
    const cap = bodyText(caption, 13, C.textDim, { fontStyle: 'italic' });
    cap.anchor.set(0.5, 0);
    if (cap.width > iw) cap.scale.set(iw / cap.width);
    cap.position.set(iw / 2, h + 2);
    c.addChild(cap);
    c.position.set(0, y0 + 2);
    box.inner.addChild(c);
    return h + 26;
  }

  /** Big-number tiles (mana 2, hand 6...). Returns its height. */
  private stats(box: ScrollBox, items: { pic: Pic; value: string; caption: string }[], y0: number): number {
    const iw = this.iw;
    const n = items.length;
    const gap = 6;
    const tw = (iw - gap * (n - 1)) / n;
    const h = 84;
    items.forEach((it, i) => {
      const c = new Container();
      c.eventMode = 'none';
      c.addChild(new Graphics().roundRect(0, 0, tw, h, 10).fill({ color: 0x000000, alpha: 0.3 }).stroke({ width: 1.5, color: C.gold, alpha: 0.45 }));
      const o = it.pic(26);
      o.position.set(tw / 2 - 14, 22);
      const v = headText(it.value, 28, { fill: C.goldLight });
      v.anchor.set(0, 0.5);
      v.position.set(tw / 2 + 2, 22);
      const cap = flow(it.caption, tw - 8, 12, C.textDim, { center: true });
      cap.c.position.set(4, 44);
      c.addChild(o, v, cap.c);
      c.position.set(i * (tw + gap), y0 + 2);
      box.inner.addChild(c);
    });
    return h + 10;
  }

  /** Coloured pills in a row with an optional caption. Returns its height. */
  private chips(box: ScrollBox, items: { text: string; color: number }[], caption: string | undefined, y0: number): number {
    const iw = this.iw;
    const gap = 5;
    const cw = (iw - gap * (items.length - 1)) / items.length;
    items.forEach((it, i) => {
      const c = new Container();
      c.eventMode = 'none';
      c.addChild(new Graphics().roundRect(0, 0, cw, 28, 14).fill({ color: it.color, alpha: 0.18 }).stroke({ width: 1.5, color: it.color }));
      const t = bodyText(it.text, 13, it.color, { fontWeight: '700' });
      t.anchor.set(0.5);
      if (t.width > cw - 8) t.scale.set((cw - 8) / t.width);
      t.position.set(cw / 2, 14);
      c.addChild(t);
      c.position.set(i * (cw + gap), y0 + 4);
      box.inner.addChild(c);
    });
    let h = 36;
    if (caption) {
      const f = flow(caption, iw, 13, C.textDim, { center: true });
      f.c.position.set(0, y0 + h);
      box.inner.addChild(f.c);
      h += f.h + 4;
    }
    return h + 4;
  }

  /**
   * The Rune Trail acted out: three cards drop Fire, Fire, Water into the
   * slots, the two Fires pop as a "DOUBLE!", on a loop. Tap it for the chart
   * of all 14 runes. Returns its height.
   */
  private trailDemo(box: ScrollBox, y0: number): number {
    const iw = this.iw;
    const h = 92;
    const c = new Container();
    c.position.set(0, y0 + 2);
    c.addChild(new Graphics().roundRect(0, 0, iw, h, 12).fill({ color: 0x000000, alpha: 0.3 }).stroke({ width: 1.5, color: C.gold, alpha: 0.45 }));
    const slot = 44;
    const xs = [-1, 0, 1].map((k) => iw / 2 + k * (slot + 14));
    for (const sx of xs) c.addChild(new Graphics().circle(sx, 38, slot / 2 + 3).fill({ color: 0x000000, alpha: 0.4 }).stroke({ width: 1.5, color: C.goldDark }));
    const ids = ['fire', 'fire', 'water'];
    const runes = ids.map((id, i) => {
      const o = rune(id)(slot);
      o.position.set(xs[i], 38);
      o.alpha = 0;
      c.addChild(o);
      return o;
    });
    const word = headText('DOUBLE!', 30, { fill: 0xffd27a });
    word.anchor.set(0.5);
    word.position.set(iw / 2, 38);
    word.alpha = 0;
    c.addChild(word);
    const hint = bodyText('Tap for all 14 runes', 12, C.textDim, { fontStyle: 'italic' });
    hint.anchor.set(0.5);
    hint.position.set(iw / 2, h - 10);
    c.addChild(hint);
    for (const ch of c.children) ch.eventMode = 'none';
    const tl = gsap.timeline({ repeat: -1, repeatDelay: 0.8 });
    runes.forEach((o, i) => {
      tl.fromTo(o, { alpha: 0, y: 6 }, { alpha: 1, y: 38, duration: 0.3, ease: 'back.out(2)' }, 0.2 + i * 0.5);
    });
    tl.to([runes[0], runes[1]], { x: iw / 2, duration: 0.3, ease: 'power2.in' }, 2);
    tl.to([runes[0].scale, runes[1].scale], { x: 1.5, y: 1.5, duration: 0.2 }, 2.3);
    tl.to([runes[0], runes[1]], { alpha: 0, duration: 0.15 }, 2.5);
    tl.fromTo(word, { alpha: 0 }, { alpha: 1, duration: 0.15 }, 2.5);
    tl.fromTo(word.scale, { x: 0.6, y: 0.6 }, { x: 1, y: 1, duration: 0.3, ease: 'back.out(3)' }, 2.5);
    tl.to(runes[2], { alpha: 0.25, duration: 0.2 }, 2.4);
    tl.to([word, runes[2]], { alpha: 0, duration: 0.3 }, 3.4);
    tl.set([runes[0], runes[1]], { x: (_i: number, t: Container) => xs[runes.indexOf(t)] }, 3.8);
    tl.set([runes[0].scale, runes[1].scale], { x: 1, y: 1 }, 3.8);
    this.loops.push(tl);
    c.eventMode = 'static';
    c.cursor = 'pointer';
    c.hitArea = new Rectangle(0, 0, iw, h);
    c.label = 'helpTrail';
    c.on('pointertap', (e) => {
      e.stopPropagation();
      if (box.dragged()) return;
      popup(this, (b, w) => {
        const t = headText('Rune Trail', 24);
        t.anchor.set(0.5, 0);
        t.position.set(w / 2, 0);
        b.addChild(t);
        const ch = trailChart(w, 13);
        ch.position.set(0, 34);
        b.addChild(ch);
        return ch.chartH + 34;
      }, [{ label: 'Got it', tone: 'green' }]);
    });
    box.inner.addChild(c);
    return h + 8;
  }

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
