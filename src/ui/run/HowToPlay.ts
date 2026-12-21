// How to play: the (?) Help button in the title screen's top bar. One
// scrolling panel of short rules, with the game's own mana, hand and Block
// icons drawn inline, and Khen's signature at the bottom.

import { MASTERY } from '../../game/mastery';
import { Container, Graphics, Sprite, Text } from 'pixi.js';
import { CONFIG } from '../../game/data';
import { PORTAL } from '../../game/portalMath';
import { RIVAL } from '../../game/rival';
import { DAILY } from '../../game/daily';
import { SPELL_STEPS, STARTER_STEPS } from '../../game/evolve';
import { FAMILIAR_EVO } from '../../game/familiarEvo';
import { FAMILIAR_EVENT_PICKS, SHOP_FAMILIARS, familiarPrice } from '../../game/run';
import { C, FONT_SIGN, bodyText, headText } from '../theme';
import { Ctx, RT, SCREEN_BG, divider, panel } from './kit';
import { PageScreen, ScrollBox } from './widgets';

/** Inline icon tokens: {mana}, {hand}, {block}. */
const ICONS: Record<string, string> = { mana: 'hud_mana', hand: 'hud_deck', block: 'icon_block' };

type Block = { kind: 'head' | 'text' | 'bullet' | 'label'; text: string };

function rules(): Block[] {
  const c = CONFIG;
  const ev = c.evolve_cost;
  const gr = c.evolve_grand_runes;
  return [
    { kind: 'head', text: 'Welcome to Peak Magic! Everpeak awaits, so does your destiny.' },
    { kind: 'label', text: 'Goal' },
    { kind: 'text', text: 'Survive Years 1, 2 and 3, then beat Cleverdore at graduation.' },
    { kind: 'label', text: 'Each run' },
    {
      kind: 'text',
      text: 'Pick an origin, a wand and a house, then walk the map. Gather materials, craft runes, and combine 2-3 runes into spells. Spells are your cards and reset every run.',
    },
    { kind: 'bullet', text: "Your deck starts with your house card and your origin's 3 cards, plus 2 more of your portrait's own card." },
    { kind: 'label', text: 'Battle' },
    { kind: 'bullet', text: `Start with ${c.start_mana} {mana}, gain +${c.mana_per_turn} {mana} each turn. Unspent {mana} carries over.` },
    { kind: 'bullet', text: `Draw: if your {hand} has fewer than ${c.draw_when_low} cards, draw up to ${c.draw_when_low}. Otherwise draw ${c.draw_per_turn}.` },
    { kind: 'bullet', text: `Max {hand}: ${c.max_hand} cards. Max ${c.max_plays_per_turn} cards played per turn.` },
    { kind: 'bullet', text: '{block} soaks damage first.' },
    { kind: 'bullet', text: 'Tap enemy intent to see its next move.' },
    { kind: 'bullet', text: 'Tap enemy body to see the battle log.' },
    { kind: 'bullet', text: 'Some enemies Resist a status (half damage: half the stacks, or Bleed 1 per stack) or are Prone to one (twice damage: double the stacks, or Bleed 4 per stack). Tap the tags under their HP bar.' },
    { kind: 'bullet', text: 'Mana, draw and hand size can be upgraded later in the run.' },
    { kind: 'label', text: 'Evolution' },
    { kind: 'bullet', text: `Each play or event cast counts as a use. After ${SPELL_STEPS.join(', ')} uses (starter cards ${STARTER_STEPS.join(', ')}) a card is ready for its next level.` },
    { kind: 'bullet', text: `Evolving costs gold: Lv 2 ${ev['2']}, Lv 3 ${ev['3']}, Lv 4 ${ev['4']}. At Lv 3 pick Power or Flow.` },
    { kind: 'bullet', text: `Grand Spells also spend runes from their own recipe: Lv 2 ${gr['2']}, Lv 3 ${gr['3']}, Lv 4 ${gr['4']}. Any mix of those runes counts.` },
    { kind: 'bullet', text: 'Not enough gold or runes? The card stays ready. Tap it in your deck to evolve it later. Each copy of a card has its own uses and level.' },
    { kind: 'label', text: 'Mastery' },
    { kind: 'bullet', text: `Mastery is a permanent level, M1 to M${MASTERY.max_level}, bought with COIN in the Library on the main menu. It stays in every run.` },
    { kind: 'bullet', text: `At the start of your turn, each mastered card in your hand has a ${MASTERY.chance_per_level}% chance per level to fire its passive (M${MASTERY.max_level}: ${MASTERY.chance_per_level * MASTERY.max_level}%). Fire Burns, Water gives Block, Light heals, and so on.` },
    { kind: 'bullet', text: `The passive gets stronger at M${MASTERY.band_b} and M${MASTERY.band_c}. Zoom in on a card to see its Mastery.` },
    { kind: 'bullet', text: `Each card has a Mastery XP bar. Every play gives that card ${MASTERY.xp_per_use.normal} XP on Normal, and a won run gives every card in your deck ${MASTERY.xp_per_win.normal} XP. Harder difficulties give more. M${MASTERY.max_level} needs ${MASTERY.xp_total[MASTERY.max_level - 1]} XP. The bar must be full before you can buy the next level.` },
    { kind: 'label', text: 'Relics' },
    { kind: 'bullet', text: 'Elites drop a relic. Each Year boss lets you pick 1 of 3, and some events give one.' },
    { kind: 'bullet', text: 'At a rest site you can craft a relic from 6 different runes. Some origins start with one.' },
    { kind: 'bullet', text: 'Relics give a passive bonus for the rest of the run. Tap a relic in battle to read it.' },
    { kind: 'label', text: 'Wands' },
    { kind: 'bullet', text: 'Each wand has a passive bonus and an active skill.' },
    { kind: 'bullet', text: 'Tap the wand button on the map to use its skill: heal, gold, a potion, remove a card, or a boost for your next fight. Once per Year.' },
    { kind: 'label', text: 'Familiars' },
    {
      kind: 'bullet',
      text: `Pick 1 of ${FAMILIAR_EVENT_PICKS} at a Familiar Den (3 in Year 1, one on every route), paying with max HP, runes or a Grand Spell. Shops sell ${SHOP_FAMILIARS} for ${familiarPrice()} gold each.`,
    },
    { kind: 'bullet', text: 'One familiar at a time helps you in battle. A new one replaces the old.' },
    { kind: 'bullet', text: 'Familiars last for this run only.' },
    {
      kind: 'bullet',
      text: `Evolution: each familiar evolves twice, into new forms with their own names and bigger numbers. Each fight won with a familiar gives it ${FAMILIAR_EVO.xp_per_fight.normal} XP on Normal, and a won run ${FAMILIAR_EVO.xp_per_win.normal} XP (more on harder difficulties). At ${FAMILIAR_EVO.xp_total[0]} and ${FAMILIAR_EVO.xp_total[1]} XP you can unlock the 2nd form for ${FAMILIAR_EVO.cost[0]} COIN and the 3rd for ${FAMILIAR_EVO.cost[1]} COIN in the Bestiary.`,
    },
    { kind: 'bullet', text: 'In a run a familiar always joins in its 1st form. At each new Year it evolves once, up to the form you unlocked.' },
    { kind: 'label', text: 'Titles' },
    { kind: 'bullet', text: 'Every milestone grants a title at Diamond. Each title has a small passive.' },
    { kind: 'bullet', text: 'Pick your title on the title screen, above the Play button.' },
    { kind: 'label', text: 'The Portal' },
    { kind: 'bullet', text: `Something sleeps under Everpeak, behind a door with ${PORTAL.hp.toLocaleString('en-US')} HP. Tap the Portal under the Store to see it.` },
    { kind: 'bullet', text: 'Every win cracks it: your biggest single hit that run (Poison, Burn and Bleed count) x run time (x3 under 15 min, down to x0.5 at 30+) x difficulty (Easy x0.5 to Nightmare x2). Draft wins count as Normal.' },
    { kind: 'bullet', text: 'Once the Door breaks and every Achievements cell is cleared, Corrupted mode opens left of the Play button.' },
    { kind: 'label', text: 'Draft' },
    { kind: 'bullet', text: 'Tap Draft on the title screen. One run a day, the same spells and map for everyone: Normal, the day\'s house, no house card.' },
    { kind: 'bullet', text: `First draft ${DAILY.draft.length} spells, 1 of ${DAILY.offers} each round (${DAILY.draft.filter((k) => k === 'normal').length} spells, then ${DAILY.draft.filter((k) => k === 'grand').length} Grand Spells), added to your basic spells. Then climb all 3 Years on short maps with no gathering and no events. Foes drop gold, relics and potions, but no materials.` },
    { kind: 'bullet', text: `A win pays ${DAILY.coin_mult}x COIN and locks the challenge until tomorrow. Lost? Try again as often as you like.` },
    { kind: 'bullet', text: `Streak: Draft wins on days in a row. Each streak day adds +${DAILY.streak_pct}% COIN (up to +${DAILY.streak_max_pct}%). Losing doesn't break it; a day with no win does.` },
    { kind: 'label', text: 'Duel' },
    { kind: 'bullet', text: `Tap Duel under the Portal, then Start new (or Continue your run). Each day a different house master waits (the houses take turns at midnight).` },
    { kind: 'bullet', text: `A run starts with ${RIVAL.start_spirit} Spirit (this mode's own money). The Shop holds ${RIVAL.shop_size} cards for the run, the 3 basics plus cards from the whole collection, locked ones too, and gets ${RIVAL.shop_per_win} more after each win: Grand Spell ${RIVAL.prices.grand}, spell ${RIVAL.prices.spell}, house card ${RIVAL.prices.house}, basic ${RIVAL.prices.basic} Spirit. You start with Basic Attack, Zap and Ward; what you buy joins them.` },
    { kind: 'bullet', text: `Remove card in the Shop: ${RIVAL.remove} Spirit per card, any card, as often as you like (at least 1 card stays).` },
    { kind: 'bullet', text: `At the top of the Shop: +1 Mana, +1 Draw and +1 Hand (${RIVAL.boosts.mana} Spirit each, once a run), for every duel of the run.` },
    { kind: 'bullet', text: `Upgrade a bought card one level at a time: Lv2 ${RIVAL.upgrade['2']}, Lv3 ${RIVAL.upgrade['3']}, Lv4 ${RIVAL.upgrade['4']} Spirit.` },
    { kind: 'bullet', text: `Beat Easy, Normal, Hard, then Nightmare (the master's cards Lv1 to Lv4). Wins pay ${RIVAL.tiers.map((t) => `${t.name} ${t.spirit ? `${t.spirit} Spirit + ` : ''}${t.coin} COIN`).join(', ')}, replays too. Lost? Retry at once. Beating Nightmare ends the run.` },
    { kind: 'bullet', text: 'Any Duel win puts a gold dot on that day in the Duel calendar. Win on days in a row to grow your Duel streak.' },
    { kind: 'bullet', text: `Both sides have ${RIVAL.hp} HP and you go first: ${RIVAL.start_mana} mana, then +${RIVAL.mana_per_turn} each turn. No relics, familiars, titles, wands or Mastery.` },
    { kind: 'label', text: 'Store' },
    { kind: 'text', text: 'Spend COIN in the Store: wands, origins, house cards, Grand Spell recipes.' },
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
    if (m && ICONS[m[1]]) {
      const s = new Sprite(RT(ICONS[m[1]]));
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

export class HowToPlayScene extends PageScreen {
  constructor(ctx: Ctx, onExit: () => void) {
    super(ctx, SCREEN_BG.help, onExit, 0.6);
    this.build();
  }

  build(): void {
    this.clear();
    const y0 = this.header('How to play') + 14;
    const pw = Math.min(this.W - 28, 560);
    const px = (this.W - pw) / 2;
    const ph = this.H - y0 - 16;
    const bg = panel(pw, ph, 12, 0.92);
    bg.position.set(px, y0);
    bg.eventMode = 'none';
    this.body.addChild(bg);

    const pad = 18;
    const iw = pw - pad * 2;
    const box = new ScrollBox(iw, ph - 24);
    box.position.set(px + pad, y0 + 12);
    this.body.addChild(box);

    let y = 6;
    for (const b of rules()) {
      if (b.kind === 'head') {
        const f = flow(b.text, iw, 18, C.text, { center: true });
        f.c.position.set(0, y);
        box.inner.addChild(f.c);
        y += f.h + 10;
        const d = divider(iw);
        d.position.set(iw / 2, y);
        d.eventMode = 'none';
        box.inner.addChild(d);
        y += 14;
      } else if (b.kind === 'label') {
        const t = headText(b.text, 22);
        t.anchor.set(0, 0);
        t.position.set(0, y + 8);
        t.eventMode = 'none';
        box.inner.addChild(t);
        y += 36;
      } else if (b.kind === 'text') {
        const f = flow(b.text, iw, 18, C.text);
        f.c.position.set(0, y);
        box.inner.addChild(f.c);
        y += f.h + 4;
      } else {
        const dot = new Graphics().circle(5, 12, 3.5).fill(C.gold);
        dot.position.set(0, y);
        dot.eventMode = 'none';
        box.inner.addChild(dot);
        const f = flow(b.text, iw - 18, 18, C.text);
        f.c.position.set(18, y);
        box.inner.addChild(f.c);
        y += f.h + 6;
      }
    }

    // closing note and signature
    y += 14;
    const d = divider(iw);
    d.position.set(iw / 2, y);
    d.eventMode = 'none';
    box.inner.addChild(d);
    y += 16;
    const end = flow('Have fun! I hope you enjoy the game as much as I do!', iw, 19, C.goldLight, { bold: true, center: true });
    end.c.position.set(0, y);
    box.inner.addChild(end.c);
    y += end.h + 4;
    const sign = new Text({ text: 'Khen', style: { fontFamily: FONT_SIGN, fontSize: 23, fill: C.gold, padding: 10 } });
    sign.anchor.set(1, 0);
    sign.position.set(iw - 6, y);
    sign.eventMode = 'none';
    box.inner.addChild(sign);
    y += sign.height + 10;
    box.setContentHeight(y);
  }
}
