// Title screen: logo, Continue / New run, and the "put it on your phone" buttons.

import { Container, Graphics } from 'pixi.js';
import gsap from 'gsap';
import { APK_URL, canPromptInstall, isAndroid, isIOS, isInstalled, isNativeApp, onInstallChange, promptInstall } from '../../pwa';
import { C, bodyText, headText } from '../theme';
import { Btn, Ctx, RunScreen, SCREEN_BG, bgTexture } from './kit';
import { topFamiliars } from '../../game/meta';
import { FAMILIAR_BY_ID } from '../../game/data';
import { familiarFigure } from '../familiarArt';
import { heldTitle, unclaimed, unlockedTitles } from '../../game/milestones';
import { openRunHistory } from './RunHistory';
import { cupButton } from './HouseCup';
import { openTitlePicker, titlePill } from './TitlePick';
import { roundButton } from '../hud';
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

/** Room the held-title row takes above Continue. */
const TITLE_ROW = 52;
/** Room the most-picked familiars take under the logo; size of the top one and of #2 / #3. */
const FAM_ROW = 108;
const FAM_TOP = 90;
const FAM_SIDE = 62;

export class TitleScene extends RunScreen {
  private installRow = new Container();
  private wandRow = new Container();
  private hasSave: boolean;
  /** A title is earned: its row sits above Continue. */
  private titled = unlockedTitles().length > 0;
  private titleRow = new Container();
  /** The 3 most picked familiars (picked at least once), most first. */
  private topFams = topFamiliars(3).filter((id) => FAMILIAR_BY_ID[id]);
  private onContinue: () => void;
  private onNew: () => void;
  private nav: TitleNav;
  /** Corrupted mode is open: its button sits beside New run. */
  private corrupted = corruptedOpen();

  constructor(ctx: Ctx, hasSave: boolean, onContinue: () => void, onNew: () => void, nav: TitleNav) {
    super(ctx);
    this.nav = nav;
    this.hasSave = hasSave;
    this.onContinue = onContinue;
    this.onNew = onNew;
    this.paintBg(bgTexture(SCREEN_BG.title), 0.25, 'top');
    this.vignette(90, 380);
    this.sparkles();
    this.logo();
    this.buttons();
    this.content.addChild(this.wandRow);
    this.drawWandRow();
    this.content.addChild(this.installRow);
    this.drawInstallRow();
    onInstallChange(() => !this.destroyed && this.drawInstallRow());
    const v = bodyText(`Early build ${typeof __BUILD__ === 'string' ? __BUILD__ : 'dev'}`, 13, 0x8a7a68);
    v.anchor.set(0.5, 1);
    v.position.set(this.W / 2, this.H - 8);
    this.content.addChild(v);
  }

  /** Top of the Continue / New run buttons; the logo must stay above it. */
  private get buttonsTop(): number {
    // the install row (and its label) takes the bottom 176 units when shown
    const bottom = this.H - (isInstalled() || isNativeApp() ? 46 : 176);
    // Continue / New run, then the Library and Bestiary row
    return bottom - (this.hasSave ? 120 : 64) - 58 - (this.titled ? TITLE_ROW : 0);
  }

  private logo(): void {
    // The logo sits under the castle in bg_title (the top third of the painting)
    // and above the buttons: centred in the space between, shrunk if it is short.
    // Its block runs from 72 above the centre line to 146 below it (218 tall).
    // with the familiar row under it, the logo may climb higher over the castle
    const fams = this.topFams.length ? FAM_ROW : 0;
    const areaTop = this.top + this.H * (fams ? 0.2 : 0.3);
    const areaBottom = this.buttonsTop - 18 - fams;
    const k = Math.min(1, Math.max(fams ? 0.45 : 0.55, (areaBottom - areaTop) / 218));
    const cy = Math.min(this.top + this.H * 0.43, (areaTop + areaBottom) / 2 - 37 * k);
    const box = new Container();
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
      // on short screens (Continue + a held title) the row shrinks to fit under the tagline
      const under = cy + 146 * k + 8;
      const f = Math.min(1, Math.max(0.5, (this.buttonsTop - 10 - under) / (FAM_TOP + 10)));
      this.familiarRow(Math.min(this.buttonsTop - 10, under + (FAM_TOP + 8) * f), f);
    }
  }

  /**
   * The most picked familiars, between the tagline and the held title /
   * Continue: #1 in the middle and bigger, #2 and #3 either side, smaller and
   * see-through. Each moves in its own slow idle. `feet` is their ground line, `scale` shrinks the row on short screens.
   */
  private familiarRow(feet: number, scale = 1): void {
    const row = new Container();
    row.eventMode = 'none';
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

  /** The held title (milestone reward) above Continue: tap to read it or pick another. */
  private drawTitleRow(): void {
    for (const ch of this.titleRow.removeChildren()) ch.destroy({ children: true });
    if (!this.titled) return;
    const pill = titlePill(heldTitle(), 270, () => openTitlePicker(this, () => this.drawTitleRow()));
    pill.position.set(this.W / 2, this.buttonsTop + 26);
    this.titleRow.addChild(pill);
  }

  private buttons(): void {
    this.content.addChild(this.titleRow);
    this.drawTitleRow();
    const by = this.buttonsTop + 30 + (this.titled ? TITLE_ROW : 0);
    if (this.hasSave) {
      const c = new Btn('Continue', 270, 60, this.onContinue, 'green');
      c.position.set(this.W / 2, by);
      const startOver = (go: () => void) => async (): Promise<void> => {
        const ok = await this.modal('Start over?', 'Your current run will be lost.', [{ label: 'Start a new run', tone: 'red' }, { label: 'Keep my run' }]);
        if (ok === 0) go();
      };
      const n = new Btn('New run', this.corrupted ? 131 : 270, 52, startOver(this.onNew));
      n.position.set(this.W / 2 - (this.corrupted ? 69.5 : 0), by + 68);
      this.content.addChild(c, n);
      gsap.from([c, n], { alpha: 0, y: '+=20', duration: 0.4, stagger: 0.08, delay: 0.4 });
      if (this.corrupted) this.corruptedButton(this.W / 2 + 69.5, by + 68, 52, startOver(this.nav.corrupted));
    } else {
      const n = new Btn('New run', this.corrupted ? 131 : 270, 64, this.onNew, 'green');
      n.position.set(this.W / 2 - (this.corrupted ? 69.5 : 0), by + 2);
      this.content.addChild(n);
      gsap.from(n, { alpha: 0, y: '+=20', duration: 0.4, delay: 0.4 });
      if (this.corrupted) this.corruptedButton(this.W / 2 + 69.5, by + 2, 64, this.nav.corrupted);
    }
    // Library and Bestiary side by side under the run buttons
    const ry = by + (this.hasSave ? 68 : 2) + (this.hasSave ? 26 : 32) + 32;
    const half = 133;
    const lib = new Btn('Library', half, 50, this.nav.library, 'dark');
    const best = new Btn('Bestiary', half, 50, this.nav.bestiary, 'dark');
    lib.position.set(this.W / 2 - half / 2 - 4, ry);
    best.position.set(this.W / 2 + half / 2 + 4, ry);
    this.content.addChild(lib, best);
    gsap.from([lib, best], { alpha: 0, y: '+=20', duration: 0.4, stagger: 0.08, delay: 0.55 });
  }

  /** Corrupted (beside New run): a dark, dream-purple button that pulses. */
  private corruptedButton(x: number, y: number, h: number, onTap: () => void): void {
    const b = new Btn('Corrupted', 131, h, onTap, 'dark');
    b.label = 'corrupted';
    b.tint = 0xa890ff;
    b.position.set(x, y);
    const glow = new Graphics();
    for (let i = 0; i < 8; i++) glow.roundRect(-70 - i * 2, -h / 2 - i * 2, 140 + i * 4, h + i * 4, 14 + i * 2).fill({ color: 0xa070ff, alpha: 0.05 });
    glow.position.set(x, y);
    glow.eventMode = 'none';
    this.content.addChild(glow, b);
    gsap.to(glow, { alpha: 0.3, duration: 1.4, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    gsap.from(b, { alpha: 0, y: '+=20', duration: 0.4, delay: 0.48 });
  }

  /** Top right: the Store. Top left: past runs. */
  private drawWandRow(): void {
    for (const ch of this.wandRow.removeChildren()) ch.destroy({ children: true });
    const b = new Btn('Store', 150, 56, this.nav.store, 'gold');
    b.position.set(this.W - 88, this.top + 42);
    this.wandRow.addChild(b);
    // top left: past runs
    // milestone tiers waiting to be claimed show as a red count badge and open that tab
    const claim = unclaimed();
    const h = new Btn('History', 150, 56, () => openRunHistory(this, () => this.drawWandRow(), claim ? 2 : 0), 'dark');
    h.position.set(88, this.top + 42);
    this.wandRow.addChild(h);
    if (claim) {
      const dot = countBadge(claim);
      dot.position.set(88 + 75 - 8, this.top + 42 - 28 + 4);
      this.wandRow.addChild(dot);
      gsap.to(dot.scale, { x: 1.15, y: 1.15, duration: 0.6, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    }
    // under History: the House Cup
    const cup = cupButton(46, this.nav.houseCup);
    cup.label = 'houseCup';
    cup.position.set(88, this.top + 102);
    this.wandRow.addChild(cup);
    // under the Store: the Portal (the Hollow Door) and its HP
    const portal = portalButton(50, () => openPortal(this));
    portal.position.set(this.W - 88, this.top + 106);
    this.wandRow.addChild(portal);
    // top middle: settings (music and sound)
    const gear = roundButton('hud_gear', 44, this.nav.settings);
    gear.position.set(this.W / 2, this.top + 42);
    this.wandRow.addChild(gear);
    // right under it: (?) How to play
    const help = helpButton(36, this.nav.help);
    help.position.set(this.W / 2, this.top + 42 + 46);
    this.wandRow.addChild(help);
  }

  /** "Install app" and "Android APK" buttons. Hidden once it runs from the home screen. */
  private drawInstallRow(): void {
    for (const ch of this.installRow.removeChildren()) ch.destroy({ children: true });
    if (isInstalled() || isNativeApp()) return;
    const y = this.H - 110;
    const label = bodyText('PLAY IT ON YOUR PHONE', 14, C.textDim, { letterSpacing: 2, fontWeight: '600' });
    label.anchor.set(0.5);
    label.position.set(this.W / 2, y - 40);
    this.installRow.addChild(label);
    const half = 160;
    const install = new Btn('Install', half, 50, () => void this.install(), 'gold');
    const apk = new Btn('APK', half, 50, () => void this.apk(), 'dark');
    install.position.set(this.W / 2 - half / 2 - 6, y);
    apk.position.set(this.W / 2 + half / 2 + 6, y);
    this.installRow.addChild(install, apk);
    if (isIOS()) apk.setEnabled(false);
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

/** A plain gold "?" (no circle), sized like the gear above it, with a roomy round tap area. */
function helpButton(size: number, onTap: () => void): Container {
  const c = new Container();
  const r = size / 2;
  const q = headText('?', size * 1.1);
  q.position.set(0, 1);
  c.addChild(q);
  c.eventMode = 'static';
  c.cursor = 'pointer';
  c.hitArea = { contains: (x: number, y: number) => x * x + y * y <= (r + 8) * (r + 8) };
  c.on('pointertap', (e) => {
    e.stopPropagation();
    sfx('tap');
    onTap();
  });
  return c;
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
