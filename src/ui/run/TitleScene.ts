// Title screen: a mobile-game lobby layout (top bar, side buttons, big Play, bottom nav).

import { Container, Graphics, Rectangle, Sprite, type FederatedPointerEvent } from 'pixi.js';
import gsap from 'gsap';
import { APK_URL, canPromptInstall, isAndroid, isIOS, isInstalled, isNativeApp, onInstallChange, promptInstall } from '../../pwa';
import { C, bodyText, headText, numText } from '../theme';
import { Btn, Ctx, RunScreen, SCREEN_BG, bgTexture, panel, vGrad, type Tone } from './kit';
import { onBack } from '../back';
import { dailyState, duelDays, meta, modeOpen, playerLevel, showcase } from '../../game/meta';
import { FAMILIAR_BY_ID } from '../../game/data';
import { dayKey, liveStreak, monthGrid, wonOn } from '../../game/daily';
import { dayHouse, rivalDay } from '../../game/rival';
import { crest } from './QuizScene';
import { familiarFigure } from '../familiarArt';
import { heldTitle, unclaimed, unlockedTitles } from '../../game/milestones';
import { openRunHistory } from './RunHistory';
import { trophy } from './HouseCup';
import { openTitlePicker, titlePill } from './TitlePick';
import { roundButton } from '../hud';
import { T, has } from '../assets';
import { centreLine } from '../uiArt';
import { NAV, artOr, hudIcon, navBar, type NavKey } from './navBar';
import { DRAFT_TRACK, playMusic, sfx } from '../../audio/audio';
import { CORRUPTED_LEVELS, corruptedName, corruptedOpen } from '../../game/portal';

/** Corrupted level buttons: easier to harder. */
const LEVEL_TONE: Tone[] = ['green', 'gold', 'red'];
import { openPortal, portalButton } from './Portal';
import { streakCalendar, streakFlame, type Month } from './calendar';

/** The title's ways into the Store, Library and Bestiary pages. */
export interface TitleNav {
  store: () => void;
  library: () => void;
  /** The Bestiary; with a familiar id it opens straight on that familiar's page. */
  bestiary: (familiar?: string) => void;
  houseCup: () => void;
  /** Google's COIN ranking (Android app only). */
  leaderboard?: () => void;
  settings: () => void;
  /** The (?) How to play page. */
  help: () => void;
  /** Start a Corrupted run at a level (1-3) (shown once the Hollow Door is broken). */
  corrupted: (level: number) => void;
  /** Start today's Daily Challenge (the run save, if any, is already confirmed away). */
  daily: () => void;
  /** The date of the saved run when it is a Daily Challenge (Continue plays it). */
  savedDaily?: string;
  /** The Duel page (button under the Hollow Door). */
  rival?: () => void;
}

declare const __BUILD__: string;

/** Top bar (gear, COIN) height. */
const BAR = 52;
/** Big Play / Continue button and the side tabs beside it. */
const PLAY_W = 190;
const PLAY_H = 70;
const SIDE_W = 80;
/** Round side buttons (left and right columns) and the room one takes with its label. */
const SIDE_R = 27;
/** Round icon buttons in the top bar row beside the gear: radius and spacing. */
const BAR_R = 19;
const BAR_STEP = 46;
/** The player level's two lines, from the bar's centre line. */
const LV_Y = -13;
const LV_NUM_Y = 8;
/** Room the held-title row takes above Play. */
const TITLE_ROW = 62;
/** Room the most-picked familiars take under the logo; size of the top one and of #2 / #3. */
const FAM_ROW = 108;
const FAM_TOP = 90;
const FAM_SIDE = 62;
/** Distance between neighbours in the swipeable familiar row (at the row's own scale). */
const FAM_SPACING = 92;
/** Width of the painted title logo in the logo block's units (Khen: small, so the castle shows). */
const LOGO_W = 170;

/** Decorative pieces never take taps (a static screen hit-tests every child). */
function deco<T extends Container>(x: T): T {
  x.eventMode = 'none';
  return x;
}

/**
 * Home screen, laid out like a mobile game lobby: a top bar (settings, COIN),
 * round buttons down both sides of the logo, a big Play button low down and a
 * bottom nav of the meta pages.
 */
export class TitleScene extends RunScreen {
  private hasSave: boolean;
  /** A title is earned: its row sits above Play. */
  private titled = unlockedTitles().length > 0;
  private titleRow = new Container();
  private navRow = new Container();
  private barIcons = new Container();
  /** Player level in the middle of the top bar, and where the COIN counter beside it starts. */
  private level = deco(levelMark(playerLevel()));
  private coinLeft = 0;
  /** The showcased familiars (chosen in the Bestiary, else the 3 most picked), the middle one first. */
  private topFams = showcase().filter((s) => FAMILIAR_BY_ID[s.id]);
  private onContinue: () => void;
  private onNew: () => void;
  private nav: TitleNav;
  /** Corrupted mode is open: its button sits left of Play. */
  private corrupted = corruptedOpen();

  constructor(ctx: Ctx, hasSave: boolean, onContinue: () => void, onNew: () => void, nav: TitleNav, startHistory = false) {
    super(ctx);
    this.nav = nav;
    this.hasSave = hasSave;
    this.onContinue = onContinue;
    this.onNew = onNew;
    // the painting starts under the top bar and a little lower, so the castle sits lower on the
    // screen (Khen 2026-12-15); its dark foot spills past the bottom, under the nav bar
    const art = this.paintBg(bgTexture(SCREEN_BG.title), 0.25, 'top');
    art.y = this.top + BAR + this.H * 0.04;
    // above it: the painting's own night-sky colour, fading into its top edge (no visible seam)
    const sky = new Graphics();
    sky.rect(-this.ext - 2, 0, this.W + this.ext * 2 + 4, art.y + 1).fill(0x0d1219);
    sky.rect(-this.ext - 2, art.y, this.W + this.ext * 2 + 4, 60).fill({ fill: vGrad([[0, '#0d1219ff'], [1, '#0d121900']]) });
    this.bg.addChildAt(sky, this.bg.getChildIndex(art) + 1);
    this.vignette(90, 300);
    this.sparkles();
    this.logo();
    this.topBar();
    this.sideButtons();
    this.content.addChild(this.barIcons);
    this.drawBarIcons();
    onInstallChange(() => !this.destroyed && this.drawBarIcons());
    this.playRow();
    this.content.addChild(this.navRow);
    this.drawNav();
    const v = deco(bodyText(`Early build ${typeof __BUILD__ === 'string' ? __BUILD__ : 'dev'}`, 11, 0x8a7a68));
    v.anchor.set(1, 1);
    v.alpha = 0.8;
    v.position.set(this.W - 8, this.navTop - 4);
    this.content.addChild(v);
    // the History tab of another page's nav bar lands here with History open
    if (startHistory) this.openHistory();
  }

  private get navTop(): number {
    return this.H - NAV;
  }

  /** Centre line of the Play row. */
  private get playY(): number {
    return this.navTop - 20 - PLAY_H / 2;
  }

  /** Top of the Play row (and the held title above it); the logo must stay above it. */
  private get buttonsTop(): number {
    return this.playY - PLAY_H / 2 - (this.titled ? TITLE_ROW : 0);
  }

  private logo(): void {
    // The logo sits under the castle in bg_title, between the top bar and the
    // Play row (with the familiar row under it), shrunk if the room is short.
    // Its block runs from 72 above the centre line to 146 below it (218 tall).
    // On tall screens the familiars grow (up to 1.4x) and stand just above Play.
    const fams = this.topFams.length ? FAM_ROW : 0;
    const feet = this.buttonsTop - 14;
    const areaTop = this.top + BAR + Math.max(8, this.H * (fams ? 0.1 : 0.18) - BAR);
    const areaBottom = feet - (fams ? Math.min(FAM_ROW * 1.4, Math.max(FAM_ROW, (feet - areaTop - 218) * 0.6)) : 0);
    const k = Math.min(1, Math.max(fams ? 0.45 : 0.55, (areaBottom - areaTop) / 218));
    const cy = Math.min(this.top + this.H * (fams ? 0.4 : 0.45), (areaTop + areaBottom) / 2 - 37 * k);
    const box = deco(new Container());
    box.position.set(this.W / 2, cy);
    box.scale.set(k);
    const glow = new Graphics();
    for (let i = 0; i < 30; i++) glow.circle(0, 0, 20 + i * 4).fill({ color: 0xffc860, alpha: 0.018 });
    glow.position.set(0, 20);
    box.addChild(glow);
    gsap.to(glow.scale, { x: 1.12, y: 1.12, duration: 2.4, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    // Khen's painted gold logo (tools/art/import_title_logo.py), centred where the old
    // two-line text was (y 24), at half that size; drawn text stays as the fallback
    const words: Container[] = [];
    if (has('title_logo')) {
      const art = new Sprite(T('title_logo'));
      art.anchor.set(0.5);
      art.scale.set(LOGO_W / art.texture.width);
      art.position.set(0, 24);
      box.addChild(art);
      words.push(art);
    } else {
      const peak = headText('Peak', 110);
      peak.position.set(0, -18);
      const magic = headText('Magic', 110);
      magic.position.set(0, 70);
      box.addChild(peak, magic);
      words.push(peak, magic);
    }
    const small = has('title_logo');
    const tag = bodyText('A WIZARD-SCHOOL ROGUELIKE', small ? 11 : 17, C.goldLight, { letterSpacing: small ? 2 : 3, fontWeight: '600' });
    tag.anchor.set(0.5);
    tag.position.set(0, small ? 84 : 134);
    box.addChild(tag);
    this.content.addChild(box);
    gsap.from(words, { alpha: 0, y: '-=30', duration: 0.7, stagger: 0.12, ease: 'power3.out' });
    gsap.from(tag, { alpha: 0, duration: 0.6, delay: 0.5 });
    if (fams) {
      // on short screens the row shrinks to fit under the tagline
      const under = cy + 146 * k + 8;
      const f = Math.min(1.4, Math.max(0.5, (feet - under) / (FAM_TOP + 10)));
      this.familiarRow(feet, f);
    }
  }

  /**
   * The showcased familiars, between the tagline and the held title / Play:
   * a looping row that scrolls sideways with a swipe (Khen 2026-12-16). The
   * one in the middle is big, the ones either side smaller and see-through;
   * on release the row snaps to the nearest one. A tap (not a swipe) opens
   * that familiar's Bestiary page. The first showcased familiar starts in the middle.
   * `feet` is their ground line, `scale` shrinks the row on short screens.
   */
  private familiarRow(feet: number, scale = 1): void {
    const row = new Container();
    row.position.set(this.W / 2, feet);
    row.scale.set(scale);
    // ring order: #2, #1, #3, so #1 starts in the middle with #2 left and #3 right
    const ranks = [1, 0, 2].filter((r) => this.topFams[r]);
    const n = ranks.length;
    const loop = n >= 3;
    const small = FAM_SIDE / FAM_TOP;
    const items = ranks.map((rank) => {
      const slot = this.topFams[rank];
      const it = new Container();
      it.addChild(deco(new Graphics().ellipse(0, -2, FAM_TOP * 0.34, FAM_TOP * 0.07).fill({ color: 0x000000, alpha: 0.4 })));
      it.addChild(familiarFigure(slot.id, FAM_TOP, true, slot.stage));
      // the figure takes no taps itself: a box around it does
      const hit = new Container();
      hit.label = `showcase-${slot.id}`;
      hit.hitArea = new Rectangle(-FAM_TOP * 0.5, -FAM_TOP * 1.05, FAM_TOP, FAM_TOP * 1.1);
      hit.eventMode = 'static';
      hit.cursor = 'pointer';
      hit.on('pointertap', () => {
        if (moved) return; // the end of a swipe, not a tap
        sfx('tap');
        this.nav.bestiary(slot.id);
      });
      it.addChild(hit);
      row.addChild(it);
      return { it, hit };
    });
    // small dots under the row: which one is in the middle
    const dots = n > 1 ? deco(new Container()) : null;
    if (dots) {
      for (let i = 0; i < n; i++) dots.addChild(new Graphics().circle((i - (n - 1) / 2) * 10, 9, 2.6).fill({ color: C.goldLight }));
      row.addChild(dots);
    }
    // pos = the (fractional) ring index sitting in the middle
    const view = { pos: ranks.indexOf(0) };
    const offset = (i: number): number => {
      let d = i - view.pos;
      if (loop) d = ((((d + n / 2) % n) + n) % n) - n / 2;
      return d;
    };
    const layout = (): void => {
      const order: { it: Container; d: number }[] = [];
      items.forEach(({ it, hit }, i) => {
        const d = offset(i);
        const a = Math.min(1, Math.abs(d));
        it.position.set(d * FAM_SPACING, 0);
        it.scale.set(1 - (1 - small) * a);
        // past one step out the figure fades away (in a loop of 3 it wraps to the other side there)
        it.alpha = Math.abs(d) <= 1 ? 1 - 0.4 * a : Math.max(0, 0.6 * (1.5 - Math.abs(d)) * 2);
        hit.eventMode = it.alpha > 0.05 ? 'static' : 'none';
        order.push({ it, d: Math.abs(d) });
      });
      // the nearest to the middle in front
      order.sort((x, y) => y.d - x.d).forEach((o, z) => row.setChildIndex(o.it, z));
      if (dots) {
        const mid = ((Math.round(view.pos) % n) + n) % n;
        dots.children.forEach((c, i) => (c.alpha = i === mid ? 1 : 0.35));
      }
    };
    layout();
    // swipe: the whole strip across the screen at the row's height drags it
    let downX: number | null = null;
    let startPos = 0;
    let moved = false;
    if (n > 1) {
      const halfW = (this.W / 2 + this.ext) / scale;
      row.hitArea = new Rectangle(-halfW, -FAM_TOP * 1.1, halfW * 2, FAM_TOP * 1.1 + 14);
      row.eventMode = 'static';
      row.on('pointerdown', (e: FederatedPointerEvent) => {
        gsap.killTweensOf(view);
        downX = e.getLocalPosition(row).x;
        startPos = view.pos;
        moved = false;
      });
      row.on('globalpointermove', (e: FederatedPointerEvent) => {
        if (downX === null) return;
        const dx = e.getLocalPosition(row).x - downX;
        if (Math.abs(dx) > 8) moved = true;
        if (!moved) return;
        let p = startPos - dx / FAM_SPACING;
        if (!loop) p = Math.max(-0.25, Math.min(n - 0.75, p));
        view.pos = p;
        layout();
      });
      const up = (): void => {
        if (downX === null) return;
        downX = null;
        if (!moved) return;
        // snap to the nearest; a short flick still moves one step
        let target = Math.round(view.pos);
        if (target === Math.round(startPos) && Math.abs(view.pos - startPos) > 0.15) target += view.pos > startPos ? 1 : -1;
        if (!loop) target = Math.max(0, Math.min(n - 1, target));
        gsap.to(view, {
          pos: target,
          duration: 0.3,
          ease: 'power2.out',
          onUpdate: layout,
          onComplete: () => {
            if (loop) view.pos = ((view.pos % n) + n) % n;
            layout();
          },
        });
      };
      row.on('pointerup', up);
      row.on('pointerupoutside', up);
      row.on('destroyed', () => gsap.killTweensOf(view));
    } else {
      row.eventMode = 'passive';
    }
    this.content.addChild(row);
    gsap.from(row, { alpha: 0, duration: 0.8, delay: 0.6 });
  }

  private sparkles(): void {
    for (let i = 0; i < 30; i++) {
      const s = new Graphics().star(0, 0, 4, 3 + Math.random() * 3, 1).fill({ color: 0xfff0c0 });
      s.position.set(Math.random() * this.W, this.top + Math.random() * this.H * 0.55);
      s.alpha = 0;
      this.bg.addChild(s);
      gsap.to(s, { alpha: 0.4 + Math.random() * 0.6, duration: 1 + Math.random() * 2, yoyo: true, repeat: -1, delay: Math.random() * 3, ease: 'sine.inOut' });
      gsap.to(s, { rotation: Math.PI, duration: 6 + Math.random() * 6, repeat: -1, ease: 'none' });
    }
  }

  /** Top bar: settings gear on the left (Help, Install, APK join it in drawBarIcons), the COIN counter (opens the Store) on the right. */
  private topBar(): void {
    const bar = deco(new Graphics());
    const x0 = -this.ext - 2;
    const w = this.W + this.ext * 2 + 4;
    const h = this.top + BAR;
    bar.rect(x0, 0, w, h).fill({ fill: vGrad([[0, '#1d140f'], [1, '#0d0907']]), alpha: 0.94 });
    bar.rect(x0, h, w, 10).fill({ fill: vGrad([[0, '#000000aa'], [1, '#00000000']]) });
    const line = centreLine('menu_line', w, 18, 0.2);
    if (!line) {
      bar.rect(x0, h - 3, w, 3).fill(C.goldDark);
      bar.rect(x0, h - 3, w, 1).fill(C.gold);
    }
    this.content.addChild(bar);
    // Khen's painted gold flourish line (tools/art/import_menu_frame.py) along the bar's foot
    if (line) {
      line.position.set(this.W / 2, h - 8);
      this.content.addChild(deco(line));
    }
    const cy = this.top + BAR / 2 - 1;
    const gear = roundButton('hud_gear', 40, this.nav.settings);
    gear.label = 'settings';
    gear.position.set(30, cy);
    gear.hitArea = { contains: (x: number, y: number) => x * x + y * y <= 23 * 23 };
    this.content.addChild(gear);
    const coin = coinPill(meta().coin, this.nav.store);
    coin.position.set(this.W - 12, cy);
    this.content.addChild(coin);
    this.coinLeft = coin.x - coin.width;
    this.content.addChild(this.level);
  }

  /**
   * Left: the House Cup, Draft. Right: the Portal (the Hollow Door) with its HP,
   * Duel. Draft, Duel and the Portal only show once won open (Khen 2026-12-26);
   * Duel takes the top spot until the Portal is there.
   */
  private sideButtons(): void {
    const y0 = this.top + BAR + 20 + SIDE_R;
    const y1 = y0 + SIDE_R * 2 + 30;
    const left = 20 + SIDE_R;
    const right = this.W - 20 - SIDE_R;
    const put = (b: Container, label: string, x: number, y: number): void => {
      b.label = label;
      b.position.set(x, y);
      this.content.addChild(b);
      gsap.from(b, { alpha: 0, x: x === left ? '-=20' : '+=20', duration: 0.4, delay: y === y0 ? 0.3 : 0.38 });
    };
    put(sideButton(deco(artOr('side_cup', has('side_cup') ? SIDE_R * 2.1 : SIDE_R * 1.45, () => trophy(SIDE_R * 1.25))), '', this.nav.houseCup, !has('side_cup')), 'houseCup', left, y0);
    // Draft (the daily challenge) under the Cup: Khen's calendar, the streak on a flame, "Draft" under it like Duel
    if (modeOpen('draft')) {
      const face = dailyIcon(SIDE_R, wonOn(dailyState(), dayKey()), liveStreak(dailyState(), dayKey()));
      put(sideButton(deco(face), 'Draft', () => void this.openDaily(), !has('side_daily')), 'daily', left, y1);
    }
    const door = modeOpen('door');
    if (door) put(portalButton(SIDE_R * 2 - 2, () => openPortal(this)), 'portal', right, y0);
    // Duel under the Hollow Door: today's master's crest on two crossed wands
    if (this.nav.rival && modeOpen('duel')) {
      put(sideButton(deco(rivalIcon(SIDE_R, dayHouse(rivalDay()), liveStreak(duelDays(), rivalDay()))), 'Duel', this.nav.rival), 'rival', right, door ? y1 : y0);
    }
  }

  /** Middle of the top bar, or of the room left between the buttons (`left`: where they end) and the COIN counter. */
  private placeLevel(left: number): void {
    const half = this.level.width / 2 + 6;
    const lo = left + half;
    const hi = this.coinLeft - half;
    this.level.position.set(lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, this.W / 2)), this.top + BAR / 2 - 1);
  }

  /** Top bar row beside the gear: (?) How to play, the leaderboard (Android app), then Install and APK on the web. */
  private drawBarIcons(): void {
    for (const ch of this.barIcons.removeChildren()) ch.destroy({ children: true });
    const cy = this.top + BAR / 2 - 1;
    let x = 30 + BAR_STEP;
    const q = deco(artOr('side_help', has('side_help') ? BAR_R * 2.1 : BAR_R * 1.45, () => {
      const t = headText('?', BAR_R * 1.35);
      t.y = 1;
      const c = new Container();
      c.addChild(t);
      return c;
    }));
    const help = barButton(q, this.nav.help, !has('side_help'));
    help.label = 'help';
    help.position.set(x, cy);
    this.barIcons.addChild(help);
    if (this.nav.leaderboard) {
      x += BAR_STEP;
      const ranks = barButton(deco(hudIcon('side_leaderboard', BAR_R * 2.1)), this.nav.leaderboard, false);
      ranks.label = 'leaderboard';
      ranks.position.set(x, cy);
      this.barIcons.addChild(ranks);
    }
    this.placeLevel(x + BAR_R);
    if (isInstalled() || isNativeApp()) return;
    x += BAR_STEP;
    const install = barButton(deco(artOr('side_install', has('side_install') ? BAR_R * 2.1 : BAR_R * 1.45, () => installIcon(BAR_R))), () => void this.install(), !has('side_install'));
    install.label = 'install';
    install.position.set(x, cy);
    x += BAR_STEP;
    const apk = barButton(deco(artOr('side_apk', has('side_apk') ? BAR_R * 2.1 : BAR_R * 1.45, () => phoneIcon(BAR_R))), () => void this.apk(), !has('side_apk'));
    apk.label = 'apk';
    apk.position.set(x, cy);
    if (isIOS()) {
      apk.alpha = 0.4;
      apk.eventMode = 'none';
    }
    this.barIcons.addChild(install, apk);
    this.placeLevel(x + BAR_R);
  }

  /** The held title (milestone reward) above Play: tap to read it or pick another. */
  private drawTitleRow(): void {
    for (const ch of this.titleRow.removeChildren()) ch.destroy({ children: true });
    if (!this.titled) return;
    const pill = titlePill(heldTitle(), 260, () => openTitlePicker(this, () => this.drawTitleRow()));
    pill.position.set(this.W / 2, this.buttonsTop + 24);
    this.titleRow.addChild(pill);
  }

  /** Big Play (or Continue) in the middle; New run to its right when a run is saved, Corrupted to its left once open. */
  private playRow(): void {
    this.content.addChild(this.titleRow);
    this.drawTitleRow();
    const y = this.playY;
    const side = PLAY_W / 2 + 6 + SIDE_W / 2;
    const startOver = (go: () => void) => async (): Promise<void> => {
      const ok = await this.modal('Start over?', 'Your current run will be lost.', [{ label: 'Start a new run', tone: 'red' }, { label: 'Keep my run' }]);
      if (ok === 0) go();
    };
    const play = new Btn(this.hasSave ? 'Continue' : 'Play', PLAY_W, PLAY_H, this.hasSave ? this.onContinue : this.onNew, 'gold');
    play.label = 'play';
    play.position.set(this.W / 2, y);
    const halo = deco(new Graphics());
    // a slight glow hugging the button's pill shape, a few units out (Khen: small offset, not a big halo)
    for (let i = 1; i <= 3; i++) {
      const o = i * 2;
      halo.roundRect(-PLAY_W / 2 + 2 - o, -PLAY_H / 2 + 6 - o, PLAY_W - 4 + o * 2, PLAY_H - 12 + o * 2, (PLAY_H - 12) / 2 + o).stroke({ width: 2.5, color: 0xffc050, alpha: 0.5 - i * 0.13 });
    }
    halo.position.set(this.W / 2, y);
    this.content.addChild(halo, play);
    gsap.to(halo, { alpha: 0.55, duration: 1.6, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    gsap.from(play, { alpha: 0, y: '+=20', duration: 0.45, delay: 0.35 });
    if (this.hasSave) {
      const n = sideTab('New', SIDE_W, 54, startOver(this.onNew));
      n.label = 'newRun';
      n.position.set(this.W / 2 + side, y);
      this.content.addChild(n);
      gsap.from(n, { alpha: 0, x: '+=20', duration: 0.4, delay: 0.45 });
    }
    if (this.corrupted) this.corruptedButton(this.W / 2 - side, y, 54, () => void this.pickCorrupted());
  }

  /**
   * Corrupted: once a Corrupted run has been won, pick its level first
   * (Corrupted, Corrupted II x1.2, Corrupted III x1.5; Khen 2026-12-17).
   * A saved run asks to start over after the pick.
   */
  private async pickCorrupted(): Promise<void> {
    let level = 1;
    if (meta().portal.corruptedWins > 0) {
      const levels = Array.from({ length: CORRUPTED_LEVELS }, (_, i) => i + 1);
      const pick = await this.modal(
        'Corrupted level',
        '',
        [...levels.map((l) => ({ label: corruptedName(l), tone: LEVEL_TONE[l - 1] ?? 'red' })), { label: 'Cancel' }],
        levels.length,
      );
      if (pick < 0 || pick >= levels.length) return;
      level = levels[pick];
    }
    if (this.hasSave) {
      const ok = await this.modal('Start over?', 'Your current run will be lost.', [{ label: 'Start a new run', tone: 'red' }, { label: 'Keep my run' }]);
      if (ok !== 0) return;
    }
    this.nav.corrupted(level);
  }

  /**
   * Daily Challenge panel (Khen 2026-12-18: no long text): the streak, this
   * month's calendar (a gold dot for each daily win) and Start, or Continue
   * when today's daily is the saved run. Locked once today's is won.
   */
  private async openDaily(): Promise<void> {
    const today = dayKey();
    const st = dailyState();
    const won = wonOn(st, today);
    const saved = this.nav.savedDaily === today;
    // the Draft tune while its panel is open (back to the menu tune if not started)
    playMusic(DRAFT_TRACK);
    const back = (): void => playMusic('menu');
    const pick = await this.dailyPanel(liveStreak(st, today), monthGrid(st, today), won ? [{ label: 'Won today', tone: 'dark' }] : [{ label: saved ? 'Continue' : 'Start', tone: 'gold' }, { label: 'Close', tone: 'dark' }]);
    if (won || pick !== 0) return back();
    if (saved) return this.onContinue();
    if (this.hasSave) {
      const daily = !!this.nav.savedDaily;
      const ok = await this.modal('Start over?', daily ? 'Your draft run will be lost.' : 'Your current run will be lost.', [{ label: 'Start the draft', tone: 'red' }, { label: 'Keep my run' }]);
      if (ok !== 0) return back();
    }
    this.nav.daily();
  }

  /** The Daily panel itself; resolves with the button tapped (back = the last one). */
  private dailyPanel(streak: number, month: Month, buttons: { label: string; tone: Tone }[]): Promise<number> {
    return new Promise((resolve) => {
      const layer = new Container();
      layer.label = 'dailyPanel';
      layer.eventMode = 'static';
      const dim = new Graphics().rect(-this.ext - 2, 0, this.W + this.ext * 2 + 4, this.H + this.foot).fill({ color: 0x000000, alpha: 0.7 });
      dim.eventMode = 'static';
      layer.addChild(dim);
      const pw = this.W - 40;
      const cal = streakCalendar(pw, streak, month);
      const calTop = 58;
      const ph = calTop + cal.h + 22 + buttons.length * 62;
      const box = new Container();
      box.position.set(20, (this.H - ph) / 2);
      box.addChild(panel(pw, ph, 12, 0.97));
      const t = headText('Draft', 32);
      t.position.set(pw / 2, 36);
      cal.view.y = calTop;
      box.addChild(t, cal.view);
      const pick = (i: number): void => {
        layer.eventMode = 'none';
        gsap.to(layer, { alpha: 0, duration: 0.15, onComplete: () => layer.destroy({ children: true }) });
        resolve(i);
      };
      onBack(layer, () => pick(buttons.length - 1));
      const by = calTop + cal.h + 22 + 25;
      buttons.forEach((b, i) => {
        const btn = new Btn(b.label, pw - 60, 50, () => pick(i), b.tone);
        btn.label = `dailyBtn${i}`;
        btn.position.set(pw / 2, by + i * 62);
        box.addChild(btn);
      });
      layer.addChild(box);
      this.overlay.addChild(layer);
      gsap.from(layer, { alpha: 0, duration: 0.18 });
      gsap.from(box.scale, { x: 0.9, y: 0.9, duration: 0.25, ease: 'back.out(2)' });
    });
  }

  /** Corrupted (left of Play): a dark, dream-purple button that pulses. */
  private corruptedButton(x: number, y: number, h: number, onTap: () => void): void {
    const b = sideTab('Corrupted', SIDE_W, h, onTap, 0x2a1840, 0xb48cff);
    b.label = 'corrupted';
    b.position.set(x, y);
    const glow = deco(new Graphics());
    const hw = SIDE_W / 2;
    for (let i = 0; i < 8; i++) glow.roundRect(-hw - i * 2, -h / 2 - i * 2, SIDE_W + i * 4, h + i * 4, 14 + i * 2).fill({ color: 0xa070ff, alpha: 0.05 });
    glow.position.set(x, y);
    this.content.addChild(glow, b);
    gsap.to(glow, { alpha: 0.3, duration: 1.4, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    gsap.from(b, { alpha: 0, x: '-=20', duration: 0.4, delay: 0.45 });
  }

  /** Bottom nav (shared with the Store, Library and Bestiary pages); Home is lit here. */
  private drawNav(active: NavKey = 'home'): void {
    for (const ch of this.navRow.removeChildren()) ch.destroy({ children: true });
    const bar = navBar(this.W, this.ext, this.foot, active, {
      store: this.nav.store,
      library: this.nav.library,
      home: () => this.closeHistory?.(),
      bestiary: this.nav.bestiary,
      history: () => this.openHistory(),
    });
    bar.y = this.navTop;
    this.navRow.addChild(bar);
  }

  /** Closes the History page when it is open. */
  private closeHistory: (() => void) | null = null;

  /** History over this screen, under the nav bar (lifted above it, History lit). Milestone tiers to claim open that tab. */
  openHistory(): void {
    if (this.closeHistory) return;
    this.closeHistory = openRunHistory(this, () => {
      this.closeHistory = null;
      this.content.addChild(this.navRow);
      this.drawNav('home');
    }, unclaimed() ? 2 : 0, this.navTop);
    this.overlay.addChild(this.navRow);
    this.drawNav('history');
  }

  private async install(): Promise<void> {
    if (canPromptInstall()) {
      const ok = await promptInstall();
      if (ok) this.toast('Installed!');
      return;
    }
    if (isIOS()) {
      await this.modal(
        'Add to Home Screen',
        'In Safari, tap the Share button (the square with an arrow), then "Add to Home Screen". Peak Magic then opens full screen like an app.',
        [{ label: 'Got it', tone: 'green' }],
      );
      return;
    }
    await this.modal(
      'Install Peak Magic',
      isAndroid()
        ? 'Open the browser menu (⋮ at the top right) and tap "Install app" or "Add to Home screen". In Chrome this button does it in one tap once the game has loaded fully.'
        : 'Open this page on your phone in Chrome (Android) or Safari (iPhone), then use this button again. On a computer, use the install icon in the address bar.',
      [{ label: 'Got it', tone: 'green' }],
    );
  }

  private async apk(): Promise<void> {
    const go = await this.modal(
      'Android test build',
      'This downloads peak-magic.apk. Open it from your downloads and allow "install unknown apps" for your browser when Android asks. It is a test build, not the Play Store version.',
      [{ label: 'Download', tone: 'green' }, { label: 'Cancel' }],
    );
    if (go === 0) window.location.href = APK_URL;
  }
}

/** A round framed button (btn_round) with an icon in it and an optional one-word label under it. */
function sideButton(icon: Container, label: string, onTap: () => void, ring = true): Container {
  const c = new Container();
  if (ring) {
    const r = deco(new Sprite(T('btn_round')));
    r.anchor.set(0.5);
    r.width = r.height = SIDE_R * 2;
    c.addChild(r);
  }
  c.addChild(icon);
  if (label) {
    const t = deco(bodyText(label.toUpperCase(), 12, C.goldLight, { fontWeight: '700', letterSpacing: 1, stroke: { color: 0x0a0604, width: 3 } }));
    t.anchor.set(0.5, 0);
    t.y = SIDE_R + 3;
    c.addChild(t);
  }
  c.eventMode = 'static';
  c.cursor = 'pointer';
  c.hitArea = { contains: (x: number, y: number) => Math.abs(x) <= SIDE_R + 8 && y >= -SIDE_R - 8 && y <= SIDE_R + 20 };
  c.on('pointerdown', () => gsap.to(c.scale, { x: 0.92, y: 0.92, duration: 0.08 }));
  c.on('pointerup', () => gsap.to(c.scale, { x: 1, y: 1, duration: 0.2, ease: 'back.out(3)' }));
  c.on('pointerupoutside', () => gsap.to(c.scale, { x: 1, y: 1, duration: 0.2 }));
  c.on('pointertap', (e) => {
    e.stopPropagation();
    sfx('tap');
    onTap();
  });
  return c;
}

/**
 * Player level for the top bar, centred on (0, 0): a small thin "Lv." over a
 * thick gold number, together exactly as tall as the round buttons beside it.
 */
function levelMark(level: number): Container {
  const c = new Container();
  const lv = bodyText('Lv.', 17, 0xffe066, { fontWeight: '300' });
  const n = headText(String(level), 31, { letterSpacing: 0 });
  lv.anchor.set(0.5);
  n.anchor.set(0.5);
  lv.y = LV_Y;
  n.y = LV_NUM_Y;
  c.addChild(lv, n);
  return c;
}

/** Duel button face: two crossed wands behind today's master's crest. */
function rivalIcon(r: number, house: string, streak = 0): Container {
  const c = new Container();
  const g = new Graphics();
  for (const a of [-0.7, 0.7]) {
    const dx = Math.sin(a) * r * 0.78;
    const dy = Math.cos(a) * r * 0.78;
    g.moveTo(-dx, dy).lineTo(dx, -dy).stroke({ width: 5, color: 0x3a2410, cap: 'round' });
    g.moveTo(-dx, dy).lineTo(dx, -dy).stroke({ width: 3, color: 0xc8955a, cap: 'round' });
    g.circle(dx, -dy, 3).fill(0xfff0c0);
  }
  c.addChild(g, crest(house, r * 0.82));
  // the Duel win-day streak on the Burn flame, placed like the Draft button's
  if (streak > 0) {
    const f = streakFlame(streak);
    f.scale.set(1.25);
    f.position.set(r * 0.78, -r * 0.62);
    c.addChild(f);
  }
  return c;
}

/** Drawn calendar page with today's date (used until the painted icon is in). */
function drawnCalendar(r: number): Container {
  const c = new Container();
  const w = r * 1.1;
  const h = r * 1.05;
  const g = new Graphics();
  g.roundRect(-w / 2, -h / 2 + 2, w, h, 5).fill(0xf4ead2).stroke({ width: 2, color: 0x2a1a0e });
  g.roundRect(-w / 2, -h / 2 + 2, w, h * 0.3, 5).fill(0xb83a2a).stroke({ width: 2, color: 0x2a1a0e });
  g.rect(-w * 0.28, -h / 2 - 2, 3, 7).fill(0x2a1a0e).rect(w * 0.28 - 3, -h / 2 - 2, 3, 7).fill(0x2a1a0e);
  c.addChild(g);
  const n = headText(String(new Date().getDate()), r * 0.6, { fill: 0x2a1a0e, stroke: { color: 0xf4ead2, width: 0 } });
  n.y = h * 0.22 + 2;
  c.addChild(n);
  return c;
}

/** Daily button icon: a calendar page with today's date; a tick once won, a flame with the streak. */
function dailyIcon(r: number, won: boolean, streak: number): Container {
  const c = new Container();
  // Khen's painted calendar (tools/art/import_daily_icon.py); the drawn page stays as the fallback
  if (has('side_daily')) c.addChild(hudIcon('side_daily', r * 2.1));
  else c.addChild(drawnCalendar(r));
  if (won) {
    const tick = new Graphics().circle(r * 0.68, r * 0.62, r * 0.27).fill(0x3a8a3a).stroke({ width: 2, color: 0xffe08a });
    tick.moveTo(r * 0.56, r * 0.62).lineTo(r * 0.66, r * 0.73).lineTo(r * 0.82, r * 0.52).stroke({ width: 2.4, color: 0xffffff });
    c.addChild(tick);
  }
  if (streak > 0) {
    // the streak sits on the game's own Burn flame (Khen 2026-12-18)
    const f = streakFlame(streak);
    f.scale.set(1.25);
    f.position.set(-r * 0.78, -r * 0.62);
    c.addChild(f);
  }
  return c;
}

/** A flat tab beside Play (New, Corrupted): dark plate, coloured rim, one word. */
function sideTab(label: string, w: number, h: number, onTap: () => void, fill = 0x1e150f, rim: number = C.gold): Container {
  const c = new Container();
  const g = deco(new Graphics());
  g.roundRect(-w / 2, -h / 2, w, h, 12).fill({ color: fill, alpha: 0.95 }).stroke({ width: 2.5, color: rim });
  g.roundRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8, 9).stroke({ width: 1, color: rim, alpha: 0.35 });
  const t = deco(headText(label, 21, rim === C.gold ? {} : { fill: 0xe2d0ff }));
  t.y = 1;
  if (t.width > w - 12) t.scale.set((w - 12) / t.width);
  c.addChild(g, t);
  c.eventMode = 'static';
  c.cursor = 'pointer';
  c.hitArea = { contains: (x: number, y: number) => Math.abs(x) <= w / 2 + 4 && Math.abs(y) <= h / 2 + 6 };
  c.on('pointerdown', () => gsap.to(c.scale, { x: 0.94, y: 0.94, duration: 0.08 }));
  c.on('pointerup', () => gsap.to(c.scale, { x: 1, y: 1, duration: 0.2, ease: 'back.out(3)' }));
  c.on('pointerupoutside', () => gsap.to(c.scale, { x: 1, y: 1, duration: 0.2 }));
  c.on('pointertap', (e) => {
    e.stopPropagation();
    sfx('tap');
    onTap();
  });
  return c;
}

/** A small round framed icon button for the top bar row (no label). */
function barButton(icon: Container, onTap: () => void, ring = true): Container {
  const c = new Container();
  if (ring) {
    const r = deco(new Sprite(T('btn_round')));
    r.anchor.set(0.5);
    r.width = r.height = BAR_R * 2;
    c.addChild(r);
  }
  c.addChild(icon);
  c.eventMode = 'static';
  c.cursor = 'pointer';
  c.hitArea = { contains: (x: number, y: number) => x * x + y * y <= (BAR_R + 4) * (BAR_R + 4) };
  c.on('pointerdown', () => gsap.to(c.scale, { x: 0.9, y: 0.9, duration: 0.08 }));
  c.on('pointerup', () => gsap.to(c.scale, { x: 1, y: 1, duration: 0.2, ease: 'back.out(3)' }));
  c.on('pointerupoutside', () => gsap.to(c.scale, { x: 1, y: 1, duration: 0.2 }));
  c.on('pointertap', (e) => {
    e.stopPropagation();
    sfx('tap');
    onTap();
  });
  return c;
}

/** COIN counter in the top bar (right-aligned at x = 0): coin, amount and a green "+" that opens the Store. */
function coinPill(amount: number, onTap: () => void): Container {
  const c = new Container();
  const num = deco(numText(amount.toLocaleString('en-US'), 22, C.goldLight));
  num.anchor.set(1, 0.5);
  const w = Math.max(118, num.width + 82);
  const h = 36;
  const g = deco(new Graphics());
  g.roundRect(-w, -h / 2, w, h, h / 2).fill({ color: 0x050302, alpha: 0.75 }).stroke({ width: 1.5, color: 0x6a4a28 });
  c.addChild(g);
  const coin = deco(new Sprite(T('hud_coin')));
  coin.anchor.set(0.5);
  coin.width = coin.height = 38;
  coin.position.set(-w + 14, 0);
  num.position.set(-34, 1);
  const plus = deco(new Graphics());
  plus.circle(-16, 0, 12).fill(0x3f9a38).stroke({ width: 2, color: 0x0a1a08 });
  plus.rect(-22, -2, 12, 4).fill(0xffffff).rect(-18, -6, 4, 12).fill(0xffffff);
  c.addChild(coin, num, plus);
  c.label = 'coin';
  c.eventMode = 'static';
  c.cursor = 'pointer';
  c.hitArea = { contains: (x: number, y: number) => x >= -w - 10 && x <= 6 && Math.abs(y) <= h / 2 + 8 };
  c.on('pointertap', (e) => {
    e.stopPropagation();
    sfx('tap');
    onTap();
  });
  return c;
}

const ICON_LINE = { width: 3.5, color: C.goldLight, cap: 'round', join: 'round' } as const;
const ICON_EDGE = { width: 7, color: 0x120a07, cap: 'round', join: 'round' } as const;

/** Drawn placeholder: arrow down into a tray (Install). */
function installIcon(r: number): Container {
  const g = new Graphics();
  const k = r / 27;
  for (const st of [ICON_EDGE, ICON_LINE]) {
    g.moveTo(0, -12 * k).lineTo(0, 5 * k).moveTo(-7 * k, -2 * k).lineTo(0, 5 * k).lineTo(7 * k, -2 * k).stroke(st);
    g.moveTo(-12 * k, 4 * k).lineTo(-12 * k, 11 * k).lineTo(12 * k, 11 * k).lineTo(12 * k, 4 * k).stroke(st);
  }
  return deco(g);
}

/** Drawn placeholder: a phone with an arrow down (Android APK). */
function phoneIcon(r: number): Container {
  const g = new Graphics();
  const k = r / 27;
  g.roundRect(-9 * k, -14 * k, 18 * k, 28 * k, 4 * k).stroke(ICON_EDGE).roundRect(-9 * k, -14 * k, 18 * k, 28 * k, 4 * k).stroke(ICON_LINE);
  for (const st of [ICON_EDGE, ICON_LINE]) g.moveTo(0, -7 * k).lineTo(0, 5 * k).moveTo(-4 * k, 1 * k).lineTo(0, 5 * k).lineTo(4 * k, 1 * k).stroke({ ...st, width: st.width - 1 });
  return deco(g);
}

