// Title screen: a mobile-game lobby layout (top bar, side buttons, big Play, bottom nav).

import { Container, Graphics, Sprite } from 'pixi.js';
import gsap from 'gsap';
import { APK_URL, canPromptInstall, isAndroid, isIOS, isInstalled, isNativeApp, onInstallChange, promptInstall } from '../../pwa';
import { C, bodyText, headText, numText } from '../theme';
import { Btn, Ctx, RunScreen, SCREEN_BG, bgTexture, vGrad } from './kit';
import { meta, topFamiliars } from '../../game/meta';
import { FAMILIAR_BY_ID } from '../../game/data';
import { familiarFigure } from '../familiarArt';
import { heldTitle, unclaimed, unlockedTitles } from '../../game/milestones';
import { openRunHistory } from './RunHistory';
import { trophy } from './HouseCup';
import { openTitlePicker, titlePill } from './TitlePick';
import { roundButton } from '../hud';
import { T, has } from '../assets';
import { sfx } from '../../audio/audio';
import { corruptedOpen } from '../../game/portal';
import { openPortal, portalButton } from './Portal';

/** The title's ways into the Store, Library and Bestiary pages. */
export interface TitleNav {
  store: () => void;
  library: () => void;
  bestiary: () => void;
  houseCup: () => void;
  settings: () => void;
  /** The (?) How to play page. */
  help: () => void;
  /** Start a Corrupted run (shown once the Hollow Door is broken and every Achievements cell is cleared). */
  corrupted: () => void;
}

declare const __BUILD__: string;

/** Top bar (gear, COIN) and bottom nav heights. */
const BAR = 52;
const NAV = 78;
/** Big Play / Continue button and the side tabs beside it. */
const PLAY_W = 190;
const PLAY_H = 70;
const SIDE_W = 80;
/** Round side buttons (left and right columns) and the room one takes with its label. */
const SIDE_R = 27;
/** Round icon buttons in the top bar row beside the gear: radius and spacing. */
const BAR_R = 19;
const BAR_STEP = 46;
/** Room the held-title row takes above Play. */
const TITLE_ROW = 62;
/** Room the most-picked familiars take under the logo; size of the top one and of #2 / #3. */
const FAM_ROW = 108;
const FAM_TOP = 90;
const FAM_SIDE = 62;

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
  /** The 3 most picked familiars (picked at least once), most first. */
  private topFams = topFamiliars(3).filter((id) => FAMILIAR_BY_ID[id]);
  private onContinue: () => void;
  private onNew: () => void;
  private nav: TitleNav;
  /** Corrupted mode is open: its button sits left of Play. */
  private corrupted = corruptedOpen();

  constructor(ctx: Ctx, hasSave: boolean, onContinue: () => void, onNew: () => void, nav: TitleNav) {
    super(ctx);
    this.nav = nav;
    this.hasSave = hasSave;
    this.onContinue = onContinue;
    this.onNew = onNew;
    this.paintBg(bgTexture(SCREEN_BG.title), 0.25, 'top');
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
    for (let i = 0; i < 30; i++) glow.circle(0, 0, 30 + i * 6).fill({ color: 0xffc860, alpha: 0.018 });
    glow.position.set(0, 20);
    box.addChild(glow);
    gsap.to(glow.scale, { x: 1.12, y: 1.12, duration: 2.4, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    const peak = headText('Peak', 110);
    peak.position.set(0, -18);
    const magic = headText('Magic', 110);
    magic.position.set(0, 70);
    box.addChild(peak, magic);
    const tag = bodyText('A WIZARD-SCHOOL ROGUELIKE', 17, C.goldLight, { letterSpacing: 3, fontWeight: '600' });
    tag.anchor.set(0.5);
    tag.position.set(0, 134);
    box.addChild(tag);
    this.content.addChild(box);
    gsap.from([peak, magic], { alpha: 0, y: '-=30', duration: 0.7, stagger: 0.12, ease: 'power3.out' });
    gsap.from(tag, { alpha: 0, duration: 0.6, delay: 0.5 });
    if (fams) {
      // on short screens the row shrinks to fit under the tagline
      const under = cy + 146 * k + 8;
      const f = Math.min(1.4, Math.max(0.5, (feet - under) / (FAM_TOP + 10)));
      this.familiarRow(feet, f);
    }
  }

  /**
   * The most picked familiars, between the tagline and the held title /
   * Play: #1 in the middle and bigger, #2 and #3 either side, smaller and
   * see-through. `feet` is their ground line, `scale` shrinks the row on short screens.
   */
  private familiarRow(feet: number, scale = 1): void {
    const row = deco(new Container());
    row.position.set(this.W / 2, feet);
    row.scale.set(scale);
    // #2 left, #3 right, drawn first so #1 sits in front
    const spots: [number, number, number, number][] = [
      [1, -FAM_TOP * 0.5 - FAM_SIDE * 0.62, FAM_SIDE, 0.6],
      [2, FAM_TOP * 0.5 + FAM_SIDE * 0.62, FAM_SIDE, 0.6],
      [0, 0, FAM_TOP, 1],
    ];
    for (const [rank, x, size, alpha] of spots) {
      const id = this.topFams[rank];
      if (!id) continue;
      const shadow = new Graphics().ellipse(0, -2, size * 0.34, size * 0.07).fill({ color: 0x000000, alpha: 0.4 * alpha });
      shadow.x = x;
      const fig = familiarFigure(id, size, true);
      fig.position.set(x, 0);
      fig.alpha = alpha;
      row.addChild(shadow, fig);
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
    bar.rect(x0, h - 3, w, 3).fill(C.goldDark);
    bar.rect(x0, h - 3, w, 1).fill(C.gold);
    bar.rect(x0, h, w, 10).fill({ fill: vGrad([[0, '#000000aa'], [1, '#00000000']]) });
    this.content.addChild(bar);
    const cy = this.top + BAR / 2 - 1;
    const gear = roundButton('hud_gear', 40, this.nav.settings);
    gear.label = 'settings';
    gear.position.set(30, cy);
    gear.hitArea = { contains: (x: number, y: number) => x * x + y * y <= 23 * 23 };
    this.content.addChild(gear);
    const coin = coinPill(meta().coin, this.nav.store);
    coin.position.set(this.W - 12, cy);
    this.content.addChild(coin);
  }

  /** Left: the House Cup. Right: the Portal (the Hollow Door) with its HP. */
  private sideButtons(): void {
    const y0 = this.top + BAR + 20 + SIDE_R;
    const cup = sideButton(deco(artOr('side_cup', has('side_cup') ? SIDE_R * 2.1 : SIDE_R * 1.45, () => trophy(SIDE_R * 1.25))), 'Cup', this.nav.houseCup, !has('side_cup'));
    cup.label = 'houseCup';
    cup.position.set(20 + SIDE_R, y0);
    const portal = portalButton(SIDE_R * 2 - 2, () => openPortal(this));
    portal.position.set(this.W - 20 - SIDE_R, y0);
    this.content.addChild(cup, portal);
    gsap.from(cup, { alpha: 0, x: '-=20', duration: 0.4, delay: 0.3 });
    gsap.from(portal, { alpha: 0, x: '+=20', duration: 0.4, delay: 0.3 });
  }

  /** Top bar row beside the gear: (?) How to play, then Install and APK on the web. */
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
    for (let i = 0; i < 8; i++) halo.roundRect(-PLAY_W / 2 - 2 - i * 2.5, -PLAY_H / 2 - 2 - i * 2.5, PLAY_W + 4 + i * 5, PLAY_H + 4 + i * 5, 16 + i * 2).fill({ color: 0xffb040, alpha: 0.045 });
    halo.position.set(this.W / 2, y);
    this.content.addChild(halo, play);
    gsap.to(halo, { alpha: 0.35, duration: 1.6, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    gsap.from(play, { alpha: 0, y: '+=20', duration: 0.45, delay: 0.35 });
    if (this.hasSave) {
      const n = sideTab('New', SIDE_W, 54, startOver(this.onNew));
      n.label = 'newRun';
      n.position.set(this.W / 2 + side, y);
      this.content.addChild(n);
      gsap.from(n, { alpha: 0, x: '+=20', duration: 0.4, delay: 0.45 });
    }
    if (this.corrupted) this.corruptedButton(this.W / 2 - side, y, 54, this.hasSave ? startOver(this.nav.corrupted) : this.nav.corrupted);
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

  /** Bottom nav: Store, Library, Home (this screen), Bestiary, History. */
  private drawNav(): void {
    for (const ch of this.navRow.removeChildren()) ch.destroy({ children: true });
    const top = this.navTop;
    const x0 = -this.ext - 2;
    const w = this.W + this.ext * 2 + 4;
    const bg = deco(new Graphics());
    bg.rect(x0, top, w, this.H - top + 4).fill({ fill: vGrad([[0, '#20160f'], [1, '#0a0705']]) });
    bg.rect(x0, top, w, 3).fill(C.goldDark);
    bg.rect(x0, top, w, 1).fill(C.gold);
    bg.rect(x0, top - 10, w, 10).fill({ fill: vGrad([[0, '#00000000'], [1, '#00000099']]) });
    this.navRow.addChild(bg);
    // milestone tiers waiting to be claimed show as a red count badge on History and open that tab
    const claim = unclaimed();
    const tabs: { label: string; icon: Container; onTap?: () => void; badge?: number }[] = [
      { label: 'Store', icon: artOr('nav_store', 46, () => hudIcon('hud_coin', 34)), onTap: this.nav.store },
      { label: 'Library', icon: artOr('nav_library', 46, () => hudIcon('hud_book', 36)), onTap: this.nav.library },
      { label: 'Home', icon: artOr('nav_home', 48, () => homeIcon(30)) },
      { label: 'Bestiary', icon: artOr('nav_bestiary', 46, () => clawIcon(30)), onTap: this.nav.bestiary },
      { label: 'History', icon: artOr('nav_history', 46, () => hudIcon('hud_map', 34)), onTap: () => openRunHistory(this, () => this.drawNav(), claim ? 2 : 0), badge: claim },
    ];
    const tw = this.W / tabs.length;
    tabs.forEach((t, i) => {
      const tab = navTab(t.label, t.icon, tw - 6, NAV - 10, !t.onTap, t.onTap);
      tab.label = t.label.toLowerCase();
      tab.position.set(tw * (i + 0.5), top + NAV / 2 + 1);
      this.navRow.addChild(tab);
      if (t.badge) {
        const dot = countBadge(t.badge);
        dot.position.set(tw * (i + 0.5) + 20, top + 14);
        this.navRow.addChild(dot);
        gsap.to(dot.scale, { x: 1.15, y: 1.15, duration: 0.6, yoyo: true, repeat: -1, ease: 'sine.inOut' });
      }
    });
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

/** A round framed button (btn_round) with an icon in it and a one-word label under it. */
function sideButton(icon: Container, label: string, onTap: () => void, ring = true): Container {
  const c = new Container();
  if (ring) {
    const r = deco(new Sprite(T('btn_round')));
    r.anchor.set(0.5);
    r.width = r.height = SIDE_R * 2;
    c.addChild(r);
  }
  c.addChild(icon);
  const t = deco(bodyText(label.toUpperCase(), 12, C.goldLight, { fontWeight: '700', letterSpacing: 1, stroke: { color: 0x0a0604, width: 3 } }));
  t.anchor.set(0.5, 0);
  t.y = SIDE_R + 3;
  c.addChild(t);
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

/** One tab of the bottom nav: icon over a one-word label; the current screen's tab sits raised and lit. */
function navTab(label: string, icon: Container, w: number, h: number, active: boolean, onTap?: () => void): Container {
  const c = new Container();
  const slot = deco(new Graphics());
  if (active) {
    slot.roundRect(-w / 2, -h / 2 - 6, w, h + 6, 12).fill({ fill: vGrad([[0, '#6a4a24'], [1, '#2a1a0c']]) }).stroke({ width: 2, color: C.gold });
  } else {
    slot.roundRect(-w / 2, -h / 2, w, h, 10).fill({ fill: vGrad([[0, '#2e2118'], [1, '#160f0b']]) }).stroke({ width: 1.5, color: 0x5a3e22 });
  }
  c.addChild(slot);
  icon.y = active ? -14 : -9;
  c.addChild(deco(icon));
  const t = deco(headText(label, 15, active ? {} : { fill: 0xd8c49a }));
  t.y = h / 2 - 13;
  if (t.width > w - 6) t.scale.set((w - 6) / t.width);
  c.addChild(t);
  c.eventMode = 'static';
  c.hitArea = { contains: (x: number, y: number) => Math.abs(x) <= w / 2 + 3 && Math.abs(y) <= h / 2 + 6 };
  if (!onTap) return c;
  c.cursor = 'pointer';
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

/** The painted icon `name` (src/art/ui/<name>.webp, see design/title-menu-art-prompts.md) once it exists, else the drawn placeholder. */
function artOr(name: string, size: number, placeholder: () => Container): Container {
  return has(name) ? hudIcon(name, size) : placeholder();
}

/** A painted HUD icon (src/art/ui/hud_*) at the given size. */
function hudIcon(name: string, size: number): Container {
  const s = new Sprite(T(name));
  s.anchor.set(0.5);
  s.width = s.height = size;
  const c = new Container();
  c.addChild(s);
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

/** Drawn placeholder: a glowing four-point star (Home). */
function homeIcon(size: number): Container {
  const c = new Container();
  const glow = new Graphics();
  for (let i = 0; i < 6; i++) glow.circle(0, 0, size * 0.3 + i * 3).fill({ color: 0xffd070, alpha: 0.07 });
  const s = new Graphics().star(0, 0, 4, size * 0.55, size * 0.2).fill(0xffe9a8).stroke({ width: 2.5, color: 0x3a2008 });
  c.addChild(glow, s);
  return c;
}

/** Drawn placeholder: three claw slashes (Bestiary). */
function clawIcon(size: number): Container {
  const g = new Graphics();
  const k = size / 30;
  for (const st of [{ ...ICON_EDGE, width: 8 }, { ...ICON_LINE, width: 4.5 }]) {
    for (const dx of [-8, 0, 8]) g.moveTo((dx - 5) * k, -12 * k).quadraticCurveTo((dx + 3) * k, -2 * k, (dx + 2) * k, 13 * k).stroke(st);
  }
  return g;
}

/** Small red count on a button's corner (milestone tiers waiting). Not tappable: taps go to the button. */
function countBadge(n: number): Container {
  const c = new Container();
  c.eventMode = 'none';
  const t = headText(String(n), 15);
  t.anchor.set(0.5);
  t.y = 1;
  const w = Math.max(24, t.width + 12);
  c.addChild(new Graphics().roundRect(-w / 2, -12, w, 24, 12).fill(0xc0282a).stroke({ width: 2.5, color: 0x120806 }));
  c.addChild(t);
  return c;
}
