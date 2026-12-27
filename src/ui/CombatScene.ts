import { Container, FederatedPointerEvent, Graphics, Rectangle, Sprite, Text } from 'pixi.js';
import gsap from 'gsap';
import { stageColor } from '../game/familiarEvo';
import { Combat, type CardInst, type FightStats, type FxEvent, type Side } from '../game/engine';
import { meta, type Tier } from '../game/meta';
import { masteryBox } from './masteryBox';
import { ORIGINS, RELIC_BY_ID, STATUSES, cardDef, familiarAt, levelsAhead } from '../game/data';
import { combatBg, faceTex, iconFor, inkReady, loadInkArt, painted, T } from './assets';
import { RUNE_BY_ID } from '../game/craft';
import { CARD_H, CARD_W, CardView } from './CardView';
import { cardKeys, glossary, richBody } from './richText';
import { EnemyView } from './EnemyView';
import { playFatality } from './fatality';
import { enemyFaces } from './storyArt';
import { enemyTraits } from '../game/traits';
import { burst, flashAt, floatText, lightning, projectile, shake, slash, wait } from './fx';
import { Button, IconChip, IntentView, PileTile, StatusRow, Tooltip, TopBar, intentDescription, panel, roundButton, turnBanner } from './hud';
import { C, FONT_HEAD, bodyText, headText, hex, numText } from './theme';
import { onBack } from './back';
import { confirmBox } from './confirm';
import { sfx } from '../audio/audio';
import { statusSound } from '../audio/synth';
import { openSettings } from './SettingsPanel';
import { buzz, isBigHit } from '../haptics';
import { warningsOn } from '../warnings';
import { POTION_BY_ID } from '../game/potions';
import { potionColor, potionIcon, potionSlot } from './potionArt';
import { relicTex } from './run/kit';
import { ScrollBox } from './run/widgets';
import { inspectCard } from './run/overlays';
import { evoDock, evoPanelsEnd, evoStrip } from './evoStrip';
import { relicColumn } from './relicColumn';
import { familiarFigure, stageSymbol } from './familiarArt';
import { completesMatch, trailRune } from '../game/trail';
import { TrailView, trailChart } from './trailView';
import { castLine, dmgLine, hasActivity } from './battleLog';
import { has as artHas } from './assets';
import { TITLE_BY_ID } from '../game/titles';
import type { Op } from '../game/types';
import { ads } from '../ads';
import type { FamiliarStage } from '../game/types';
import { familiarShort } from '../game/familiarText';
import { TUTORIAL_HAND, nextTutorialStep, tutorialText, type TutorialStep } from '../game/tutorial';
import { BattleCoach, type CoachStep, type Spot } from './BattleCoach';

export interface FightSetup {
  enemyId: string;
  /** Corrupted mode: dream-twisted foes (stronger), Dreaming Cleverdore. */
  corrupted?: boolean;
  /** Corrupted level (1-3). */
  corruptedLevel?: number;
  /** A painting to fight in instead of the act's hall (loaded by the caller). */
  bgName?: string;
  /** The run's storyline version of the enemy's painting, e.g. bobby_star (default: enemyId's own). */
  enemyArt?: string;
  deck: string[];
  hp: number;
  maxHp: number;
  index: number;
  total: number;
  seed?: number;
  /** Run mode: relics in play, the opening banner and the result screen's words. */
  relics?: string[];
  /** Player portrait id (run.face). */
  face?: string;
  /** Boss bonus picks (extra_mana, extra_draw, max_hand) and your house (for Cleverdore). */
  mods?: Record<string, number>;
  house?: string;
  /** Difficulty (scales enemy HP and damage) and origin (its passive). */
  tier?: Tier;
  origin?: string;
  /** Gravewatch: HP the once-per-run save brings you back with (0 = none left). */
  deathSave?: number;
  /** The title you hold (milestone reward) and its passive. */
  title?: string;
  /** Quick fights only: the enemy starts at this HP. */
  foeHp?: number;
  /** Your familiar (data/familiars.json). */
  familiar?: string;
  /** Its evolution stage this run (0 Base, 1 PRO, 2 MAX). */
  familiarStage?: FamiliarStage;
  /** The run's gold (some Grand Spells spend or win it). */
  gold?: number;
  /** Spell Mastery levels by card id (default: the saved ones, meta.mastery). */
  mastery?: Record<string, number>;
  banner?: string;
  /** Potion belt: what is on it, how many slots, and a call when one is used up (the run drops it). */
  potions?: string[];
  potionSlots?: number;
  onPotion?: (slot: number) => void;
  result?: { winText: string; winButton: string; loseText: string; loseButton: string };
  /** Rewarded-ad revive still unused this run: a lost fight offers "Watch ad to revive" when an ad is ready. */
  adRevive?: boolean;
  /** Called the moment an ad revive is earned (the run marks it used and saves). */
  onAdRevive?: () => void;
  /** Duel: the foe is a house master playing these cards (its own art, else its crest; both sides config rival.hp). */
  duel?: { house: string; name: string; deck: string[]; intro?: string };
  /** A wand's "next fight" active skill (fight-start effects). */
  buff?: Op[];
  /** Settings shows a red "Abandon" button with this label (Khen 2026-12-19); runs after a confirm. */
  abandon?: { label: string; onConfirm: () => void };
  /** The first battle's tutorial: a chosen first hand and the coach. onDone runs once it is finished or skipped. */
  tutorial?: { onDone: () => void };
}

const HAND_SCALE = 0.27;
/** Hero status icons: two rows above the dashboard. */
const STATUS_SIZE = 26;
const STATUS_GAP = 4;
const DRAG_SCALE = 0.36;
const INSPECT_SCALE = 0.6;
/** Stop every tween on a display object, then destroy it. */
function kill(o: Container): void {
  if (o.destroyed) return;
  gsap.killTweensOf(o);
  gsap.killTweensOf(o.scale);
  o.destroy({ children: true });
}

const TYPE_COLOR: Record<string, number> = { spell: 0xffa040, ward: 0x6ab4ff, growth: 0x7ee07a, jinx: 0xc07aff };

/** Crafted spells fly in their (attacking) rune's colour; other cards by type. */
function castColor(def: CardInst['def'] | undefined): number {
  const rune = def?.runes?.find((r) => RUNE_BY_ID[r]?.group === 'base') ?? def?.runes?.[0];
  if (rune && RUNE_BY_ID[rune]) return parseInt(RUNE_BY_ID[rune].color.slice(1), 16);
  return TYPE_COLOR[def?.type ?? 'spell'] ?? 0xffa040;
}


/** The icon for what a Mastery passive did: its status, or Block/Armor/heal/draw/mana/damage. */
function masteryIcon(op: string, status?: string) {
  if (status) return iconFor(status);
  const name = { block: 'icon_block', armor: 'icon_armor', strip_armor: 'icon_armor', heal: 'intent_heal', draw: 'hud_deck', mana: 'hud_mana', hit: 'intent_attack' }[op];
  return name && artHas(name) ? T(name) : iconFor('buff');
}

/** One fight, drawn and animated. Owns its own layers and input. */
export class CombatScene extends Container {
  readonly W: number;
  readonly H: number;
  readonly top: number;
  private combat: Combat;
  private setup: FightSetup;
  private onDone: (win: boolean, hp: number, plays: Record<number, number>, deathSaved: boolean, stats: FightStats) => void;

  // layers
  private bg = new Container();
  private world = new Container();
  private fxLayer = new Container();
  private hud = new Container();
  private handLayer = new Container();
  /** The bottom dashboard sits over the hand, so the cards tuck in behind it. */
  private dash = new Container();
  /** A dragged or cast card is lifted above the dashboard. */
  private dragLayer = new Container();
  private frontFx = new Container();
  readonly overlay = new Container();
  /** The tutorial's coach (first battle only): what it has taught, and the card or button it waits for. */
  private coach: BattleCoach | null = null;
  private taught = new Set<TutorialStep>();
  private coachOn: { step: TutorialStep; uid?: number } | null = null;
  private tipLayer = new Container();

  private enemy!: EnemyView;
  /** Boss phases shown so far (each may bring its own face). */
  private phasesShown = 0;
  /** The enemy's HP plus Armor when the fight starts. */
  private enemyTough = 0;
  private topBar!: TopBar;
  private intent!: IntentView;
  private tooltip!: Tooltip;
  private playerStatus!: StatusRow;
  private pStatusArea!: Container;
  private hpText!: Text;
  private manaText!: Text;
  private manaGem!: Container;
  private deckChip!: PileTile;
  private discardChip!: PileTile;
  /** Small row over the dashboard: mana per turn, draw per turn, max hand size. */
  private statTexts: { mana: Text; draw: Text; hand: Text; plays: Text } | null = null;
  private endBtn!: Container;
  private endGlow!: Graphics;
  private portrait!: Container;
  /** Your familiar's badge beside the portrait, and its turns-left chip. */
  private famBadge: Container | null = null;
  private famCount: Container | null = null;
  private pBlock!: IconChip;
  private pArmor!: IconChip;
  private castZone!: Graphics;
  /** Potion belt: a column of slots on the left, under the enemy bar. */
  private belt: string[] = [];
  private beltLayer = new Container();
  /** Relics: a column on the right, mirroring the potion belt. */
  private relicLayer = new Container();

  /** Rune Trail: yours over the hand, the master's under its deck in a Duel. */
  private trails: Partial<Record<Side, TrailView>> = {};

  private cards: CardView[] = [];
  private busy = true;
  private drag: {
    card: CardView;
    start: { x: number; y: number };
    off: { x: number; y: number };
    moved: boolean;
    hist: { y: number; t: number }[];
  } | null = null;
  private inspecting: { view: CardView; source: CardView; layer: Container } | null = null;
  private shown = { pHp: 0, pMax: 0, mana: 0 };

  /** Extra logical width visible on each side (wide screens), so backgrounds can bleed into it. */
  readonly ext: number;
  /** The strip below H, behind the phone's back / home buttons (see Ctx.foot). */
  readonly foot: number;

  constructor(W: number, H: number, safeTop: number, ext: number, foot: number, setup: FightSetup, onDone: (win: boolean, hp: number, plays: Record<number, number>, deathSaved: boolean, stats: FightStats) => void) {
    super();
    this.ext = Math.max(0, ext);
    this.foot = foot;
    this.W = W;
    this.H = H;
    this.top = safeTop;
    this.setup = setup;
    this.onDone = onDone;
    this.combat = new Combat(setup.enemyId, { deck: setup.deck, playerHp: setup.hp, playerMaxHp: setup.maxHp, seed: setup.seed, relics: setup.relics, tier: setup.tier, origin: setup.origin, mods: setup.mods, house: setup.house, deathSave: setup.deathSave, title: setup.title, familiar: setup.familiar, familiarStage: setup.familiarStage, corrupted: setup.corrupted, corruptedLevel: setup.corruptedLevel, mastery: setup.mastery ?? meta().mastery, duel: setup.duel, buff: setup.buff, gold: setup.gold, opening: setup.tutorial ? TUTORIAL_HAND : undefined });
    if (setup.foeHp) this.combat.enemy.hp = Math.min(setup.foeHp, this.combat.enemy.hp);
    this.addChild(this.bg, this.world, this.hud, this.handLayer, this.dash, this.dragLayer, this.frontFx, this.overlay, this.tipLayer);
    this.world.addChild(this.fxLayer);
    if (setup.tutorial) {
      this.coach = new BattleCoach(W, H, this.ext, safeTop, () => this.coachNext(), () => this.endCoach());
      this.coach.visible = false;
      this.addChildAt(this.coach, this.getChildIndex(this.overlay));
    }
    // The scene listens to every tap (hitArea covers the screen), which makes
    // Pixi hit-test everything inside it. Art and effects must not catch taps,
    // or a tap on the enemy lands on them instead (the invisible cast-zone hint
    // covered the enemy).
    for (const l of [this.bg, this.fxLayer, this.frontFx]) l.eventMode = 'none';
    this.build();
    this.eventMode = 'static';
    this.hitArea = { contains: () => true };
    this.on('pointermove', (e) => this.onMove(e));
    this.on('pointerup', (e) => this.onUp(e));
    this.on('pointerupoutside', (e) => this.onUp(e));
    this.on('pointertap', () => this.tooltip.hide());
  }

  /** Kill every running tween in the scene before tearing it down. */
  override destroy(options?: Parameters<Container['destroy']>[0]): void {
    const walk = (o: Container): void => {
      gsap.killTweensOf(o);
      gsap.killTweensOf(o.scale);
      for (const ch of o.children) walk(ch as Container);
    };
    walk(this);
    super.destroy(options);
  }

  // ================================================================ build
  private get footY(): number {
    return this.H - 328;
  }
  private get handY(): number {
    return this.H - 238;
  }
  /** The foe's name (Corrupted Cleverdore is Dreaming Cleverdore). */
  private get enemyName(): string {
    return this.setup.corrupted && this.setup.enemyId === 'cleverdore' ? 'Dreaming Cleverdore' : this.combat.enemyDef.name;
  }
  private get playY(): number {
    return this.H - 342;
  }
  private get portraitPos(): { x: number; y: number } {
    return { x: 54, y: this.H - 54 };
  }

  private build(): void {
    const { W, H } = this;
    // background, cover-fit and extended for wide screens
    const bg = new Sprite(this.setup.bgName && artHas(this.setup.bgName) ? T(this.setup.bgName) : combatBg(this.combat.enemyDef.act, this.combat.enemyDef.tier));
    bg.anchor.set(0.5, 0.62);
    // dim the painting a touch so the enemy pops
    bg.tint = 0xc4c4c4;
    const s = Math.max((W + this.ext * 2) / bg.texture.width, H / bg.texture.height) * 1.04;
    bg.scale.set(s);
    bg.position.set(W / 2, this.footY);
    this.bg.addChild(bg);

    // cast zone hint (shown while dragging)
    this.castZone = new Graphics();
    this.castZone.rect(-200, this.top, W + 400, this.playY - this.top).fill({ color: 0x8affff, alpha: 0.05 });
    this.castZone.rect(-200, this.playY - 2, W + 400, 3).fill({ color: 0x8affff, alpha: 0.5 });
    this.castZone.alpha = 0;
    this.castZone.eventMode = 'none';
    this.world.addChild(this.castZone);

    // enemy
    const def = this.combat.enemyDef;
    const size = Math.min(330, Math.max(240, this.footY - this.top - 150));
    this.enemyTough = this.combat.enemy.hp + this.combat.enemy.armor;
    this.enemy = new EnemyView(this.setup.enemyId, def.anim, size, W - 20, this.enemyArt());
    if (this.fatal) void loadInkArt([this.enemy.painting, ...enemyFaces(this.enemy.painting)]);
    this.enemy.position.set(W / 2, this.footY);
    this.enemy.eventMode = 'static';
    this.enemy.cursor = 'pointer';
    this.enemy.on('pointertap', (e) => {
      e.stopPropagation();
      sfx('intent');
      this.showHistory();
    });
    this.world.addChildAt(this.enemy, 0);

    // intent over the enemy's head
    this.intent = new IntentView(() => {
      if (this.combat.duel) return void this.showMasterCards();
      const a = this.combat.nextAction();
      this.tip('Intent', intentDescription(this.combat.intentParts(a), a.name), 'NEXT TURN', 0xff9a7a);
    });
    this.world.addChild(this.intent);

    // top bar
    this.topBar = new TopBar(W, this.enemyName, this.tip, () => this.showEnemyInfo());
    this.topBar.y = this.top + 8;
    this.hud.addChild(this.topBar);
    // starting Armor (Animated Armor, Rick) shows from the first turn
    this.topBar.setBlock(this.combat.enemy.block, this.combat.enemy.armor);
    // some enemies start with a status (Intangible on the Weeping Book Ghost)
    this.topBar.statuses.set({ ...this.combat.enemy.status });
    // Resist / Prone / Fast Recovery tags under the bar
    this.topBar.setTraits(enemyTraits(def), this.tip);

    // just above the enemy's head, but never higher than the slot allows, and
    // always clear of the skull crest: the top bar draws over the fight, so a
    // tall enemy's intent tucked under the crest could not be tapped
    // (and of the Resist / Prone tags right under it)
    const clearOfCrest = this.topBar.y + Math.max(this.topBar.crestBottom, this.topBar.traitsBottom) + 24 + 8;
    this.intent.position.set(W / 2, Math.max(clearOfCrest, this.footY - Math.min(size * 0.8 + 84, this.enemy.topOffset + 76)));

    this.buildBottom();
    this.belt = [...(this.setup.potions ?? [])];
    this.hud.addChild(this.beltLayer);
    this.buildBelt();
    this.hud.addChild(this.relicLayer);
    this.buildRelics();
    this.buildFamiliar();
    const trail = new TrailView(15, 40, false, () => this.showTrailChart());
    trail.position.set(W / 2, this.handY - (CARD_H * HAND_SCALE) / 2 - 24);
    trail.label = 'trail';
    this.hud.addChild(trail);
    this.trails.player = trail;
    // Duel: the master's deck, on the free relic column (no relics in a duel)
    if (this.setup.duel) {
      const tile = new PileTile('pile_draw', 40, () => this.showMasterCards());
      tile.setValue(this.setup.duel.deck.length);
      const p = this.relicPos(0);
      tile.position.set(p.x - 2, p.y + 12);
      this.hud.addChild(tile);
      const mt = new TrailView(11, 30, true, () => this.showTrailChart());
      mt.position.set(p.x, p.y + 92);
      this.hud.addChild(mt);
      this.trails.enemy = mt;
    }

    this.tooltip = new Tooltip(W - 24);
    this.tooltip.x = 12;
    this.tooltip.baseY = this.top + 8;
    this.tipLayer.addChild(this.tooltip);
  }

  private buildBottom(): void {
    const { W, H } = this;
    // carved wood dashboard (390x110), extended with plain wood on wide screens
    const dashTop = H - 110;
    const sides = new Graphics();
    for (const x of [-this.ext - 10, W]) {
      sides.rect(x, dashTop + 22, this.ext + 10, 100).fill(0x1a100a);
      sides.rect(x, dashTop + 22, this.ext + 10, 3).fill(0x6a4c32);
    }
    // plain dark wood on down behind the phone's back / home buttons
    if (this.foot) sides.rect(-this.ext - 10, H - 4, W + this.ext * 2 + 20, this.foot + 14).fill(0x1a100a);
    const board = new Sprite(T('dashboard'));
    // the painted dashboard's slot is 38% to 71% down the art: lowered 18 units,
    // its middle lands on H - 32, the line the mana gem and piles sit on
    board.position.set(0, dashTop + (painted('dashboard') ? 18 : 0));
    board.width = W;
    board.height = 110;
    this.dash.addChild(sides, board);

    // portrait in a bronze and teal ring (bottom left). The portrait art is a
    // square image masked to a circle, so real art can replace portrait.svg later.
    const pp = this.portraitPos;
    const D = 90;
    this.portrait = new Container();
    const por = new Sprite(faceTex(this.setup.face));
    por.anchor.set(0.5);
    por.width = por.height = D * 0.8;
    const mask = new Graphics().circle(0, 0, D * 0.37).fill(0xffffff);
    por.mask = mask;
    const ring = new Sprite(T('ring_portrait'));
    ring.anchor.set(0.5);
    ring.width = ring.height = D;
    this.portrait.addChild(por, mask, ring);
    this.portrait.position.set(pp.x, pp.y);
    this.portrait.eventMode = 'static';
    this.portrait.on('pointertap', (e) => {
      e.stopPropagation();
      if (ORIGINS[this.setup.origin ?? '']) this.showOrigin();
      else this.tip('You', `${this.combat.player.hp} of ${this.combat.player.maxHp} HP. Block is removed at the start of your turn; Armor stays.`, 'WIZARD', C.gold);
    });

    // HP in an iron shield, overlapping the ring's lower right
    const hpShield = new Sprite(T('hp_shield'));
    hpShield.anchor.set(0.5);
    hpShield.width = 36;
    hpShield.height = 43;
    // The painted dashboard's dark slot runs from 29% to 71% of its width (measured
    // on the art); HP, mana and the two piles sit inside it, mana in the middle.
    const slotX = (f: number): number => W * f;
    hpShield.position.set(slotX(0.36), H - 30);
    this.hpText = numText('', 22);
    this.hpText.position.set(slotX(0.36), H - 32);

    // all of the hero's statuses (Block and Armor first) sit in two rows just
    // above the portrait and end turn rings (their tops are at H - 99), between
    // them and the hand, so neither the rings nor the cards cover them
    this.pStatusArea = new Container();
    this.pStatusArea.position.set(14 + STATUS_SIZE / 2, H - 107 - STATUS_SIZE / 2);
    this.pBlock = new IconChip('block', STATUS_SIZE, C.block, () => this.tip('Block', STATUSES.block?.text ?? '', 'BUFF', 0x8ab8ff));
    this.pBlock.visible = false;
    this.pArmor = new IconChip('armor', STATUS_SIZE, C.armor, () => this.tip('Armor', STATUSES.armor?.text ?? '', 'BUFF', 0xc8d0dc));
    this.pArmor.visible = false;
    this.playerStatus = new StatusRow(STATUS_SIZE, this.tip, 1);
    this.pStatusArea.addChild(this.pBlock, this.pArmor, this.playerStatus);

    // mana medallion in the middle of the slot
    this.manaGem = new Container();
    const gem = new Sprite(T('mana_medallion'));
    gem.anchor.set(0.5);
    gem.width = gem.height = 50;
    this.manaGem.addChild(gem);
    this.manaText = numText('', 30);
    this.manaText.y = 1;
    this.manaGem.addChild(this.manaText);
    this.manaGem.position.set(slotX(0.5), H - 32);
    this.manaGem.eventMode = 'static';
    this.manaGem.on('pointertap', (e) => {
      e.stopPropagation();
      this.tip('Mana', 'Spend mana to cast cards. You get 2 on turn 1, then 1 more each turn. Unspent mana carries over.', 'RESOURCE', C.mana);
    });

    // discard pile at the slot's right end, draw pile beside the end turn button
    this.discardChip = new PileTile('pile_discard', 24, () =>
      this.tip('Discard pile', this.pileText(this.combat.discard, 'Shuffled back into your deck when the draw pile is empty.'), 'DECK', C.gold),
    );
    this.discardChip.position.set(slotX(0.605), H - 30);
    this.deckChip = new PileTile('pile_draw', 32, () =>
      this.tip('Draw pile', this.pileText(this.combat.draw, 'Cards left to draw, in random order.'), 'DECK', C.gold),
    );
    this.deckChip.position.set(slotX(0.68), H - 32);

    // end turn: hourglass in a bronze and teal ring (bottom right)
    this.endBtn = roundButton('btn_end_turn', D, () => this.tapEndTurn(), 'endTurn');
    this.endGlow = new Graphics().circle(0, 0, D / 2 + 2).stroke({ width: 8, color: 0x9affd0, alpha: 0.8 });
    this.endGlow.alpha = 0;
    this.endBtn.addChildAt(this.endGlow, 0);
    this.endBtn.position.set(W - pp.x, pp.y);

    // statuses last, so they draw over the rings if they ever touch
    this.dash.addChild(this.portrait, hpShield, this.hpText, this.manaGem, this.discardChip, this.deckChip, this.endBtn, this.pStatusArea);



    // mana per turn, draw per turn and max hand size: one small row on the
    // wood between the two rings, below the hero's statuses (their bottom is H - 107)
    this.dash.addChild(this.buildStatsRow());

    // settings cog, top right (above the enemy bar)
    const gear = roundButton('hud_gear', 32, () => openSettings(this.overlay, { W: this.W, H: this.H, ext: this.ext }, undefined, this.setup.abandon));
    gear.position.set(W - 26, this.top + 20);
    this.hud.addChild(gear);
  }

  // ================================================================ potions
  private static readonly BELT_R = 21;
  private static readonly BELT_GAP = 52;
  private get beltTop(): number {
    return this.top + 168;
  }
  private beltPos(slot: number): { x: number; y: number } {
    return { x: 28, y: this.beltTop + slot * CombatScene.BELT_GAP };
  }

  /** Familiar height on the battle screen (Khen 2026-12-21: 120% of the old 76). */
  private static readonly FAM_SIZE = 91;
  /**
   * Where the familiar stands (its feet): centred in the gap between the lowest potion
   * slot and the top of the hand (Khen 2026-12-21), never lower than the old floor.
   */
  private familiarPos(): { x: number; y: number } {
    const slots = Math.max(this.setup.potionSlots ?? 0, this.belt.length, 1);
    const S = CombatScene.FAM_SIZE;
    const beltBottom = this.beltPos(slots - 1).y + CombatScene.BELT_R;
    const cardTop = this.handY - (CARD_H * HAND_SCALE) / 2;
    const floor = this.handY - 150;
    const feet = Math.min(floor, (beltBottom + cardTop) / 2 + S / 2);
    if (feet - S >= beltBottom + 4) return { x: 50, y: feet };
    // with an extra potion slot (relics) there is no room under the belt: stand beside its lowest slots instead
    return { x: 28 + CombatScene.BELT_R + 12 + S / 2, y: floor };
  }

  private buildBelt(): void {
    for (const ch of this.beltLayer.removeChildren()) kill(ch as Container);
    const n = Math.max(this.setup.potionSlots ?? 0, this.belt.length);
    const r = CombatScene.BELT_R;
    for (let i = 0; i < n; i++) {
      const id = this.belt[i];
      const s = potionSlot(id, r);
      const p = this.beltPos(i);
      s.position.set(p.x, p.y);
      s.eventMode = 'static';
      s.cursor = 'pointer';
      s.hitArea = { contains: (x: number, y: number) => x * x + y * y < (r + 6) * (r + 6) };
      s.on('pointertap', (e) => {
        e.stopPropagation();
        if (id) this.openPotion(i);
        else this.tip('Potion belt', 'An empty slot. Elites, bosses, shops and events can give you potions. They are free to use and do not count as a card.', 'POTIONS', C.gold);
      });
      this.beltLayer.addChild(s);
    }
  }

  // ================================================================ relics
  private static readonly RELIC_R = 17;
  private static readonly RELIC_GAP = 40;
  /** Relics shown in the fight (the wand rides in the same list for the engine, but is not a relic). */
  private get relicIds(): string[] {
    return (this.setup.relics ?? []).filter((id) => !!RELIC_BY_ID[id]);
  }
  private relicPos(slot: number): { x: number; y: number } {
    return { x: this.W - 28, y: this.beltTop - 4 + slot * CombatScene.RELIC_GAP };
  }

  /** One relic in a dark ring with a gold edge, the same look as the map's relic row. */
  private relicIcon(id: string, r: number): Container {
    const s = new Container();
    const ring = new Graphics().circle(0, 0, r).fill(0x1a120e).stroke({ width: 2, color: C.gold });
    const ic = new Sprite(relicTex(id));
    ic.anchor.set(0.5);
    ic.width = ic.height = artHas(`relic_${id}`) ? r * 2 : r * 1.6;
    s.addChild(ring, ic);
    return s;
  }

  private buildFamiliar(): void {
    // your familiar: borderless, on the left under the potion belt and above the hand (Khen 2026-12-08)
    const fam = this.combat.familiar;
    if (fam) {
      const size = CombatScene.FAM_SIZE;
      const b = new Container();
      const stage = fam.stage ?? 0;
      const sym = stageSymbol(stage, 24);
      sym.position.set(size * 0.4, -12);
      b.addChild(familiarFigure(fam.id, size, false, stage), sym);
      const p = this.familiarPos();
      b.position.set(p.x, p.y);
      b.eventMode = 'static';
      b.cursor = 'pointer';
      b.hitArea = { contains: (x: number, y: number) => x > -size / 2 && x < size / 2 && y > -size - 6 && y < 6 };
      b.on('pointertap', (e) => {
        e.stopPropagation();
        sfx('intent');
        const n = this.combat.familiarIn();
        const when = n < 0 ? '' : n === 0 ? ' It acted this turn.' : ` It acts again in ${n} turn${n > 1 ? 's' : ''}.`;
        this.tip(fam.name, `${familiarShort(fam.text)}${when} It acts at the start of your turn, costs no mana and can't be hit.`, 'FAMILIAR', hex(fam.color), stageColor(fam.stage ?? 0));
      });
      this.famBadge = b;
      this.hud.addChild(b);
      this.refreshFamiliar();
    }
  }

  /** The small number on the familiar badge: turns until it acts again (hidden on its turn and for familiars that never act on a turn). */
  private refreshFamiliar(): void {
    const b = this.famBadge;
    if (!b) return;
    if (this.famCount) kill(this.famCount);
    this.famCount = null;
    const n = this.combat.familiarIn();
    if (n <= 0) return;
    const c = new Container();
    c.eventMode = 'none';
    c.addChild(numText(String(n), 18, C.goldLight));
    c.position.set(CombatScene.FAM_SIZE * 0.42, -CombatScene.FAM_SIZE * 0.95);
    b.addChild(c);
    this.famCount = c;
  }

  private tapRelic(o: Container, r: number, fn: () => void): void {
    o.eventMode = 'static';
    o.cursor = 'pointer';
    o.hitArea = { contains: (x: number, y: number) => x * x + y * y < (r + 6) * (r + 6) };
    o.on('pointertap', (e) => {
      e.stopPropagation();
      sfx('intent');
      fn();
    });
  }

  private showRelic(id: string): void {
    const r = RELIC_BY_ID[id];
    this.tip(r?.name ?? id, r?.text ?? '', 'RELIC', C.gold);
  }

  /** The relic column. When they do not all fit, the last slot opens the full list. */
  private buildRelics(): void {
    for (const ch of this.relicLayer.removeChildren()) kill(ch as Container);
    const ids = this.relicIds;
    const r = CombatScene.RELIC_R;
    // the column runs from the potion belt's line down to just above the hand
    const { shown, more: extra } = relicColumn(ids.length, this.relicPos(0).y, this.handY - 70 - r, CombatScene.RELIC_GAP);
    ids.slice(0, shown).forEach((id, i) => {
      const s = this.relicIcon(id, r);
      const p = this.relicPos(i);
      s.position.set(p.x, p.y);
      this.tapRelic(s, r, () => this.showRelic(id));
      this.relicLayer.addChild(s);
    });
    if (extra > 0) {
      const more = new Container();
      more.addChild(new Graphics().circle(0, 0, r).fill(0x1a120e).stroke({ width: 2, color: C.gold }));
      const n = numText(`+${extra}`, 17, C.gold);
      more.addChild(n);
      const p = this.relicPos(shown);
      more.position.set(p.x, p.y);
      this.tapRelic(more, r, () => this.openRelics());
      this.relicLayer.addChild(more);
    }
  }

  /** Every relic in a grid. Tap one for what it does; tap outside to close. */
  private openRelics(): void {
    this.tooltip.hide();
    const ids = this.relicIds;
    const layer = new Container();
    let closed = false;
    const close = (): void => {
      if (closed) return;
      closed = true;
      layer.eventMode = 'none';
      this.tooltip.hide();
      gsap.to(layer, { alpha: 0, duration: 0.15, onComplete: () => kill(layer) });
    };
    onBack(layer, close);
    const dim = new Graphics().rect(-this.ext - 10, -100, this.W + this.ext * 2 + 20, this.H + 200).fill({ color: 0x000000, alpha: 0.72 });
    dim.eventMode = 'static';
    dim.on('pointertap', close);
    layer.addChild(dim);
    const pw = this.W - 32;
    const cols = 6;
    const cell = (pw - 24) / cols;
    const r = Math.min(20, cell / 2 - 5);
    const rows = Math.ceil(ids.length / cols);
    const title = headText(`Relics (${ids.length})`, 30);
    title.position.set(pw / 2, 30);
    const box = new Container();
    const grid = new Container();
    ids.forEach((id, i) => {
      const s = this.relicIcon(id, r);
      s.position.set(12 + cell * ((i % cols) + 0.5), 62 + cell * (Math.floor(i / cols) + 0.5));
      this.tapRelic(s, r, () => this.showRelic(id));
      grid.addChild(s);
    });
    let y = 62 + rows * cell + 8;
    const hint = bodyText('Tap a relic to see what it does. Tap outside to close.', 13, C.textDim, { align: 'center', wordWrap: true, wordWrapWidth: pw - 40 });
    hint.anchor.set(0.5, 0);
    hint.alpha = 0.8;
    hint.position.set(pw / 2, y);
    y += hint.height + 14;
    const bg = panel(pw, y, 12, 0.97);
    bg.eventMode = 'static';
    bg.on('pointertap', () => this.tooltip.hide());
    box.addChild(bg, title, grid, hint);
    // below the tooltip's spot, so a relic's text never covers the grid
    box.position.set(16, Math.max(this.top + 150, (this.H - y) / 2));
    layer.addChild(box);
    // over banners and the like, but under the tooltip that a tapped relic opens
    this.tipLayer.addChildAt(layer, 0);
    gsap.from(layer, { alpha: 0, duration: 0.15 });
  }

  /** What every rune does on the Rune Trail. Tap outside to close. */
  private showTrailChart(): void {
    this.tooltip.hide();
    sfx('intent');
    const layer = new Container();
    let closed = false;
    const close = (): void => {
      if (closed) return;
      closed = true;
      layer.eventMode = 'none';
      gsap.to(layer, { alpha: 0, duration: 0.15, onComplete: () => kill(layer) });
    };
    onBack(layer, close);
    const dim = new Graphics().rect(-this.ext - 10, -100, this.W + this.ext * 2 + 20, this.H + 200).fill({ color: 0x000000, alpha: 0.72 });
    dim.eventMode = 'static';
    dim.on('pointertap', close);
    const pw = this.W - 32;
    const chart = trailChart(pw - 32);
    const ph = chart.chartH + 72;
    const box = new Container();
    const bg = panel(pw, ph, 12, 0.97);
    bg.eventMode = 'static';
    const title = headText('Rune Trail', 28);
    title.position.set(pw / 2, 30);
    chart.position.set(16, 54);
    box.addChild(bg, title, chart);
    // a short screen shrinks the chart to fit
    const k = Math.min(1, (this.H - this.top - 24) / ph);
    box.scale.set(k);
    box.position.set((this.W - pw * k) / 2, this.top + 12 + (this.H - this.top - 24 - ph * k) / 2);
    layer.addChild(dim, box);
    this.overlay.addChild(layer);
    gsap.from(layer, { alpha: 0, duration: 0.15 });
  }

  /** A potion's details with Drink / Throw (on your turn) and Cancel (just closes it). Tap outside closes it too. */
  private openPotion(slot: number): void {
    const id = this.belt[slot];
    const def = POTION_BY_ID[id];
    if (!def) return;
    this.tooltip.hide();
    sfx('intent');
    const layer = new Container();
    let closed = false;
    const close = (): void => {
      if (closed) return;
      closed = true;
      layer.eventMode = 'none';
      gsap.to(layer, { alpha: 0, duration: 0.15, onComplete: () => kill(layer) });
    };
    onBack(layer, close);
    const dim = new Graphics().rect(-this.ext - 10, -100, this.W + this.ext * 2 + 20, this.H + 200).fill({ color: 0x000000, alpha: 0.72 });
    dim.eventMode = 'static';
    dim.on('pointertap', close);
    layer.addChild(dim);
    const pw = this.W - 56;
    const box = new Container();
    const col = potionColor(id);
    // picture, name, rarity and use, then what it does
    const halo = new Graphics();
    for (let k = 5; k >= 1; k--) halo.circle(pw / 2, 70, 36 + k * 8).fill({ color: col, alpha: 0.07 });
    const ic = potionIcon(id, 112);
    ic.position.set(pw / 2, 70);
    const name = headText(def.name, 36);
    name.position.set(pw / 2, 150);
    const rare = def.rarity === 'rare' ? 0xffc040 : def.rarity === 'uncommon' ? 0x7ac8ff : 0xc8b89a;
    const tag = bodyText(`${def.rarity.toUpperCase()} POTION · ${def.kind === 'throw' ? 'THROWN' : 'DRUNK'} · FREE`, 13, rare, { fontWeight: '600', letterSpacing: 1.5 });
    tag.anchor.set(0.5, 0);
    tag.position.set(pw / 2, 172);
    const text = richBody(def.text, 19, C.text, { wordWrapWidth: pw - 40, align: 'center' });
    text.pivot.x = (pw - 40) / 2;
    text.position.set(pw / 2, 198);
    let y = 198 + text.height + 12;
    const canUse = !this.busy && this.combat.canUsePotion();
    const note = bodyText(canUse ? 'Costs no mana and is not a card play. One use.' : 'You can use it on your turn.', 14, C.textDim, { fontStyle: 'italic', align: 'center', wordWrap: true, wordWrapWidth: pw - 40 });
    note.anchor.set(0.5, 0);
    note.position.set(pw / 2, y);
    y += note.height + 34;
    const use = new Button(def.kind === 'throw' ? 'THROW IT' : 'DRINK IT', pw - 60, 54, () => {
      close();
      void this.usePotion(slot);
    }, 'green');
    use.position.set(pw / 2, y);
    if (!canUse) {
      use.alpha = 0.4;
      use.eventMode = 'none';
    }
    y += 62;
    const toss = new Button('CANCEL', pw - 140, 42, close, 'red');
    toss.position.set(pw / 2, y);
    y += 40;
    const hint = bodyText('Tap outside to close', 13, C.textDim);
    hint.anchor.set(0.5, 0);
    hint.alpha = 0.7;
    hint.position.set(pw / 2, y);
    const ph = y + 28;
    const bg = panel(pw, ph, 12, 0.97);
    bg.eventMode = 'static';
    box.addChild(bg, halo, ic, name, tag, text, note, use, toss, hint);
    box.position.set(28, Math.max(this.top + 12, (this.H - ph) / 2 - 20));
    layer.addChild(box);
    this.overlay.addChild(layer);
    gsap.from(layer, { alpha: 0, duration: 0.15 });
    gsap.from(box.scale, { x: 0.92, y: 0.92, duration: 0.25, ease: 'back.out(2)' });
    gsap.fromTo(ic, { rotation: -0.15 }, { rotation: 0.15, duration: 0.9, yoyo: true, repeat: -1, ease: 'sine.inOut' });
  }

  /** Drinks or throws the potion in this slot: its own little animation, then its effects play out. */
  private async usePotion(slot: number): Promise<void> {
    const id = this.belt[slot];
    const def = POTION_BY_ID[id];
    if (!def || this.busy || !this.combat.canUsePotion()) return;
    this.busy = true;
    this.closeInspect();
    this.refreshPlayable();
    this.belt.splice(slot, 1);
    this.setup.onPotion?.(slot);
    this.buildBelt();
    const from = this.beltPos(slot);
    const col = potionColor(id);
    const ic = potionIcon(id, 46);
    ic.position.set(from.x, from.y);
    this.frontFx.addChild(ic);
    sfx('uncork');
    if (def.kind === 'throw') {
      // an arc over to the enemy, spinning, then it shatters
      const to = this.enemy.chest;
      sfx('throwPotion');
      await new Promise<void>((r) => {
        gsap.to(ic, { x: to.x, duration: 0.42, ease: 'none', onComplete: r });
        gsap.to(ic, { rotation: Math.PI * 3, duration: 0.42, ease: 'none' });
        gsap.timeline().to(ic, { y: Math.min(from.y, to.y) - 90, duration: 0.2, ease: 'power2.out' }).to(ic, { y: to.y, duration: 0.22, ease: 'power2.in' });
        gsap.to(ic.scale, { x: 1.5, y: 1.5, duration: 0.42 });
      });
      kill(ic);
      sfx('shatter');
      flashAt(this.fxLayer, to.x, to.y, col, 3.2);
      burst(this.fxLayer, to.x, to.y, col, 26, 150, 0.28);
      burst(this.fxLayer, to.x, to.y, 0xffffff, 10, 90, 0.16);
    } else {
      // it floats to your portrait, tips up and is drunk
      const p = this.sidePos('player');
      await new Promise<void>((r) => {
        gsap.timeline({ onComplete: r })
          .to(ic, { x: p.x + 34, y: p.y - 70, duration: 0.3, ease: 'power2.out' })
          .to(ic.scale, { x: 1.4, y: 1.4, duration: 0.3 }, '<')
          .to(ic, { rotation: -2.1, duration: 0.25, ease: 'power2.inOut' });
      });
      sfx('drink');
      await wait(0.3);
      gsap.to(ic, { alpha: 0, duration: 0.2, onComplete: () => kill(ic) });
      flashAt(this.frontFx, p.x, p.y, col, 2.4);
      burst(this.frontFx, p.x, p.y, col, 16, 90, 0.2);
      if (def.effects.some((o) => o.op === 'cleanse')) {
        sfx('cleanse');
        flashAt(this.frontFx, p.x, p.y, 0xe8fbff, 2.6);
        floatText(this.frontFx, p.x + 20, p.y - 30, 'CLEANSED', 0xbfefff, 28, 50);
      }
    }
    await this.playEvents(this.combat.usePotion(id));
    this.updatePiles();
    if (!this.combat.over) {
      this.busy = false;
      this.refreshIntent();
      this.refreshPlayable();
    }
  }

  private pileText(pile: CardInst[], note: string): string {
    if (!pile.length) return `Empty. ${note}`;
    const names = [...pile].map((c) => c.def.name).sort();
    return `${pile.length} card${pile.length > 1 ? 's' : ''}: ${names.join(', ')}. ${note}`;
  }

  private tip = (title: string, text: string, tag?: string, tagColor?: number, titleColor?: number): void => {
    this.tooltip.show(title, text, tag, tagColor, undefined, titleColor);
  };

  // ================================================================ start
  async start(): Promise<void> {
    const c = this.combat;
    if (this.setup.adRevive) ads().preload('revive');
    this.setPlayerHp(c.player.hp, c.player.maxHp, false);
    this.topBar.setHp(c.enemy.hp, c.enemy.maxHp, false);
    this.setMana(0, false);
    this.updatePiles();
    this.intent.alpha = 0;

    // entrance: bars slide in, enemy drops in with a squash
    gsap.from(this.topBar, { y: this.topBar.y - 120, duration: 0.5, ease: 'power3.out' });
    gsap.from(this.dash, { y: '+=140', duration: 0.5, ease: 'power3.out' });
    const e = this.enemy;
    const fy = e.y;
    e.alpha = 0;
    e.y = fy - 260;
    await wait(0.25);
    await new Promise<void>((r) => {
      gsap.timeline({ onComplete: r })
        .to(e, { alpha: 1, duration: 0.15 })
        .to(e, { y: fy, duration: 0.38, ease: 'power3.in' }, '<')
        .call(() => {
          sfx('boom', 0.5, 0.6);
          shake(this.world, 9, 0.3);
          burst(this.fxLayer, e.x, fy - 10, 0xffc080, 14, 140, 0.25);
        })
        .fromTo(e.body.scale, { x: 1.3, y: 0.7 }, { x: 1, y: 1, duration: 0.5, ease: 'elastic.out(1, 0.4)' });
    });
    const label = this.setup.banner ?? (this.setup.total > 1 ? `FOE ${this.setup.index + 1} OF ${this.setup.total}` : 'BATTLE');
    await turnBanner(this.overlay, this.W, this.H * 0.42, label, 'gold');
    // bosses say their piece before the fight
    if (c.enemyDef.tier === 'boss' && c.enemyDef.intro) await this.sayLine(c.enemyDef.intro);
    await this.playEvents(c.start());
    this.busy = false;
    this.refreshPlayable();
  }

  /**
   * Duel: the master's card shows big between it and your hand for a
   * moment, then shrinks into the master as its effects play.
   */
  private async showMasterCard(id: string): Promise<void> {
    const def = cardDef(id);
    if (!def) return;
    const cv = new CardView({ uid: -1, def }, false, undefined, 0);
    cv.eventMode = 'none';
    const scale = Math.min(0.5, (this.H * 0.34) / CARD_H, (this.W - 120) / CARD_W);
    cv.scale.set(scale);
    cv.position.set(this.W / 2, Math.min(this.playY - (CARD_H * scale) / 2 - 10, this.H * 0.5));
    this.overlay.addChild(cv);
    sfx('enemyAct', 0.5, 0.8);
    gsap.to(this.intent, { alpha: 0, duration: 0.2 });
    await new Promise<void>((r) => {
      gsap.timeline({ onComplete: r })
        .from(cv, { alpha: 0, y: cv.y - 60, duration: 0.25, ease: 'power2.out' })
        .from(cv.scale, { x: scale * 0.6, y: scale * 0.6, duration: 0.3, ease: 'back.out(2)' }, '<')
        .to({}, { duration: 0.75 });
    });
    const at = this.enemy.chest;
    gsap.to(cv, { x: at.x, y: at.y, alpha: 0, duration: 0.3, ease: 'power2.in', onComplete: () => cv.destroy({ children: true }) });
    gsap.to(cv.scale, { x: scale * 0.3, y: scale * 0.3, duration: 0.3, ease: 'power2.in' });
    await wait(0.2);
  }

  /** A boss's line in a red-rimmed box over the fight (intro, phase change). */
  private async sayLine(text: string): Promise<void> {
    const t = bodyText(text, 20, 0xffe2b0, { align: 'center', wordWrap: true, wordWrapWidth: this.W - 60, fontWeight: '600', stroke: { color: 0x000000, width: 4 } });
    t.anchor.set(0.5);
    const box = new Container();
    box.addChild(new Graphics().roundRect(-t.width / 2 - 16, -t.height / 2 - 10, t.width + 32, t.height + 20, 12).fill({ color: 0x120808, alpha: 0.85 }).stroke({ width: 2, color: 0xff5a4a, alpha: 0.7 }), t);
    box.position.set(this.W / 2, this.H * 0.5);
    this.overlay.addChild(box);
    gsap.timeline({ onComplete: () => box.destroy({ children: true }) }).from(box, { alpha: 0, y: box.y + 16, duration: 0.25 }).to(box, { alpha: 0, y: box.y - 20, duration: 0.4, delay: 1.8 });
    await wait(1.2);
  }

  // ================================================================ events
  private async playEvents(events: FxEvent[], cast?: CardView): Promise<void> {
    for (const e of events) await this.handle(e, cast);
  }

  /** Player-side effects draw above the hand so cards never hide them. */
  private fxFor(side: Side): Container {
    return side === 'player' ? this.frontFx : this.fxLayer;
  }

  private sidePos(side: Side): { x: number; y: number } {
    return side === 'enemy' ? this.enemy.chest : { x: this.portraitPos.x, y: this.portraitPos.y - 10 };
  }

  private async handle(e: FxEvent, cast?: CardView): Promise<void> {
    const c = this.combat;
    switch (e.t) {
      case 'turn':
        if (e.who === 'player') {
          this.refreshFamiliar();
          this.updateStats();
        }
        if (e.who === 'player' && e.n > 1) {
          this.setTurnUi(true);
          sfx('turn');
          await turnBanner(this.overlay, this.W, this.H * 0.42, 'YOUR TURN', 'gold');
        } else if (e.who === 'enemy') {
          this.setTurnUi(false);
          sfx('enemyTurn');
          await turnBanner(this.overlay, this.W, this.H * 0.42, 'ENEMY TURN', 'red');
        }
        break;
      case 'mana':
        this.setMana(e.total, true, e.amount);
        if (e.amount > 0) await wait(0.12);
        break;
      case 'draw':
        sfx('draw');
        await this.animateDraw(e.uid);
        break;
      case 'reshuffle':
        sfx('reshuffle');
        floatText(this.fxLayer, this.discardChip.x, this.H - 90, 'RESHUFFLE', C.gold, 20, 40);
        this.updatePiles();
        await wait(0.25);
        break;
      case 'discard':
      case 'vanish':
        await this.animateLeave(e.uid, e.t, cast);
        break;
      case 'play':
      case 'potion':
        break;
      case 'revive': {
        // Phoenix: back from 0 HP in a burst of flame
        sfx('revive');
        const p = this.sidePos('player');
        gsap.killTweensOf(this.portrait);
        this.portrait.alpha = 1;
        flashAt(this.frontFx, p.x, p.y, 0xffa020, 3.4);
        burst(this.frontFx, p.x, p.y, 0xffb040, 30, 160, 0.3);
        floatText(this.frontFx, p.x + 40, p.y - 40, e.by === 'ad' ? 'REVIVED!' : 'PHOENIX!', 0xffc040, 40, 70);
        this.setPlayerHp(e.hp, c.player.maxHp);
        await wait(0.6);
        break;
      }
      case 'trail': {
        const from = e.who === 'player' ? { x: this.W / 2, y: this.H * 0.46 } : this.enemy.chest;
        await this.trails[e.who]?.set(e.runes, this.combat.trailMatchOf(e.who, e.runes), from);
        break;
      }
      case 'trailFire':
        sfx('rune');
        await this.trails[e.who]?.fire(e.match, this.frontFx);
        break;
      case 'masterPlay':
        await this.showMasterCard(e.id);
        break;
      case 'enemyAction': {
        const hasAttack = e.action.ops.some((o) => o.op === 'attack');
        floatText(this.overlay, this.W / 2, this.topBar.y + 120, e.action.name.toUpperCase(), 0xffd7a0, 30, 20);
        gsap.to(this.intent, { alpha: 0, duration: 0.2 });
        sfx('enemyAct', 0.5, 0.8);
        if (!hasAttack) {
          this.enemy.pulse();
          await wait(0.35);
        }
        break;
      }
      case 'hit':
        await this.animateHit(e, cast);
        break;
      case 'block': {
        sfx('block');
        const p = this.sidePos(e.target);
        flashAt(this.fxFor(e.target), p.x, p.y, C.block, 2.2);
        burst(this.fxFor(e.target), p.x, p.y, C.block, 10, 70, 0.18);
        floatText(this.fxFor(e.target), p.x, p.y - 20, e.amount < 0 ? `${e.amount} BLOCK` : `+${e.amount}`, 0x9ad0ff, e.amount < 0 ? 30 : 38);
        if (e.target === 'enemy') {
          this.enemy.pulse();
          this.topBar.setBlock(e.total, c.enemy.armor);
        } else this.setPlayerDefense(e.total, this.combat.player.armor);
        await wait(0.3);
        break;
      }
      case 'armor': {
        sfx('armor');
        const p = this.sidePos(e.target);
        flashAt(this.fxFor(e.target), p.x, p.y, C.armor, 2.2);
        floatText(this.fxFor(e.target), p.x, p.y - 20, e.amount < 0 ? `${e.amount} ARMOR` : `+${e.amount} ARMOR`, 0xd8e0ea, 30);
        if (e.target === 'enemy') {
          this.topBar.setBlock(c.enemy.block, e.total);
          this.angryAtHalf(c.enemy.hp, e.total);
        } else this.setPlayerDefense(c.player.block, e.total);
        await wait(0.3);
        break;
      }
      case 'blockClear':
        if (e.target === 'enemy') {
          this.topBar.setBlock(0, c.enemy.armor);
          this.angryAtHalf(c.enemy.hp, c.enemy.armor);
        } else this.setPlayerDefense(0, c.player.armor);
        break;
      case 'status': {
        const def = STATUSES[e.status];
        const color = def ? parseInt(def.color.slice(1), 16) : C.gold;
        const to = this.sidePos(e.target);
        const fromEnemy = e.target === 'player';
        if (fromEnemy || cast) {
          const from = fromEnemy ? this.enemy.chest : { x: this.W / 2, y: this.H * 0.46 };
          if (fromEnemy) this.enemy.pulse();
          await projectile(this.fxLayer, from, to, color, 0.34);
        }
        sfx(statusSound(e.status, def?.kind));
        burst(this.fxFor(e.target), to.x, to.y, color, 12, 80, 0.2);
        floatText(this.fxFor(e.target), to.x, to.y - 10, `${(def?.name ?? e.status).toUpperCase()}`, color, 30);
        if (e.target === 'enemy') this.topBar.statuses.set(e.all, e.status);
        else {
          this.playerStatus.set(e.all, e.status);
          this.layoutPlayerStatus();
        }
        this.refreshIntent();
        await wait(0.3);
        break;
      }
      case 'statusSync':
        if (e.target === 'enemy') this.topBar.statuses.set(e.all);
        else {
          this.playerStatus.set(e.all);
          this.layoutPlayerStatus();
          this.updateStats();
        }
        break;
      case 'heal': {
        sfx('heal');
        const p = this.sidePos(e.target);
        burst(this.fxFor(e.target), p.x, p.y + 20, C.heal, 16, 90, 0.2);
        floatText(this.fxFor(e.target), p.x, p.y - 10, `+${e.amount}`, C.heal, 40);
        if (e.target === 'enemy') {
          this.topBar.setHp(e.hp, c.enemy.maxHp);
          this.enemy.pulse();
        } else this.setPlayerHp(e.hp, c.player.maxHp);
        await wait(0.35);
        break;
      }
      case 'intent':
        this.refreshIntent(true);
        break;
      case 'spirit': {
        sfx('spirit');
        // Bond: the Hearth Spirit wakes beside your portrait (or the master, in a Duel) and acts
        const p = this.sidePos(e.who ?? 'player');
        const sp = new Sprite(iconFor('bond'));
        sp.anchor.set(0.5);
        sp.width = sp.height = 64;
        sp.position.set(p.x + 70, p.y - 50);
        this.frontFx.addChild(sp);
        gsap.from(sp, { alpha: 0, y: sp.y + 20, duration: 0.3, ease: 'back.out(2)' });
        gsap.to(sp, { alpha: 0, y: sp.y - 30, delay: 0.9, duration: 0.35, onComplete: () => sp.destroy() });
        floatText(this.frontFx, p.x + 70, p.y - 100, 'HEARTH SPIRIT', 0xffc21a, 24, 30);
        await wait(0.35);
        break;
      }
      case 'familiar': {
        // the familiar acts: its badge hops and its name floats up
        const b = this.famBadge;
        const f = this.combat.familiar;
        if (b && f) {
          sfx('spirit');
          gsap.killTweensOf(b.scale);
          b.scale.set(1);
          gsap.to(b.scale, { x: 1.35, y: 1.35, duration: 0.16, yoyo: true, repeat: 1, ease: 'sine.out' });
          floatText(this.frontFx, b.x + 40, b.y - CombatScene.FAM_SIZE - 10, f.name.toUpperCase(), hex(f.color), 20, 30);
          await wait(0.3);
        }
        break;
      }
      case 'foresight':
        await this.foresight(e.uids, cast);
        break;
      case 'recall':
        await this.recall(e.uids, e.n, cast);
        break;
      case 'evolve': {
        // Flash of Genius: each card flips to its next level where it stands
        sfx('spirit', 0.8, 1.2);
        for (const uid of e.uids) this.redrawCard(uid);
        this.layoutHand(true);
        await wait(0.4);
        break;
      }
      case 'gold': {
        sfx('heal');
        const p = this.sidePos('player');
        floatText(this.frontFx, p.x + 40, p.y - 40, `${e.amount > 0 ? '+' : ''}${e.amount} GOLD`, C.gold, 34, 60);
        await wait(0.35);
        break;
      }
      case 'addCard':
        floatText(this.fxLayer, this.discardChip.x, this.H - 90, e.name.toUpperCase(), 0xc07aff, 20, 40);
        this.updatePiles();
        await wait(0.2);
        break;
      case 'familiarChange':
        await this.showFamiliarChange(e.id, e.stage);
        break;
      case 'mastery': {
        // Spell Mastery: the card in hand pulses and a small "M10" floats up with
        // what fired under it ("3 [Burn]"); its effects follow
        const v = this.cards.find((x) => x.inst.uid === e.uid && !x.destroyed);
        if (v) {
          sfx('spirit', 0.6, 1.3);
          gsap.killTweensOf(v.scale);
          const s0 = v.scale.x;
          gsap.to(v.scale, { x: s0 * 1.14, y: s0 * 1.14, duration: 0.14, yoyo: true, repeat: 1, ease: 'sine.out', onComplete: () => v.scale.set(s0) });
          this.masteryFloat(v.x, v.y - 90 * s0, e.level, e.fx);
          await wait(0.25);
        }
        break;
      }
      case 'phase':
        // a boss changes: angry art (if it has one), a red banner and its line
        this.enemy.enrage(++this.phasesShown);
        this.enemy.flash('red');
        sfx('boom');
        shake(this.world, 10, 0.35);
        await turnBanner(this.overlay, this.W, this.H * 0.42, e.name.toUpperCase(), 'red');
        if (e.text) {
          await this.sayLine(e.text);
        }
        this.topBar.statuses.set({ ...c.enemy.status });
        break;
      case 'borrow': {
        const p = this.enemy.chest;
        if (e.back) floatText(this.fxLayer, this.W / 2, this.H * 0.5, `${e.back.toUpperCase()} RETURNED`, 0x9ad0ff, 22, 40);
        if (e.card) {
          await projectile(this.fxLayer, { x: this.W / 2, y: this.H * 0.62 }, p, 0xc8a0ff, 0.4);
          floatText(this.fxLayer, p.x, p.y - 30, `BORROWED: ${e.card.toUpperCase()}`, 0xc8a0ff, 24, 50);
          await wait(0.5);
        }
        this.updatePiles();
        break;
      }
      case 'end':
        await this.finish(e.win);
        break;
    }
  }

  /**
   * Foresight: the top cards of the draw pile laid out face up. Tap a card to
   * mark it for the discard pile, then Done; the rest stay on top in order.
   */
  private async foresight(uids: number[], cast?: CardView): Promise<void> {
    const c = this.combat;
    const insts = uids.map((u) => c.draw.find((d) => d.uid === u)).filter((x): x is CardInst => !!x);
    const layer = new Container();
    onBack(layer, () => undefined);
    const dim = new Graphics().rect(-this.ext - 10, -100, this.W + this.ext * 2 + 20, this.H + 200).fill({ color: 0x05030a, alpha: 0.86 });
    dim.eventMode = 'static';
    layer.addChild(dim);
    const title = headText('FORESIGHT', 46);
    title.position.set(this.W / 2, this.H * 0.2);
    const sub = bodyText(
      `The top ${insts.length > 1 ? `${insts.length} cards` : 'card'} of your draw pile, next draw first. Tap a card to discard it.`,
      17,
      C.text,
      { align: 'center', wordWrap: true, wordWrapWidth: this.W - 48 },
    );
    sub.anchor.set(0.5, 0);
    sub.position.set(this.W / 2, title.y + 30);
    layer.addChild(title, sub);
    const n = insts.length;
    const scale = Math.min(0.42, (this.W - 24 - (n - 1) * 8) / n / CARD_W);
    const cw = CARD_W * scale;
    const gap = n > 1 ? Math.min(cw + 14, (this.W - 24 - cw) / (n - 1)) : 0;
    const cy = this.H * 0.47;
    const picked = new Set<number>();
    insts.forEach((inst, i) => {
      const cv = this.battleCard(inst);
      cv.scale.set(scale);
      cv.position.set(this.W / 2 + (i - (n - 1) / 2) * gap, cy);
      const mark = new Container();
      const stamp = headText('DISCARD', 64, { fill: 0xff7a6a });
      stamp.rotation = -0.25;
      mark.addChild(new Graphics().roundRect(6, 6, CARD_W - 12, 632 - 12, 28).fill({ color: 0x000000, alpha: 0.55 }), stamp);
      stamp.position.set(CARD_W / 2, 632 / 2);
      mark.visible = false;
      cv.addChild(mark);
      if (i === 0) {
        const next = headText('NEXT', 22, { fill: 0x9ae07a });
        next.position.set(cv.x, cy + (632 * scale) / 2 + 18);
        layer.addChild(next);
      }
      cv.eventMode = 'static';
      cv.cursor = 'pointer';
      cv.on('pointertap', () => {
        if (picked.has(inst.uid)) picked.delete(inst.uid);
        else picked.add(inst.uid);
        mark.visible = picked.has(inst.uid);
        gsap.fromTo(cv.scale, { x: scale * 1.06, y: scale * 1.06 }, { x: scale, y: scale, duration: 0.25 });
      });
      layer.addChild(cv);
      gsap.from(cv, { y: cy + 60, alpha: 0, duration: 0.3, delay: i * 0.07, ease: 'back.out(1.6)' });
    });
    this.overlay.addChild(layer);
    gsap.from(dim, { alpha: 0, duration: 0.2 });
    await new Promise<void>((done) => {
      const btn = new Button('DONE', 200, 54, () => done());
      btn.position.set(this.W / 2, Math.min(this.H - 70, cy + (632 * scale) / 2 + 80));
      layer.addChild(btn);
    });
    const out = [...picked];
    await new Promise<void>((r) => gsap.to(layer, { alpha: 0, duration: 0.18, onComplete: r }));
    layer.destroy({ children: true });
    const events = c.foresightPick(out);
    this.updatePiles();
    if (out.length) floatText(this.fxLayer, this.discardChip.x, this.H - 90, `${out.length} DISCARDED`, C.gold, 20, 40);
    await this.playEvents(events, cast);
  }

  /**
   * Perfect Recall: every card in the draw pile, face up in a scrolling grid.
   * Tap `n` of them, then Draw.
   */
  private async recall(uids: number[], n: number, cast?: CardView): Promise<void> {
    const c = this.combat;
    const insts = uids.map((u) => c.draw.find((d) => d.uid === u)).filter((x): x is CardInst => !!x);
    const layer = new Container();
    onBack(layer, () => undefined);
    const dim = new Graphics().rect(-this.ext - 10, -100, this.W + this.ext * 2 + 20, this.H + 200).fill({ color: 0x05030a, alpha: 0.9 });
    dim.eventMode = 'static';
    layer.addChild(dim);
    const title = headText(n > 1 ? `CHOOSE ${n} CARDS` : 'CHOOSE A CARD', 40);
    title.position.set(this.W / 2, this.top + 48);
    layer.addChild(title);
    const cols = Math.min(3, insts.length);
    const gap = 10;
    const cw = Math.min(150, (this.W - 32 - gap * 2) / 3);
    const scale = cw / CARD_W;
    const ch = CARD_H * scale;
    const y0 = title.y + 36;
    const box = new ScrollBox(this.W - 16, this.H - y0 - 100);
    box.position.set(8, y0);
    layer.addChild(box);
    const picked: number[] = [];
    const marks = new Map<number, Graphics>();
    let sync = (): void => undefined;
    insts.forEach((inst, i) => {
      const cv = this.battleCard(inst);
      cv.scale.set(scale);
      cv.position.set((this.W - 16) / 2 + ((i % cols) - (cols - 1) / 2) * (cw + gap), 10 + ch / 2 + Math.floor(i / cols) * (ch + gap));
      const mark = new Graphics().roundRect(2, 2, CARD_W - 4, CARD_H - 4, 28).stroke({ width: 16, color: 0x9affd0 });
      mark.visible = false;
      cv.addChild(mark);
      marks.set(inst.uid, mark);
      cv.eventMode = 'static';
      cv.cursor = 'pointer';
      cv.on('pointertap', () => {
        if (box.dragged()) return;
        const at = picked.indexOf(inst.uid);
        if (at >= 0) picked.splice(at, 1);
        else {
          // a tap past the limit swaps out the oldest pick
          if (picked.length >= n) picked.shift();
          picked.push(inst.uid);
        }
        for (const [uid, m] of marks) m.visible = picked.includes(uid);
        sfx('draw');
        sync();
      });
      box.inner.addChild(cv);
    });
    box.setContentHeight(10 + Math.ceil(insts.length / cols) * (ch + gap));
    this.overlay.addChild(layer);
    gsap.from(layer, { alpha: 0, duration: 0.2 });
    await new Promise<void>((done) => {
      const btn = new Button('DRAW', 200, 54, () => {
        if (picked.length === n) done();
      });
      btn.label = 'recallDone';
      btn.position.set(this.W / 2, this.H - 52);
      layer.addChild(btn);
      sync = () => {
        btn.alpha = picked.length === n ? 1 : 0.45;
      };
      sync();
    });
    await new Promise<void>((r) => gsap.to(layer, { alpha: 0, duration: 0.18, onComplete: r }));
    layer.destroy({ children: true });
    const events = c.recallPick(picked);
    this.updatePiles();
    await this.playEvents(events, cast);
  }

  /** Draws a hand card again after its card changed. */
  private redrawCard(uid: number): void {
    const i = this.cards.findIndex((v) => v.inst.uid === uid && !v.destroyed);
    if (i < 0) return;
    const old = this.cards[i];
    const cv = this.handCard(old.inst);
    cv.position.copyFrom(old.position);
    cv.scale.copyFrom(old.scale);
    cv.rotation = old.rotation;
    this.handLayer.addChildAt(cv, this.handLayer.getChildIndex(old));
    this.cards[i] = cv;
    cv.setPlayable(false);
    flashAt(this.fxLayer, cv.x, cv.y, 0xffe08a, 2);
    kill(old);
  }

  /** Your familiar takes another form, or leaves. */
  private async showFamiliarChange(id: string, stage: number): Promise<void> {
    const old = this.famBadge;
    this.famBadge = null;
    this.famCount = null;
    if (old) {
      flashAt(this.frontFx, old.x, old.y - CombatScene.FAM_SIZE / 2, stage < 0 ? 0x8a8aa0 : 0xffc21a, 2.4);
      if (stage < 0) floatText(this.frontFx, old.x + 40, old.y - CombatScene.FAM_SIZE - 10, `${(familiarAt(id)?.name ?? '').toUpperCase()} LEFT`, 0xc8c8d8, 22, 40);
      old.eventMode = 'none';
      gsap.to(old, { alpha: 0, duration: 0.3, onComplete: () => kill(old) });
    }
    sfx(stage < 0 ? 'defeat' : 'spirit', 0, 0.6);
    this.buildFamiliar();
    const b = this.famBadge as Container | null;
    const f = this.combat.familiar;
    if (b && f) {
      gsap.from(b.scale, { x: 0.2, y: 0.2, duration: 0.4, ease: 'back.out(2)' });
      floatText(this.frontFx, b.x + 40, b.y - CombatScene.FAM_SIZE - 10, f.name.toUpperCase(), stageColor(stage), 24, 40);
    }
    await wait(0.5);
  }

  private async animateHit(e: Extract<FxEvent, { t: 'hit' }>, cast?: CardView): Promise<void> {
    const c = this.combat;
    const to = this.sidePos(e.target);
    if (e.target === 'enemy') {
      if (e.source === 'spirit') {
        const p = this.sidePos('player');
        await projectile(this.fxLayer, { x: p.x + 70, y: p.y - 50 }, to, 0xffc21a, 0.3);
      } else if (e.source === 'card') {
        const from = { x: this.W / 2, y: this.H * 0.46 };
        const id = cast?.inst.def.id ?? '';
        if (id === '001' || id === '021') {
          lightning(this.fxLayer, { x: from.x, y: from.y - 60 }, to);
          await wait(0.06);
        } else await projectile(this.fxLayer, from, to, castColor(cast?.inst.def), 0.26);
      }
      this.hitSound(e);
      this.enemy.hurt(Math.min(2, 0.6 + e.dmg * 0.3));
      slash(this.fxLayer, to.x, to.y);
      flashAt(this.fxLayer, to.x, to.y, 0xffd090, 3);
      burst(this.fxLayer, to.x, to.y, 0xffb060, 14 + e.dmg * 3, 120 + e.dmg * 20, 0.24);
      shake(this.world, 6 + e.dmg * 3, 0.3);
      this.topBar.setHp(e.hp, c.enemy.maxHp);
      this.topBar.setBlock(e.block, e.armor);
      this.angryAtHalf(e.hp, e.armor);
    } else {
      if (e.source === 'attack' || (c.duel && e.source === 'card')) {
        await this.enemy.lunge();
        this.screenFlash(0xff1a1a, 0.35);
      }
      this.hitSound(e);
      shake(this, 8 + e.dmg * 3, 0.35);
      shake(this.portrait, 10, 0.3);
      flashAt(this.frontFx, to.x, to.y, 0xff5a3a, 2.4);
      burst(this.frontFx, to.x, to.y, 0xff5a3a, 12, 90, 0.2);
      this.setPlayerHp(e.hp, c.player.maxHp);
      this.setPlayerDefense(e.block, e.armor);
    }
    const nl = this.fxFor(e.target);
    if (e.blocked > 0) floatText(nl, to.x - 40, to.y - 30, `${e.blocked} BLOCKED`, 0x9ad0ff, 24, 50);
    if (e.armorHit > 0) floatText(nl, to.x + 40, to.y - 30, `-${e.armorHit} ARMOR`, 0xd8e0ea, 24, 50);
    if (e.status === 'evade' || e.status === 'guardian') floatText(nl, to.x, to.y - 10, e.status === 'evade' ? 'MISS' : 'GUARDED', 0xc8c8ff, 40, 70);
    else if (e.hpLoss > 0 || (e.blocked === 0 && e.armorHit === 0)) {
      const color = e.source === 'status' && e.status ? parseInt((STATUSES[e.status]?.color ?? '#ff5a4a').slice(1), 16) : 0xff4a3a;
      floatText(nl, to.x + (Math.random() * 40 - 20), to.y - 10, `-${e.hpLoss}`, color, 58 + Math.min(20, e.hpLoss * 4), 90);
    }
    await wait(e.target === 'enemy' ? 0.28 : 0.45);
  }

  /** Thump for a hit: blocked clink, a status tick, or a hit sized by the damage. Big ones also buzz the phone. */
  private hitSound(e: Extract<FxEvent, { t: 'hit' }>): void {
    const size = Math.min(1, e.hpLoss / 12);
    if (e.hpLoss === 0 && (e.blocked > 0 || e.armorHit > 0)) sfx('blocked');
    else if (e.source === 'status' && e.status) {
      sfx(statusSound(e.status, 'debuff'), 0.5, 0.6);
      sfx(e.target === 'player' ? 'hurt' : 'hit', 0, 0.5);
    } else sfx(e.target === 'player' ? 'hurt' : 'hit', size);
    if (isBigHit(e.hpLoss, this.combat[e.target].maxHp)) buzz(e.target === 'player' ? 'hurt' : 'hit');
  }

  private screenFlash(color: number, alpha: number): void {
    const g = new Graphics();
    g.rect(-this.ext - 10, -100, this.W + this.ext * 2 + 20, this.H + 200).fill({ color, alpha: 1 });
    g.alpha = alpha;
    g.blendMode = 'add';
    this.overlay.addChild(g);
    gsap.to(g, { alpha: 0, duration: 0.4, onComplete: () => g.destroy() });
  }

  private async finish(win: boolean): Promise<void> {
    this.busy = true;
    this.endCoach();
    this.intent.visible = false;
    if (win && this.fatal && inkReady(this.enemy.painting)) {
      await wait(0.2);
      await playFatality(this, this.overlay, this.enemy.painting, this.enemy.spot(this), this.W, this.H, this.ext, () => (this.enemy.visible = false));
    } else if (win) {
      await wait(0.2);
      sfx('boom', 0.5, 0.7);
      burst(this.fxLayer, this.enemy.chest.x, this.enemy.chest.y, 0xffd090, 40, 220, 0.32);
      shake(this.world, 14, 0.5);
      await this.enemy.die();
    } else {
      this.screenFlash(0x8a0000, 0.5);
      sfx('defeat');
      gsap.to(this.portrait, { alpha: 0.3, duration: 0.6 });
      await wait(0.6);
    }
    this.showResult(win);
  }

  // ================================================================ UI state
  private setPlayerHp(hp: number, max: number, animate = true): void {
    const prev = this.shown.pHp;
    this.shown.pHp = hp;
    this.shown.pMax = max;
    this.hpText.text = String(hp);
    this.hpText.style.fill = hp <= max * 0.3 ? 0xff6a5a : 0xffffff;
    if (animate && hp !== prev) gsap.fromTo(this.hpText.scale, { x: 1.5, y: 1.5 }, { x: 1, y: 1, duration: 0.4, ease: 'back.out(3)' });
  }

  private setPlayerDefense(block: number, armor: number): void {
    for (const [chip, v] of [[this.pBlock, block], [this.pArmor, armor]] as [IconChip, number][]) {
      const was = chip.visible;
      chip.visible = v > 0;
      chip.setValue(v);
      if (v > 0 && !was) gsap.fromTo(chip.scale, { x: 2, y: 2 }, { x: 1, y: 1, duration: 0.4, ease: 'back.out(2.5)' });
    }
      this.layoutPlayerStatus();
  }

  /** Block, Armor, then every other status, left to right in two rows (the bottom row first). */
  private layoutPlayerStatus(): void {
    const items: Container[] = [this.pBlock, this.pArmor].filter((c) => c.visible);
    items.push(...(this.playerStatus.children as Container[]));
    const step = STATUS_SIZE + STATUS_GAP;
    const perRow = Math.max(1, Math.floor((this.W - 28) / step));
    items.forEach((c, i) => {
      // squeeze a third row's worth into the two rows rather than wrap higher
      const cols = Math.max(perRow, Math.ceil(items.length / 2));
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = col * Math.min(step, (this.W - 28 - STATUS_SIZE) / Math.max(1, cols - 1));
      const y = -row * step;
      // chips inside the status row are positioned relative to it (it sits at 0,0)
      c.position.set(x, y);
    });
  }

  private setMana(v: number, animate: boolean, delta = 0): void {
    this.shown.mana = v;
    this.manaText.text = String(v);
    if (animate) {
      gsap.fromTo(this.manaGem.scale, { x: delta > 0 ? 1.3 : 0.85, y: delta > 0 ? 1.3 : 0.85 }, { x: 1, y: 1, duration: 0.45, ease: 'back.out(3)' });
      if (delta > 0) burst(this.fxLayer, this.manaGem.x, this.manaGem.y, C.mana, 10, 50, 0.16);
    }
  }

  /** One row of three icon + number stats, each tappable for a short explanation. */
  private buildStatsRow(): Container {
    const row = new Container();
    const ICON = 18;
    const GAP = 14;
    const items: Container[] = [];
    const texts: Text[] = [];
    const make = (icon: (c: Container) => void, onTap: () => void): void => {
      const c = new Container();
      icon(c);
      const t = numText('', 16);
      t.anchor.set(0, 0.5);
      t.position.set(ICON / 2 + 3, 0);
      c.addChild(t);
      c.eventMode = 'static';
      c.cursor = 'pointer';
      c.on('pointertap', (e) => {
        e.stopPropagation();
        sfx('intent');
        onTap();
      });
      items.push(c);
      texts.push(t);
    };
    const sprite = (name: string, w: number, h = w): Sprite => {
      const sp = new Sprite(T(name));
      sp.anchor.set(0.5);
      sp.width = w;
      sp.height = h;
      return sp;
    };
    // mana crystal
    make(
      (c) => c.addChild(sprite('hud_mana', ICON)),
      () => {
        const n = this.combat.manaPerTurn();
        this.tip('Mana per turn', `You gain ${n} mana at the start of each turn after the first. Unspent mana carries over.`, 'RESOURCE', C.mana);
      },
    );
    // draw pile
    make(
      (c) => c.addChild(sprite('pile_draw', ICON * 0.8, ICON * 1.1)),
      () => {
        const n = this.combat.drawPerTurn();
        this.tip('Draw per turn', `You draw ${n} card${n === 1 ? '' : 's'} at the start of each turn. With fewer than 2 cards in hand you draw up to ${this.combat.drawWhenLow()} instead. A full hand draws nothing.`, 'DECK', C.gold);
      },
    );
    // a small fan of cards: your hand
    make(
      (c) => {
        for (const a of [-0.35, 0, 0.35]) {
          const b = sprite('card_back', ICON * 0.62, ICON * 0.85);
          b.anchor.set(0.5, 0.85);
          b.rotation = a;
          b.y = ICON * 0.35;
          c.addChild(b);
        }
      },
      () => this.tip('Max hand size', `You can hold up to ${this.combat.maxHand()} cards. With a full hand you skip your draw.`, 'DECK', C.gold),
    );
    // one card with a play arrow: cards played this turn out of the limit
    make(
      (c) => {
        const b = sprite('card_back', ICON * 0.62, ICON * 0.85);
        b.rotation = 0.2;
        c.addChild(b);
      },
      () => {
        const n = this.combat.playLimit();
        this.tip('Cards per turn', `You can play up to ${n} cards each turn. Fleeting cards don't count, and an Echo card counts once. End your turn to reset it.`, 'RULE', C.gold);
      },
    );
    this.statTexts = { mana: texts[0], draw: texts[1], hand: texts[2], plays: texts[3] };
    this.updateStats();
    // lay out centred on the screen, with a dark pill behind
    const widths = items.map((_c, i) => ICON + 3 + texts[i].width);
    const total = widths.reduce((a, b) => a + b, 0) + GAP * (items.length - 1);
    const padX = 9;
    const bgW = total + padX * 2 + 6;
    const bg = new Graphics()
      .roundRect(-bgW / 2, -12, bgW, 24, 12)
      .fill({ color: 0x120a07, alpha: 0.72 })
      .stroke({ width: 1.5, color: C.goldDark, alpha: 0.9 });
    bg.eventMode = 'none';
    row.addChild(bg);
    let x = -total / 2;
    items.forEach((c, i) => {
      c.position.set(x + ICON / 2, 0);
      // a tap area a little bigger than the icon and number
      c.hitArea = new Rectangle(-ICON / 2 - GAP / 2, -14, widths[i] + GAP, 28);
      x += widths[i] + GAP;
      row.addChild(c);
    });
    row.position.set(this.W / 2, this.H - 92);
    return row;
  }

  /** Refreshes the stats row (relics, Growth powers and Web change these mid-fight). */
  private updateStats(): void {
    if (!this.statTexts) return;
    const c = this.combat;
    const { mana, draw, hand, plays } = this.statTexts;
    mana.text = `+${c.manaPerTurn()}`;
    draw.text = `+${c.drawPerTurn()}`;
    hand.text = String(c.maxHand());
    // Web shrinks the hand for a turn: show it in red
    hand.tint = c.st(c.player, 'web') > 0 ? 0xff9a8a : 0xffffff;
    // cards played this turn out of the limit: red once used up
    const lim = c.playLimit();
    plays.text = `${Math.min(c.handPlays, lim)}/${lim}`;
    plays.tint = c.handPlays >= lim ? 0xff9a8a : 0xffffff;
  }

  private updatePiles(): void {
    this.deckChip.setValue(this.combat.draw.length);
    this.discardChip.setValue(this.combat.discard.length);
    this.updateStats();
  }

  private refreshIntent(animate = false): void {
    if (this.combat.over) return;
    const a = this.combat.nextAction();
    // a telegraphed big move (Boar's charge, Rick's lance) is announced a turn early
    const up = this.combat.upcoming();
    this.intent.set(this.combat.intentParts(a), up ? `${a.name} · next: ${up.name}` : a.name, animate);
    if (animate) this.intent.alpha = 1;
  }

  private setTurnUi(mine: boolean): void {
    gsap.to(this.endBtn, { alpha: mine ? 1 : 0.45, duration: 0.2 });
    for (const cv of this.cards) cv.setPlayable(mine && this.combat.canPlay(cv.inst));
  }

  /** Would playing this card now make a Double or Triple on your Rune Trail? */
  private completesTrail(inst: CardInst): boolean {
    const rune = trailRune(inst.def);
    return !!rune && completesMatch(this.combat.trail.player, rune);
  }

  private refreshPlayable(): void {
    let any = false;
    for (const cv of this.cards) {
      const ok = !this.busy && this.combat.canPlay(cv.inst);
      cv.setPlayable(ok);
      cv.setLeadPulse(ok && this.completesTrail(cv.inst));
      cv.setNote(this.liveNote(cv.inst));
      any ||= ok;
    }
    gsap.killTweensOf(this.endGlow);
    if (!any && !this.busy && !this.combat.over) {
      this.endGlow.alpha = 0.9;
      gsap.to(this.endGlow, { alpha: 0.2, duration: 0.7, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    } else this.endGlow.alpha = 0;
    this.refreshCoach();
  }

  // ================================================================ tutorial
  /** Points at the next thing to learn, or hides while something plays out. */
  private refreshCoach(): void {
    const coach = this.coach;
    if (!coach) return;
    const c = this.combat;
    this.coachOn = null;
    coach.visible = false;
    if (this.busy || c.over) return;
    const next = nextTutorialStep(this.taught, { turn: c.turn, playable: c.hand.filter((k) => c.canPlay(k)), trail: c.trail.player });
    if (!next) return this.endCoach();
    this.coachOn = next;
    const card = this.cards.find((v) => v.inst.uid === next.uid);
    const def = card?.inst.def;
    const damage = c.intentParts().reduce((n, p) => n + (p.kind === 'attack' ? (p.value ?? 0) * (p.times ?? 1) : 0), 0);
    const text = tutorialText(next.step, { damage, card: def?.name ?? '', cost: def?.cost ?? 0, foe: this.enemyName, double: !!c.trailMatchOf('player', c.trail.player) });
    coach.show({ text, ...this.coachSpots(next.step, card) });
    this.showCoach();
  }

  private coachSpots(step: TutorialStep, card?: CardView): Omit<CoachStep, 'text'> {
    const trail = this.trails.player!;
    // with a match, its effect stands right of the runes: light that too
    const match = !!this.combat.trailMatchOf('player', this.combat.trail.player);
    const trailSpot: Spot = { x: trail.x + (match ? 26 : 0), y: trail.y, w: match ? 188 : 136, h: 48 };
    const manaSpot: Spot = { x: this.manaGem.x, y: this.manaGem.y, w: 58, h: 58 };
    const home = card?.home;
    const cards: Spot[] = home ? [{ x: home.x, y: home.y, w: CARD_W * home.scale + 8, h: CARD_H * home.scale + 8, rot: home.rot }] : [];
    switch (step) {
      case 'intent':
        return { spots: [{ x: this.intent.x, y: this.intent.y + 12, w: 130, h: 88 }], tap: true };
      case 'attack':
      case 'match':
        return { spots: cards, tap: false, drag: true };
      case 'ward':
        return { spots: [...cards, manaSpot], tap: false, drag: true };
      case 'trail':
        return { spots: [trailSpot], tap: true };
      case 'end':
        return { spots: [{ x: this.endBtn.x, y: this.endBtn.y, w: 96, h: 96 }, trailSpot], tap: false };
      case 'mana':
        return { spots: [manaSpot], tap: true };
      case 'finish': {
        const h = CARD_H * HAND_SCALE + 24;
        return { spots: [{ x: this.W / 2, y: this.handY + 4, w: this.W - 6, h }], tap: true };
      }
    }
  }

  /** The coach steps aside while a card is dragged or read. */
  private showCoach(): void {
    if (this.coach) this.coach.visible = !!this.coachOn && !this.drag && !this.inspecting;
  }

  /** The current step is learned: on to the next one. */
  private coachNext(): void {
    if (!this.coachOn) return;
    this.taught.add(this.coachOn.step);
    this.refreshCoach();
  }

  /** Finished, skipped, or the fight is over. */
  private endCoach(): void {
    if (!this.coach) return;
    this.coach.clear();
    this.coach.destroy({ children: true });
    this.coach = null;
    this.coachOn = null;
    this.setup.tutorial?.onDone();
  }

  // ================================================================ hand
  private layoutHand(animate = true): void {
    const n = this.cards.length;
    const { W } = this;
    // Shrink the hand a little as it grows so each card stays mostly visible
    // (its text is no longer cut off by the card on top of it).
    const scale = Math.max(0.215, Math.min(HAND_SCALE, (W - 14) / (CARD_W * (1 + 0.8 * Math.max(0, n - 1)))));
    const cw = CARD_W * scale;
    const spacing = n <= 1 ? 0 : Math.min(104, (W - 14 - cw) / (n - 1));
    const mid = (n - 1) / 2;
    this.cards.forEach((cv, i) => {
      const k = i - mid;
      cv.home = { x: W / 2 + k * spacing, y: this.handY + k * k * 3, rot: k * 0.05, scale };
      if (cv.parent === this.handLayer) this.handLayer.setChildIndex(cv, Math.min(i, this.handLayer.children.length - 1));
      if (this.drag?.card === cv) return;
      if (animate) {
        gsap.to(cv, { x: cv.home.x, y: cv.home.y, rotation: cv.home.rot, duration: 0.35, ease: 'power3.out' });
        gsap.to(cv.scale, { x: scale, y: scale, duration: 0.35, ease: 'power3.out' });
      } else {
        cv.position.set(cv.home.x, cv.home.y);
        cv.rotation = cv.home.rot;
        cv.scale.set(scale);
      }
    });
  }

  /** The damage a gold card (Midas Hex) would deal right now, shown under its text. */
  private liveNote(inst: CardInst): string {
    const n = this.combat.goldDamage(inst.def);
    return n === null ? '' : `(${n} damage)`;
  }

  /** A card as it stands in this fight: its Mastery level and live damage. */
  private battleCard(inst: CardInst, inHand = false): CardView {
    return new CardView(inst, false, undefined, this.combat.masteryOf(inst.def), this.liveNote(inst), inHand);
  }

  /** A card view for the hand, ready to be picked up. */
  private handCard(inst: CardInst): CardView {
    const cv = this.battleCard(inst, true);
    cv.eventMode = 'static';
    cv.cursor = 'pointer';
    cv.on('pointerdown', (e) => this.onDown(cv, e));
    return cv;
  }

  private async animateDraw(uid: number): Promise<void> {
    const inst = this.combat.hand.find((h) => h.uid === uid);
    if (!inst) return;
    const cv = this.handCard(inst);
    cv.position.set(this.deckChip.x, this.deckChip.y);
    cv.scale.set(0.05);
    cv.rotation = -0.6;
    this.handLayer.addChild(cv);
    this.cards.push(cv);
    this.updatePiles();
    this.layoutHand(true);
    cv.setPlayable(false);
    await wait(0.14);
  }

  private async animateLeave(uid: number, how: 'discard' | 'vanish', cast?: CardView): Promise<void> {
    let cv = cast && cast.inst.uid === uid ? cast : this.cards.find((c) => c.inst.uid === uid);
    if (!cv) return;
    this.cards = this.cards.filter((c) => c !== cv);
    this.updatePiles();
    const v = cv;
    v.eventMode = 'none';
    // a card that leaves the hand while it is enlarged takes its close-up with it
    if (this.inspecting?.source === v) this.closeInspect();
    if (how === 'vanish') {
      flashAt(this.fxLayer, v.x, v.y, 0xc8a0ff, 2);
      burst(this.fxLayer, v.x, v.y, 0xc8a0ff, 16, 90, 0.2);
      gsap.to(v, { alpha: 0, duration: 0.35, onComplete: () => kill(v) });
      gsap.to(v.scale, { x: v.scale.x * 1.3, y: v.scale.y * 1.3, duration: 0.35 });
    } else {
      gsap.to(v, { x: this.discardChip.x, y: this.discardChip.y, rotation: 0.8, duration: 0.32, ease: 'power2.in', onComplete: () => kill(v) });
      gsap.to(v.scale, { x: 0.05, y: 0.05, duration: 0.32, ease: 'power2.in' });
    }
    this.layoutHand(true);
    await wait(cast ? 0.1 : 0.12);
  }

  // ================================================================ input
  private local(e: FederatedPointerEvent): { x: number; y: number } {
    return this.toLocal(e.global);
  }

  private onDown(cv: CardView, e: FederatedPointerEvent): void {
    e.stopPropagation();
    this.tooltip.hide();
    // only a live card still in your hand can be picked up: a card that was just
    // played or discarded can linger on screen for a moment while it flies away
    if (this.busy || this.inspecting || cv.destroyed || !this.cards.includes(cv)) return;
    if (this.coachOn && this.coachOn.uid !== cv.inst.uid) return;
    const p = this.local(e);
    this.drag = { card: cv, start: p, off: { x: p.x - cv.x, y: p.y - cv.y }, moved: false, hist: [{ y: p.y, t: performance.now() }] };
  }

  private onMove(e: FederatedPointerEvent): void {
    const d = this.drag;
    if (!d) return;
    const p = this.local(e);
    if (!d.moved && Math.hypot(p.x - d.start.x, p.y - d.start.y) > 10) {
      d.moved = true;
      this.showCoach();
      gsap.killTweensOf(d.card);
      gsap.killTweensOf(d.card.scale);
      this.dragLayer.addChild(d.card);
      gsap.to(d.card.scale, { x: DRAG_SCALE, y: DRAG_SCALE, duration: 0.15 });
      gsap.to(d.card, { rotation: 0, duration: 0.15 });
      gsap.to(this.castZone, { alpha: 1, duration: 0.2 });
      d.off = { x: 0, y: 40 };
    }
    if (!d.moved) return;
    d.card.position.set(p.x - d.off.x, p.y - d.off.y);
    d.hist.push({ y: p.y, t: performance.now() });
    if (d.hist.length > 6) d.hist.shift();
    const over = d.card.y < this.playY;
    d.card.glow.tint = over ? 0xffd070 : 0x7af6ff;
  }

  private onUp(e: FederatedPointerEvent): void {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    gsap.to(this.castZone, { alpha: 0, duration: 0.2 });
    d.card.glow.tint = 0x7af6ff;
    if (!d.moved) {
      if (!this.busy && !d.card.destroyed && this.cards.includes(d.card)) this.inspect(d.card);
      this.showCoach();
      return;
    }
    const p = this.local(e);
    const h = d.hist;
    const dt = h.length > 1 ? h[h.length - 1].t - h[0].t : 1;
    const vy = h.length > 1 ? (h[h.length - 1].y - h[0].y) / Math.max(1, dt) : 0;
    const flick = vy < -0.9 && p.y < this.H - 120;
    if (d.card.y < this.playY || flick) {
      if (this.combat.canPlay(d.card.inst)) {
        void this.cast(d.card);
        return;
      }
      this.denied(d.card);
    }
    this.handLayer.addChild(d.card);
    this.layoutHand(true);
    this.showCoach();
  }

  private denied(cv: CardView): void {
    sfx('deny');
    const limit = this.combat.limitReached(cv.inst);
    const why = cv.inst.def.cost < 0 ? 'CANNOT BE PLAYED' : limit ? `${this.combat.playLimit()} CARDS PER TURN` : 'NOT ENOUGH MANA';
    if (limit && this.statTexts) {
      const t = this.statTexts.plays;
      gsap.fromTo(t.scale, { x: 1.6, y: 1.6 }, { x: 1, y: 1, duration: 0.4 });
      floatText(this.overlay, this.W / 2, this.H * 0.5 + 34, 'End your turn to play more', 0xffd7a0, 18, 20);
      return;
    }
    floatText(this.overlay, this.W / 2, this.H * 0.5, why, 0xff8a7a, 26, 30);
    shake(this.manaGem, 6, 0.3);
    gsap.fromTo(this.manaText.scale, { x: 1.4, y: 1.4 }, { x: 1, y: 1, duration: 0.4 });
    void cv;
  }

  private async cast(cv: CardView): Promise<void> {
    this.busy = true;
    if (this.coachOn) this.taught.add(this.coachOn.step);
    // the played card can no longer be tapped while it flies off
    cv.eventMode = 'none';
    this.refreshPlayable();
    this.cards = this.cards.filter((c) => c !== cv);
    this.layoutHand(true);
    this.dragLayer.addChild(cv);
    const cx = this.W / 2;
    const cy = this.H * 0.46;
    await new Promise<void>((r) => {
      gsap.timeline({ onComplete: r })
        .to(cv, { x: cx, y: cy, rotation: 0, duration: 0.2, ease: 'power3.out' })
        .to(cv.scale, { x: 0.44, y: 0.44, duration: 0.2, ease: 'power3.out' }, '<')
        .to(cv.scale, { x: 0.47, y: 0.47, duration: 0.12, ease: 'power2.out' });
    });
    flashAt(this.fxLayer, cx, cy, castColor(cv.inst.def), 3.2);
    sfx('card');
    gsap.to(cv, { alpha: 0.0, duration: 0.3, delay: 0.1 });
    const events = this.combat.play(cv.inst.uid);
    await this.playEvents(events, cv);
    // the discard/vanish animation destroys the card; if the fight ended first, clean it up
    if (!cv.destroyed && !this.combat.discard.includes(cv.inst) && !this.combat.vanished.includes(cv.inst)) kill(cv);
    this.updatePiles();
    if (!this.combat.over) {
      this.busy = false;
      this.refreshIntent();
      this.refreshPlayable();
    }
  }

  /** The End Turn button: asks first while a card in hand can still be played (Khen 2026-12-25). */
  private tapEndTurn(): void {
    if (this.busy || this.combat.over) return;
    const left = this.combat.hand.some((c) => this.combat.canPlay(c));
    // the tutorial's coach is pointing at this very button
    if (!left || !warningsOn() || this.coachOn?.step === 'end') return void this.endTurn();
    this.closeInspect();
    confirmBox(this.overlay, { W: this.W, H: this.H, ext: this.ext }, {
      text: 'Cards left to play. End turn?',
      label: 'endTurnYes',
      // just above the mana, card and hand size box (Khen 2026-12-25)
      bottom: this.H - 116,
      onYes: () => void this.endTurn(),
    });
  }

  private async endTurn(): Promise<void> {
    if (this.busy || this.combat.over) return;
    this.busy = true;
    this.closeInspect();
    this.refreshPlayable();
    gsap.fromTo(this.endBtn.scale, { x: 0.85, y: 0.85 }, { x: 1, y: 1, duration: 0.4, ease: 'back.out(3)' });
    gsap.fromTo(this.endBtn, { rotation: 0 }, { rotation: Math.PI, duration: 0.5, ease: 'power2.inOut', onComplete: () => { this.endBtn.rotation = 0; } });
    await this.playEvents(this.combat.endTurn());
    if (!this.combat.over) {
      this.busy = false;
      this.refreshPlayable();
    }
  }

  // ================================================================ inspect & info
  private inspect(src: CardView): void {
    if (this.inspecting || src.destroyed) return;
    const layer = new Container();
    const dim = new Graphics().rect(-this.ext - 10, -100, this.W + this.ext * 2 + 20, this.H + 200).fill({ color: 0x000000, alpha: 0.72 });
    layer.addChild(dim);
    const view = this.battleCard(src.inst);
    view.position.set(src.x, src.y);
    view.scale.set(src.scale.x);
    view.rotation = src.rotation;
    const playable = this.combat.canPlay(src.inst);
    view.setPlayable(playable);
    layer.addChild(view);
    src.visible = false;
    // keyword and status explanations, Dawncaster-style, along the top; tapping
    // an icon on the card brings its explanation to the front
    const keys = cardKeys(src.inst.def);
    const tipFor = (k: string, t: Tooltip): void => {
      const g = glossary(k);
      t.show(g.name, g.text, g.kind.toUpperCase(), g.kind === 'debuff' ? 0xff7a6a : g.kind === 'buff' ? 0x8ae08a : C.gold, k);
    };
    // Spell Mastery: the current level's passive under the card (nothing at M0)
    const mb = masteryBox(src.inst.def, this.combat.masteryOf(src.inst.def), this.W - 60);
    // the levels this card can still reach, along the bottom (Khen 2026-12-25)
    const lead = src.inst.def.runes?.[0];
    const levels = levelsAhead(src.inst.def.id).map(([id, label]): [string, string] => [lead ? `${id}~${lead}` : id, label]);
    const dockUnder = 30 + (mb ? mb.height + 8 : 0);
    let ty = this.top + 10;
    const panels: Record<string, Tooltip> = {};
    for (const k of keys.slice(0, 4)) {
      const t = new Tooltip(this.W - 24);
      t.x = 12;
      t.baseY = ty;
      tipFor(k, t);
      if (levels.length && ty > this.top + 10 && ty + t.height > evoPanelsEnd(this.H, dockUnder)) {
        t.destroy({ children: true });
        break;
      }
      layer.addChild(t);
      panels[k] = t;
      ty += t.height + 6;
    }
    for (const { key, sprite } of view.icons) {
      sprite.eventMode = 'static';
      sprite.cursor = 'pointer';
      sprite.on('pointerdown', (e) => e.stopPropagation());
      sprite.on('pointerup', (e) => e.stopPropagation());
      sprite.on('pointertap', (e) => {
        e.stopPropagation();
        const p = panels[key];
        if (p) {
          tipFor(key, p);
          gsap.fromTo(p.scale, { x: 1.04, y: 1.04 }, { x: 1, y: 1, duration: 0.3 });
        } else tipFor(key, this.tooltip);
      });
    }
    const hint = bodyText(playable ? 'Tap the card to cast it. Tap an icon to read it' : src.inst.def.cost < 0 ? 'This card cannot be played' : this.combat.limitReached(src.inst) ? `You already played ${this.combat.playLimit()} cards this turn` : 'Not enough mana', 17, playable ? 0xd8f8ff : 0xff9a8a);
    hint.anchor.set(0.5);
    layer.addChild(hint);
    if (mb) layer.addChild(mb);
    let targetY = Math.min(Math.max(ty + 200, this.H * 0.47), this.H - 360);
    let scale = INSPECT_SCALE;
    if (levels.length) {
      const dock = evoDock(this.H, ty + 14, dockUnder, INSPECT_SCALE);
      const { cw, stripY } = dock;
      scale = dock.scale;
      targetY = dock.y;
      // a dark shelf, so the level names read over the HUD behind them
      const shelf = new Graphics().rect(-this.ext - 10, stripY - 6, this.W + this.ext * 2 + 20, this.H - stripY + 106).fill({ color: 0x0a0706, alpha: 0.82 });
      shelf.eventMode = 'none';
      layer.addChildAt(shelf, 1);
      gsap.from(shelf, { alpha: 0, duration: 0.2 });
      // built once the card has landed, so the zoom stays smooth
      gsap.delayedCall(0.3, () => {
        if (layer.destroyed || this.inspecting?.layer !== layer) return;
        const mastery = this.combat.masteryOf(src.inst.def);
        const strip = evoStrip(levels, this.W - 24, cw, (id) => inspectCard(this, id, undefined, mastery), { mastery, center: true });
        strip.position.set(12, stripY);
        layer.addChild(strip);
        gsap.from(strip, { alpha: 0, duration: 0.18 });
      });
    }
    hint.position.set(this.W / 2, targetY + (CARD_H * scale) / 2 + 16);
    mb?.position.set(this.W / 2, hint.y + 18);
    this.overlay.addChild(layer);
    gsap.to(view, { x: this.W / 2, y: targetY, rotation: 0, duration: 0.3, ease: 'back.out(1.4)' });
    gsap.to(view.scale, { x: scale, y: scale, duration: 0.3, ease: 'back.out(1.4)' });
    dim.alpha = 0;
    gsap.to(dim, { alpha: 1, duration: 0.2 });
    this.inspecting = { view, source: src, layer };
    onBack(layer, () => this.closeInspect());

    let startY = 0;
    view.eventMode = 'static';
    view.on('pointerdown', (e) => {
      e.stopPropagation();
      startY = this.local(e).y;
    });
    view.on('pointerup', (e) => {
      e.stopPropagation();
      const dy = this.local(e).y - startY;
      if (dy < 30 && playable) this.castFromInspect();
      else if (!playable) this.denied(view);
    });
    dim.eventMode = 'static';
    dim.on('pointertap', (e) => {
      e.stopPropagation();
      this.closeInspect();
    });
  }

  private closeInspect(): void {
    const ins = this.inspecting;
    if (!ins) return;
    this.inspecting = null;
    this.showCoach();
    const { view, source, layer } = ins;
    layer.eventMode = 'none';
    if (source.destroyed) {
      // the card is gone (played or discarded meanwhile): just fade the close-up out
      gsap.to(layer, { alpha: 0, duration: 0.15, onComplete: () => kill(layer) });
      return;
    }
    gsap.to(view, { x: source.x, y: source.y, rotation: source.rotation, duration: 0.22, ease: 'power2.inOut' });
    gsap.to(view.scale, {
      x: source.scale.x,
      y: source.scale.y,
      duration: 0.22,
      ease: 'power2.inOut',
      onComplete: () => {
        if (!source.destroyed) source.visible = true;
        kill(layer);
      },
    });
    gsap.to(layer.children[0], { alpha: 0, duration: 0.2 });
  }

  private castFromInspect(): void {
    const ins = this.inspecting;
    if (!ins) return;
    this.inspecting = null;
    const { view, source, layer } = ins;
    if (this.busy || source.destroyed || !this.cards.includes(source)) {
      this.inspecting = ins;
      this.closeInspect();
      return;
    }
    layer.eventMode = 'none';
    // swap the real card into the big card's place, then cast it
    source.visible = true;
    source.position.copyFrom(view.position);
    source.scale.copyFrom(view.scale);
    source.rotation = 0;
    gsap.to(layer, { alpha: 0, duration: 0.15, onComplete: () => layer.destroy({ children: true }) });
    void this.cast(source);
  }

  /**
   * A foe without phases turns angry (if it has the art) once half its HP and
   * starting Armor are gone: Rick has 1 HP behind his Armor. A boss with phases
   * changes face together with its moves instead (the 'phase' event).
   */
  private angryAtHalf(hp: number, armor: number): void {
    if (this.combat.enemyDef.phases?.length || hp <= 0) return;
    if (hp + armor <= Math.ceil(this.enemyTough / 2)) this.enemy.enrage();
  }

  /** The enemy's painting: the run's storyline version, its own, or the house crest in a Duel. */
  /** Elites and bosses fall with the ink fatality (Khen 2026-12-27), normal enemies and Duel masters do not. */
  private get fatal(): boolean {
    return !this.setup.duel && ['elite', 'boss'].includes(this.combat.enemyDef.tier);
  }

  private enemyArt(): string {
    const own = `enemy_${this.setup.enemyArt ?? this.setup.enemyId}`;
    if (artHas(own)) return own;
    return this.setup.duel ? `crest_${this.setup.duel.house}` : `enemy_${this.setup.enemyId}`;
  }

  private showEnemyInfo(): void {
    if (this.inspecting || this.drag) return;
    const def = this.combat.enemyDef;
    const layer = new Container();
    const dim = new Graphics().rect(-this.ext - 10, -100, this.W + this.ext * 2 + 20, this.H + 200).fill({ color: 0x000000, alpha: 0.72 });
    layer.addChild(dim);
    const pw = this.W - 48;
    const box = new Container();
    const ghost = new Sprite(T(this.enemyArt()));
    ghost.anchor.set(0.5);
    ghost.scale.set(260 / Math.max(ghost.texture.width, ghost.texture.height));
    ghost.position.set(pw / 2, 120);
    ghost.alpha = 0.22;
    box.addChild(ghost);
    const name = headText(def.name, 40);
    name.position.set(pw / 2, 180);
    box.addChild(name);
    const tier = new Text({ text: this.setup.duel ? 'HOUSE MASTER · DUEL' : `ACT ${def.act} · ${def.tier.toUpperCase()}`, style: { fontFamily: FONT_HEAD, fontSize: 16, fill: 0x8ae08a, letterSpacing: 2 } });
    tier.anchor.set(0.5);
    tier.position.set(pw / 2, 210);
    box.addChild(tier);
    const rows: [string, string][] = [
      ['Health', `${this.combat.enemy.hp} / ${this.combat.enemy.maxHp}`],
      ...(this.combat.enemy.armor > 0 ? [['Armor', `${this.combat.enemy.armor} (stays until broken)`] as [string, string]] : []),
      ...(this.setup.duel
        ? [['Cards', `${this.combat.master.hand.length} in hand, ${this.combat.master.draw.length} in deck, ${this.combat.master.discard.length} used`] as [string, string], ['Mana', String(this.combat.master.mana)] as [string, string]]
        : [['Pattern', [...new Set(this.combat.pattern().map((p) => p.name))].join(' → ')] as [string, string]]),
      ...enemyTraits(def).map((t) => [t.kind === 'fast' ? 'Passive' : t.kind === 'resist' ? 'Resist' : 'Prone', t.kind === 'fast' ? 'Fast Recovery' : `${STATUSES[t.icon]?.name ?? t.icon} (${t.kind === 'resist' ? 'half' : 'double'})`] as [string, string]),
    ];
    let y = 240;
    for (const [k, v] of rows) {
      const a = bodyText(k, 18, C.text);
      a.position.set(24, y);
      const b = bodyText(v, 18, C.text, { align: 'right', wordWrap: true, wordWrapWidth: pw - 140 });
      b.anchor.set(1, 0);
      b.position.set(pw - 24, y);
      box.addChild(a, b);
      y += Math.max(28, b.height + 8);
    }
    if (def.gimmick) {
      const g = richBody(def.gimmick + '.', 18, 0xf0a050, { align: 'center', wordWrapWidth: pw - 48, fontStyle: 'italic' });
      g.pivot.x = (pw - 48) / 2;
      g.position.set(pw / 2, y + 14);
      box.addChild(g);
      y += 14 + g.height;
    }
    // the panel grows to fit (long patterns, Resist / Prone rows)
    const ph = Math.max(420, y + 56);
    box.addChildAt(panel(pw, ph, 10, 0.97), 0);
    box.position.set(24, Math.max(this.top + 60, this.H * 0.5 - ph / 2 - 40));
    const close = bodyText('Tap anywhere to close', 15, C.textDim);
    close.anchor.set(0.5);
    close.position.set(pw / 2, ph - 22);
    box.addChild(close);
    layer.addChild(box);
    this.overlay.addChild(layer);
    layer.alpha = 0;
    gsap.to(layer, { alpha: 1, duration: 0.2 });
    gsap.from(box.scale, { x: 0.85, y: 0.85, duration: 0.3, ease: 'back.out(2)' });
    layer.eventMode = 'static';
    const closeInfo = (): void => {
      layer.eventMode = 'none';
      gsap.to(layer, { alpha: 0, duration: 0.15, onComplete: () => layer.destroy({ children: true }) });
    };
    layer.on('pointertap', (e) => {
      e.stopPropagation();
      closeInfo();
    });
    onBack(layer, closeInfo);
  }

  /**
   * Who you are (tap your portrait): the portrait's name, your origin, and the
   * origin's stats, passive and starting relic, worded as on the origin screen.
   * Tap anywhere to close.
   */
  private showOrigin(): void {
    if (this.inspecting || this.drag) return;
    const o = ORIGINS[this.setup.origin ?? ''];
    if (!o) return;
    this.tooltip.hide();
    const p = this.combat.player;
    const layer = new Container();
    const dim = new Graphics().rect(-this.ext - 10, -100, this.W + this.ext * 2 + 20, this.H + 200).fill({ color: 0x000000, alpha: 0.72 });
    layer.addChild(dim);
    const pw = this.W - 40;
    const box = new Container();
    const items: Container[] = [];
    const who = o.portraits?.[this.setup.face ?? '']?.name ?? 'You';
    const title = headText(who, 30);
    title.position.set(pw / 2, 32);
    items.push(title);
    const sub = new Text({ text: `${o.name.toUpperCase()} · ${p.hp}/${p.maxHp} HP`, style: { fontFamily: FONT_HEAD, fontSize: 14, fill: 0x8ae08a, letterSpacing: 2 } });
    sub.anchor.set(0.5, 0);
    sub.position.set(pw / 2, 54);
    items.push(sub);
    let y = 84;
    const fs = 16;
    const line = (label: string, text: string, icon?: Sprite): void => {
      const tag = bodyText(label, fs - 3, C.gold, { fontWeight: '600', letterSpacing: 2 });
      tag.position.set(18, y);
      items.push(tag);
      y += tag.height + 2;
      const x = icon ? 58 : 18;
      if (icon) {
        icon.anchor.set(0.5);
        icon.width = icon.height = 32;
        icon.position.set(36, y + 14);
        items.push(icon);
      }
      const t = richBody(text, fs, C.text, { wordWrapWidth: pw - x - 18, lineHeight: Math.round(fs * 1.25) });
      t.position.set(x, y);
      items.push(t);
      y += Math.max(t.height, icon ? 30 : 0) + 10;
    };
    line('STATS', o.stat_text);
    line('PASSIVE', o.passive_text);
    const relic = RELIC_BY_ID[o.relic];
    if (relic) line(`STARTING RELIC · ${relic.name.toUpperCase()}`, relic.text, new Sprite(relicTex(relic.id)));
    const held = TITLE_BY_ID[this.setup.title ?? ''];
    if (held) line(`TITLE · ${held.name.toUpperCase()}`, held.text);
    y += 2;
    const hint = bodyText('Block is removed at the start of your turn; Armor stays. Tap anywhere to close.', 13, C.textDim, { align: 'center', wordWrap: true, wordWrapWidth: pw - 40 });
    hint.anchor.set(0.5, 0);
    hint.alpha = 0.8;
    hint.position.set(pw / 2, y);
    items.push(hint);
    const ph = y + hint.height + 14;
    box.addChild(panel(pw, ph, 10, 0.97), ...items);
    box.position.set(20, Math.max(this.top + 60, (this.H - ph) / 2 - 40));
    layer.addChild(box);
    this.overlay.addChild(layer);
    layer.alpha = 0;
    gsap.to(layer, { alpha: 1, duration: 0.2 });
    gsap.from(box.scale, { x: 0.9, y: 0.9, duration: 0.25, ease: 'back.out(2)' });
    layer.eventMode = 'static';
    const close = (): void => {
      layer.eventMode = 'none';
      gsap.to(layer, { alpha: 0, duration: 0.15, onComplete: () => layer.destroy({ children: true }) });
    };
    layer.on('pointertap', (e) => {
      e.stopPropagation();
      close();
    });
    onBack(layer, close);
  }

  /**
   * Battle history (tap the enemy): last turn's moves and damage by source,
   * this turn so far, and the whole fight. Tap anywhere to close.
   */
  private showHistory(): void {
    if (this.inspecting || this.drag) return;
    this.tooltip.hide();
    const c = this.combat;
    const layer = new Container();
    const dim = new Graphics().rect(-this.ext - 10, -100, this.W + this.ext * 2 + 20, this.H + 200).fill({ color: 0x000000, alpha: 0.72 });
    layer.addChild(dim);
    const pw = this.W - 40;
    const box = new Container();
    const items: Container[] = [];
    const labelW = 86;
    let y = 0;
    const title = headText('Battle History', 32);
    title.position.set(pw / 2, 32);
    items.push(title);
    const sub = new Text({ text: `${c.enemyDef.name.toUpperCase()} · TURN ${c.turn}`, style: { fontFamily: FONT_HEAD, fontSize: 14, fill: 0x8ae08a, letterSpacing: 2 } });
    sub.anchor.set(0.5, 0);
    sub.position.set(pw / 2, 54);
    items.push(sub);
    y = 84;
    const section = (name: string): void => {
      const line = new Graphics().rect(16, y + 9, pw - 32, 1).fill({ color: 0xc8a060, alpha: 0.35 });
      const t = new Text({ text: name, style: { fontFamily: FONT_HEAD, fontSize: 16, fill: 0xffc860, letterSpacing: 2 } });
      t.anchor.set(0.5, 0);
      t.position.set(pw / 2, y);
      const back = new Graphics().rect(pw / 2 - t.width / 2 - 8, y, t.width + 16, 20).fill(0x1a120c);
      items.push(line, back, t);
      y += 28;
    };
    const row = (k: string, v: string, col: number = C.text): void => {
      const a = bodyText(k, 15, C.textDim, { fontWeight: '600' });
      a.position.set(18, y);
      const b = bodyText(v, 15, col, { wordWrap: true, wordWrapWidth: pw - 36 - labelW });
      b.position.set(18 + labelW, y);
      items.push(a, b);
      y += Math.max(22, b.height + 4);
    };
    const last = c.log.length >= 2 ? c.log[c.log.length - 2] : null;
    const now = c.log[c.log.length - 1];
    if (last) {
      section(`LAST TURN (TURN ${last.turn})`);
      row('You cast', castLine(last));
      row('Enemy used', last.enemy.join(', ') || 'nothing');
      row('You dealt', dmgLine(last.toEnemy), 0xffb070);
      row('You took', dmgLine(last.toPlayer), 0xff8a8a);
      y += 8;
    }
    if (now && (hasActivity(now) || !last)) {
      section(`THIS TURN (TURN ${now.turn})`);
      row('You cast', castLine(now));
      row('You dealt', dmgLine(now.toEnemy), 0xffb070);
      row('You took', dmgLine(now.toPlayer), 0xff8a8a);
      y += 8;
    }
    const tot = c.logTotals();
    section('WHOLE FIGHT');
    row('You dealt', dmgLine(tot.toEnemy), 0xffb070);
    row('You took', dmgLine(tot.toPlayer), 0xff8a8a);
    y += 10;
    const hint = bodyText("Tap anywhere to close. Tap the enemy's name for its moves.", 13, C.textDim, { align: 'center', wordWrap: true, wordWrapWidth: pw - 40 });
    hint.anchor.set(0.5, 0);
    hint.alpha = 0.8;
    hint.position.set(pw / 2, y);
    items.push(hint);
    const ph = y + hint.height + 14;
    box.addChild(panel(pw, ph, 10, 0.97), ...items);
    box.position.set(20, Math.max(this.top + 60, (this.H - ph) / 2 - 40));
    layer.addChild(box);
    this.overlay.addChild(layer);
    layer.alpha = 0;
    gsap.to(layer, { alpha: 1, duration: 0.2 });
    gsap.from(box.scale, { x: 0.9, y: 0.9, duration: 0.25, ease: 'back.out(2)' });
    layer.eventMode = 'static';
    const close = (): void => {
      layer.eventMode = 'none';
      gsap.to(layer, { alpha: 0, duration: 0.15, onComplete: () => layer.destroy({ children: true }) });
    };
    layer.on('pointertap', (e) => {
      e.stopPropagation();
      close();
    });
    onBack(layer, close);
  }

  /** Duel: the master's planned cards for next turn, then its whole deck. Tap anywhere to close. */
  private showMasterCards(): void {
    if (this.inspecting || this.drag || !this.setup.duel) return;
    this.tooltip.hide();
    const c = this.combat;
    const layer = new Container();
    layer.addChild(new Graphics().rect(-this.ext - 10, -100, this.W + this.ext * 2 + 20, this.H + 200).fill({ color: 0x000000, alpha: 0.9 }));
    const cols = 4;
    const gap = 8;
    const cw = (this.W - 32 - gap * (cols - 1)) / cols;
    const sc = cw / CARD_W;
    const ch = CARD_H * sc;
    let y = this.top + 70;
    const heading = (t: string): void => {
      const h = headText(t, 24);
      h.position.set(this.W / 2, y);
      layer.addChild(h);
      y += 26;
    };
    const row = (defs: CardInst['def'][]): void => {
      defs.forEach((d, i) => {
        const v = new CardView({ uid: -1, def: d }, false, undefined, 0);
        v.scale.set(sc);
        v.eventMode = 'none';
        v.position.set(16 + (i % cols) * (cw + gap) + cw / 2, y + Math.floor(i / cols) * (ch + gap) + ch / 2);
        layer.addChild(v);
      });
      y += Math.ceil(defs.length / cols) * (ch + gap) + 18;
    };
    heading('Next turn');
    if (c.master.plan.length) row(c.master.plan.map((k) => k.def));
    else {
      const t = bodyText('Pass', 18, C.textDim);
      t.anchor.set(0.5, 0);
      t.position.set(this.W / 2, y);
      layer.addChild(t);
      y += 40;
    }
    heading(`Deck (${this.setup.duel.deck.length})`);
    row(this.setup.duel.deck.map((id) => cardDef(id)));
    this.overlay.addChild(layer);
    layer.alpha = 0;
    gsap.to(layer, { alpha: 1, duration: 0.2 });
    layer.eventMode = 'static';
    const close = (): void => {
      layer.eventMode = 'none';
      gsap.to(layer, { alpha: 0, duration: 0.15, onComplete: () => layer.destroy({ children: true }) });
    };
    layer.on('pointertap', (e) => {
      e.stopPropagation();
      close();
    });
    onBack(layer, close);
  }

  /** After an ad revive: back at half max HP and the fight goes on. */
  private async revived(): Promise<void> {
    const c = this.combat;
    this.intent.visible = true;
    const before = c.turnEndingNow;
    await this.playEvents(c.revive(Math.ceil(c.player.maxHp / 2)));
    if (c.over) return;
    if (!before) this.setTurnUi(true);
    this.updatePiles();
    this.busy = false;
    this.refreshIntent();
    this.refreshPlayable();
  }

  private showResult(win: boolean): void {
    if (win) sfx('victory');
    const layer = new Container();
    onBack(layer, () => undefined);
    const dim = new Graphics().rect(-this.ext - 10, -100, this.W + this.ext * 2 + 20, this.H + 200).fill({ color: 0x000000, alpha: 0.7 });
    layer.addChild(dim);
    const cy = this.H * 0.42;
    const rays = new Graphics();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      rays.moveTo(0, 0).lineTo(Math.cos(a) * 420, Math.sin(a) * 420).lineTo(Math.cos(a + 0.12) * 420, Math.sin(a + 0.12) * 420).fill({ color: win ? 0xffc860 : 0xff3a2a, alpha: 0.12 });
    }
    rays.position.set(this.W / 2, cy);
    layer.addChild(rays);
    gsap.to(rays, { rotation: Math.PI * 2, duration: 40, repeat: -1, ease: 'none' });
    const last = this.setup.index + 1 >= this.setup.total;
    const title = headText(win ? 'VICTORY' : 'DEFEATED', 84, win ? {} : { fill: 0xff5a4a });
    title.position.set(this.W / 2, cy);
    layer.addChild(title);
    const res = this.setup.result;
    const sub = bodyText(
      res
        ? win
          ? res.winText
          : res.loseText
        : win
        ? last
          ? 'All three Act 1 foes are beaten. That is the whole combat slice for now.'
          : `The ${this.combat.enemyDef.name} is beaten. You keep your HP (${this.combat.player.hp}/${this.combat.player.maxHp}) for the next fight.`
        : `The ${this.combat.enemyDef.name} got the better of you.`,
      19,
      C.text,
      { align: 'center', wordWrap: true, wordWrapWidth: this.W - 60 },
    );
    sub.anchor.set(0.5, 0);
    sub.position.set(this.W / 2, cy + 56);
    layer.addChild(sub);
    const label = res ? (win ? res.winButton : res.loseButton) : win ? (last ? 'PLAY AGAIN' : 'NEXT FOE') : 'TRY AGAIN';
    const btn = new Button(label, 220, 56, () => {
      if (reviving) return;
      this.onDone(win, this.combat.player.hp, this.combat.slotPlays, this.combat.deathSaved, this.combat.stats());
    }, win ? 'green' : 'red');
    btn.position.set(this.W / 2, cy + 56 + sub.height + 60);
    layer.addChild(btn);
    // rewarded ad: once per run, get back up at half HP (shown only while an ad is loaded)
    let reviving = false;
    if (!win && this.setup.adRevive) {
      const rv = new Button('WATCH AD TO REVIVE', 300, 56, () => void doRevive(), 'green');
      rv.position.set(this.W / 2, btn.y + 76);
      rv.label = 'adRevive';
      const note = bodyText(`Back at half HP (${Math.ceil(this.combat.player.maxHp / 2)}). Once per run.`, 16, C.textDim, { align: 'center' });
      note.anchor.set(0.5, 0);
      note.position.set(this.W / 2, rv.y + 34);
      layer.addChild(rv, note);
      const sync = (): void => {
        rv.visible = note.visible = !reviving && ads().ready('revive');
      };
      sync();
      const off = ads().onChange(sync);
      layer.on('destroyed', off);
      const doRevive = async (): Promise<void> => {
        if (reviving || !ads().ready('revive')) return;
        reviving = true;
        rv.alpha = 0.5;
        const earned = await ads().show('revive');
        if (layer.destroyed) return;
        if (!earned) {
          // closed early or failed: no revive, the run can still end normally (or try again if another ad loads)
          reviving = false;
          rv.alpha = 1;
          sync();
          floatText(this.overlay, this.W / 2, rv.y - 40, 'NO REWARD: AD NOT FINISHED', 0xff8a7a, 22, 30);
          return;
        }
        this.setup.onAdRevive?.();
        this.setup.adRevive = false;
        off();
        gsap.killTweensOf(rays);
        gsap.to(layer, { alpha: 0, duration: 0.25, onComplete: () => layer.destroy({ children: true }) });
        await this.revived();
      };
    }
    this.overlay.addChild(layer);
    dim.alpha = 0;
    gsap.to(dim, { alpha: 1, duration: 0.3 });
    gsap.from(title.scale, { x: 2.6, y: 2.6, duration: 0.5, ease: 'back.out(1.6)' });
    gsap.from(title, { alpha: 0, duration: 0.25 });
    gsap.from([sub, btn], { alpha: 0, y: '+=20', duration: 0.4, delay: 0.35, stagger: 0.1 });
    if (win) {
      for (let i = 0; i < 4; i++) gsap.delayedCall(0.1 + i * 0.15, () => burst(this.overlay, this.W / 2 + (Math.random() - 0.5) * 240, cy + (Math.random() - 0.5) * 80, 0xffd070, 18, 160, 0.26));
    }
  }
  /** Mastery proc label: small gold "M10", and under it each effect as amount then icon ("3 [Burn]"). */
  private masteryFloat(x: number, y: number, level: number, fx: { op: string; status?: string; amount: number }[]): void {
    const box = new Container();
    box.eventMode = 'none';
    const lv = numText(`M${level}`, 13, C.gold);
    lv.position.set(0, -14);
    box.addChild(lv);
    const row = new Container();
    let rx = 0;
    for (const f of fx) {
      const n = numText(f.op === 'strip_armor' ? `-${f.amount}` : String(f.amount), 20, 0xffffff);
      n.anchor.set(0, 0.5);
      n.position.set(rx, 0);
      row.addChild(n);
      rx += n.width + 2;
      const ic = new Sprite(masteryIcon(f.op, f.status));
      ic.scale.set(22 / Math.max(1, ic.texture.height));
      ic.anchor.set(0, 0.5);
      ic.position.set(rx, 0);
      row.addChild(ic);
      rx += ic.width + 8;
    }
    row.position.set(-(rx - 8) / 2, 8);
    box.addChild(row);
    const half = Math.max(rx / 2, 20) + 6;
    box.position.set(Math.min(Math.max(x, half), 390 - half), y);
    box.scale.set(0.2);
    this.frontFx.addChild(box);
    gsap.to(box.scale, { x: 1, y: 1, duration: 0.35, ease: 'back.out(3)' });
    gsap.to(box, { y: y - 30, duration: 1.1, ease: 'power2.out' });
    gsap.to(box, { alpha: 0, duration: 0.35, delay: 0.9, onComplete: () => box.destroy({ children: true }) });
  }
}
