import { masteryId } from './game/mastery';
import { glossOpen, hideGloss, initGloss } from './ui/gloss';
import { closeTopOverlay } from './ui/back';
import { installBackKey } from './backKey';
import '@fontsource/bebas-neue/400.css';
import '@fontsource/barlow-condensed/300.css';
import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/cormorant-garamond/600-italic.css';
import '@fontsource/great-vibes/latin-400.css';
// Pixi normally downloads its browser parts as separate files while it starts: one
// failed download then stopped the game. Imported here they are in the main file.
// (Its WebGL renderer is in the main file because crash.ts uses it.)
import 'pixi.js/browser';
import { Application, Container, Graphics, Sprite, Texture, Ticker } from 'pixi.js';
import { fatal, guardContext, guardGsap, guardTicker, installErrorLog, logError, noteScreen, startFailed, started, toast } from './crash';
import { hideLoading, loadingProgress } from './loading';
import gsap from 'gsap';
import { Combat, rng } from './game/engine';
import { CONFIG, ENEMIES, FAMILIAR_BY_ID, HOUSES, ORIGINS, RELIC_BY_ID, cardDef } from './game/data';
import { BASE_RUNES, MATERIALS, RUNES, SPOTS, addMaterials, materialsOf, practiceBook } from './game/craft';
import { abandonDaily, dropOldDuel, endRival, endRun, meta, modeOpen, openModes, openOrigins, noteEnemy, noteFound, noteRun, rivalStart, rivalState, tallyOf, updateMeta, winXp } from './game/meta';
import { wandBuffOps } from './game/wandSkill';
import { RIVAL, boostMods, deckOf, dayHouse, rivalDay } from './game/rival';
import { duelCards, masterDeck, masterName } from './game/rivalDecks';
import { RivalScene, type RivalTab } from './ui/run/RivalScene';
import { dayKey, staleDraft } from './game/daily';
import { DraftScene } from './ui/run/DraftScene';
import { heldTitle, initCelebrated, newTiers } from './game/milestones';
import { clockPause, clockResume, clockRunning, clockTick } from './game/clock';
import { FINAL_ACT, actDef, actEvents, actOf, backToMap, battleDeck, combatMods, deathSaveOf, enter, fightOver, load, newDailyRun, newRun, nextAct, noteXp, pickDraft, potionSlots, potionsOf, removePotion, rowsOf, runResult, save, saveTime, sortInto, tierOf, toTierPick, type RunState } from './game/run';
import { POTION_BY_ID } from './game/potions';
import { RENDER_RES, lazyLoadedCount, lazySmallCount, beginScreenArt, releaseScreenArt, combatBgChain, loadArt, loadCraftArt, loadBackgrounds, loadEventArt, releaseEventArt, loadEnemyArt, loadFirstBackground, releaseBackgrounds, prefetchScreenArt, pausePrefetch } from './ui/assets';
import { CombatScene } from './ui/CombatScene';
import { TUTORIAL_ENEMY, isTutorialFight } from './game/tutorial';
import { ENEMY_ORDER, GalleryScene } from './ui/GalleryScene';
import { FONT_BODY, FONT_HEAD, FONT_SIGN, FONT_STORY } from './ui/theme';
import { storyBg, storyEnemy } from './ui/storyArt';
import { SCREEN_BG, loadRunArt, runBg, storyIdOf, type Ctx, type RunScreen } from './ui/run/kit';
import { MapScene } from './ui/run/MapScene';
import { ActEndScene, EndScene, RestScene, RewardScene, ShopScene } from './ui/run/NodeScenes';
import { FamiliarScene } from './ui/run/FamiliarScene';
import { EventScene } from './ui/run/EventScene';
import { GatherScene } from './ui/run/GatherScene';
import { TitleScene } from './ui/run/TitleScene';
import { NAV, navBar, type NavGo, type NavKey } from './ui/run/navBar';
import { QuizScene } from './ui/run/QuizScene';
import { StoreScene, type StoreTab } from './ui/run/StoreScene';
import { LibraryScene } from './ui/run/LibraryScene';
import { openSpellbook } from './ui/run/Spellbook';
import { BestiaryScene } from './ui/run/BestiaryScene';
import { showFamiliarEvolve } from './ui/run/FamiliarEvolve';
import { HowToPlayScene } from './ui/run/HowToPlay';
import { WandPickScene } from './ui/run/WandPickScene';
import { OriginScene } from './ui/run/OriginScene';
import { DifficultyScene } from './ui/run/DifficultyScene';
import { CelebrationScene } from './ui/run/Celebration';
import { UnlockScene, type Unlock } from './ui/run/Unlock';
import { XpReportScene, xpRows } from './ui/run/XpReport';
import { HouseCupScene } from './ui/run/HouseCup';
import { isNativeApp, setupPwa, updateReady } from './pwa';
import { setupAds } from './ads';
import { askForReview, setupReview } from './review';
import { openBoard, boardOpen, sendScore, setupBoard } from './leaderboard';
import { bootCloud, cloudAtTitle, keepSynced, setupCloud, type Summary } from './cloud';
import { DOOR_TRACK, DUEL_TRACKS, duelTrack, initAudio, playMusic, wantedTrack, yearTrack } from './audio/audio';
import { openSettings } from './ui/SettingsPanel';
import { afterFight, boxImages, corruptedBoxes, endingChoice, ensureStory, pickStory, portalBoxes, sceneBoxes, yearScene, type SceneKey, type StoryBox } from './game/story';
import { PETAL_ART } from './ui/petals';
import { pickChoice, playStory } from './ui/StoryDialog';
import { doorArt, markCorruptedIntro, setEnding, strikePortal } from './game/portal';
import { PortalStrikeScene, portalStrikeArt } from './ui/run/PortalStrike';
import { STORY_TESTS, StoryTestScene } from './ui/run/StoryTest';

const DESIGN_W = 390;
const MIN_H = 700;

installErrorLog();
setupPwa();
// rewarded ads: AdMob in the Android app only (?mockads=1 fakes them for tests and screenshots)
setupAds({ native: isNativeApp(), search: location.search });
// Google's rating card after a won run, in the Android app only
setupReview(isNativeApp());
// progress kept in the player's Google Play Games account, in the Android app only
setupCloud(isNativeApp());
// the COIN leaderboard uses the same Play Games sign-in
setupBoard(isNativeApp());
guardGsap();

/** Set before a reload the game does itself, so the run opens again right away. */
const RESUME_KEY = 'peakMagic.resume';

/**
 * Reads the room the phone's own bars take (Capacitor and mobile browsers):
 * the notch / status bar at the top, the back / home buttons or swipe bar at
 * the bottom. ?foot=48 fakes a bottom bar on the dev server, for screenshots.
 */
function safeInset(side: 'top' | 'bottom'): number {
  const fake = import.meta.env.DEV && side === 'bottom' && Number(new URLSearchParams(location.search).get('foot'));
  if (fake) return fake;
  const probe = document.createElement('div');
  probe.style.cssText = `position:fixed;top:0;height:0;padding-top:env(safe-area-inset-${side});visibility:hidden`;
  document.body.appendChild(probe);
  const v = parseFloat(getComputedStyle(probe).paddingTop) || 0;
  probe.remove();
  return v;
}

async function main(): Promise<void> {
  initAudio();
  const app = new Application();
  await app.init({
    resizeTo: window,
    background: 0x0b0806,
    // Draw at the screen's real pixel density (up to 3x): a 2x canvas on a 3x
    // phone is stretched by the browser and every text looks blurry. The big
    // memory cost behind the blank screens was the spell art (now loaded on
    // demand), not the canvas. To keep the canvas lean on dense screens,
    // multisample antialiasing is off there: at 2x+ the pixels are fine enough
    // without it, and a 3x canvas without it uses less memory than a 2x one with it.
    antialias: (window.devicePixelRatio || 1) < 2,
    resolution: RENDER_RES,
    autoDensity: true,
  });
  document.getElementById('app')!.appendChild(app.canvas);

  const root = new Container();
  app.stage.addChild(root);
  // status and keyword explanations float above every screen (see gloss.ts)
  // Corrupted runs: a soft dark vignette round the edges of every screen, no tint
  // over the middle (Khen 2026-12-26); nothing here takes taps
  const dreamLayer = new Container();
  dreamLayer.eventMode = 'none';
  dreamLayer.visible = false;
  app.stage.addChild(dreamLayer);
  const glossLayer = new Container();
  app.stage.addChild(glossLayer);

  // a font that fails to load falls back to a system font rather than stopping the game
  const font = (f: string): Promise<unknown> => document.fonts.load(f).catch((err) => logError('font failed', err));
  await Promise.all([
    font(`40px "${FONT_HEAD}"`),
    font(`300 20px "${FONT_BODY}"`),
    font(`500 20px "${FONT_BODY}"`),
    font(`600 20px "${FONT_BODY}"`),
    font(`italic 600 20px "${FONT_STORY}"`),
    font(`400 20px "${FONT_SIGN}"`),
    loadArt(loadingProgress),
    loadRunArt(),
    loadCraftArt(RUNES.map((r) => r.id), [...MATERIALS.map((m) => m.id), ...Object.keys(HOUSES).map((h) => `house_thread_${h}`)], Object.keys(SPOTS)),
    // only the title and the map stay loaded; every other painting is loaded
    // just before its screen opens and freed after it closes (see route)
    loadBackgrounds(['bg_title', 'bg_map_act1']),
    // the title's Portal button (256 px copies, kept loaded)
    loadBackgrounds(['sealed', 'cracked', 'nearly', 'open'].map((d) => `portal_door_${d}_s`)),
  ]);

  // H stops above the phone's bottom bar; `foot` is the strip behind that bar
  let dims = { W: DESIGN_W, H: 844, foot: 0 };
  const fit = (): void => {
    const w = window.innerWidth;
    const foot = safeInset('bottom');
    const h = window.innerHeight - foot;
    const scale = Math.min(w / DESIGN_W, h / MIN_H);
    dims = { W: DESIGN_W, H: h / scale, foot: foot / scale };
    root.scale.set(scale);
    root.position.set((w - DESIGN_W * scale) / 2, 0);
    glossLayer.scale.set(scale);
    glossLayer.position.copyFrom(root.position);
    if (dreamLayer.visible) drawDream();
  };
  /** The vignette: clear in the middle, dark violet toward the corners. Small, stretched over the window; made once. */
  let vignetteTex: Texture | null = null;
  const vignetteTexture = (): Texture => {
    if (vignetteTex) return vignetteTex;
    const size = 256;
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const g2 = cv.getContext('2d')!;
    const grad = g2.createRadialGradient(size / 2, size / 2, size * 0.34, size / 2, size / 2, size * 0.71);
    grad.addColorStop(0, 'rgba(12,4,24,0)');
    grad.addColorStop(0.5, 'rgba(12,4,24,0.16)');
    grad.addColorStop(1, 'rgba(12,4,24,0.6)');
    g2.fillStyle = grad;
    g2.fillRect(0, 0, size, size);
    return (vignetteTex = Texture.from(cv));
  };
  /** Draws the Corrupted vignette for the window's size. */
  const drawDream = (): void => {
    for (const ch of dreamLayer.removeChildren()) ch.destroy();
    const w = window.innerWidth;
    const h = window.innerHeight;
    const edge = new Sprite(vignetteTexture());
    edge.width = w;
    edge.height = h;
    dreamLayer.addChild(edge);
  };
  /** Turns the Corrupted look on or off. */
  const setDream = (on: boolean): void => {
    if (on === dreamLayer.visible) return;
    dreamLayer.visible = on;
    if (on) drawDream();
    else for (const ch of dreamLayer.removeChildren()) ch.destroy();
  };
  initGloss(glossLayer, () => ({ W: dims.W, H: dims.H, top: safeInset('top') / root.scale.x }));
  const ctx = (): Ctx => {
    fit();
    return { W: dims.W, H: dims.H, top: safeInset('top') / root.scale.x, ext: root.position.x / root.scale.x, foot: dims.foot };
  };

  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    // Rebuilding mid-fight would lose the fight, so only refit the root.
    resizeTimer = window.setTimeout(fit, 150);
  });

  // ---------------------------------------------------------------- scene switching
  let scene: Container | null = null;
  const fade = new Graphics();
  fade.eventMode = 'none';
  /** Takes the black fade off the screen, whatever state its tweens are in. */
  const clearFade = (): void => {
    gsap.killTweensOf(fade);
    fade.alpha = 0;
    fade.removeFromParent();
  };
  /** Rebuilds the screen after a failure (set once the run screens exist below). */
  let recover: () => void = () => undefined;
  // One screen change at a time: a second tap during the fade is ignored, and a
  // failure while building or tearing down a screen can never leave it black.
  let switching = false;
  // Resolves true once the new screen is up and the old one destroyed, false if ignored.
  const show = (make: () => Container | Promise<Container>, instant = false): Promise<boolean> =>
    new Promise((resolve) => {
      if (switching) return resolve(false);
      switching = true;
      let opened = false;
      const swap = async (): Promise<void> => {
        try {
          hideGloss();
          beginScreenArt();
          // a screen that never finishes loading (a stalled download) gives up after 20 s
          let timer = 0;
          const next = await Promise.race([
            Promise.resolve().then(make),
            new Promise<never>((_, reject) => (timer = window.setTimeout(() => reject(new Error('screen took too long to open')), 20000))),
          ]).finally(() => clearTimeout(timer));
          const old = scene;
          scene = next;
          root.addChild(next);
          opened = true;
          noteScreen(next.constructor.name);
          (window as unknown as { __scene: Container }).__scene = next;
          if (old) {
            try {
              old.destroy({ children: true });
            } catch (err) {
              logError('screen cleanup failed', err);
            }
          }
          // spell and card paintings the new screen does not show are freed
          releaseScreenArt();
        } catch (err) {
          logError('screen failed to open', err);
        }
      };
      const done = (): void => {
        switching = false;
        hideLoading();
        resolve(true);
        if (!opened) {
          // never leave a black stage: with no screen at all, go back to the title
          if (!scene) recover();
          else toast('Something went wrong opening that screen.');
        }
        // the fade must be gone shortly after, even if an animation broke
        setTimeout(() => {
          if (!switching) clearFade();
        }, 1500);
      };
      if (instant || !scene) {
        void swap().then(done);
        return;
      }
      gsap.killTweensOf(fade);
      fade.clear().rect(0, 0, window.innerWidth, window.innerHeight).fill(0x000000);
      fade.alpha = 0;
      app.stage.addChild(fade);
      let started = false;
      const go = (): void => {
        if (started) return;
        started = true;
        void swap().then(() => {
          app.stage.addChild(fade);
          gsap.to(fade, { alpha: 0, duration: 0.3, delay: 0.05, onComplete: () => fade.removeFromParent() });
          done();
        });
      };
      gsap.to(fade, { alpha: 1, duration: 0.25, onComplete: go });
      // if animations are stuck, change screens anyway
      setTimeout(go, 1000);
    });

  // A frame that keeps failing (something on screen is broken) rebuilds the screen.
  let lastRecover = 0;
  const frameFailed = (inARow: number): void => {
    if (inARow < 20 || switching || Date.now() - lastRecover < 10000) return;
    lastRecover = Date.now();
    recover();
  };
  guardTicker(app.ticker, frameFailed);
  guardTicker(Ticker.shared);

  const params = new URLSearchParams(location.search);

  // ?gallery (or ?gallery=<id>) opens the enemy gallery
  if (params.has('gallery')) {
    fit();
    const start = Math.max(0, ENEMY_ORDER.indexOf(params.get('gallery') ?? ''));
    const g = new GalleryScene(dims.W, dims.H, safeInset('top') / root.scale.x, root.position.x / root.scale.x, start);
    root.addChild(g);
    await g.show(start);
    hideLoading();
    (window as unknown as { __gallery: GalleryScene }).__gallery = g;
    return;
  }

  // ?enemy=<id> is a quick single fight (testing any of the 20 enemies)
  // ?tutorial plays the first battle's tutorial, any number of times
  const only = params.has('tutorial') ? TUTORIAL_ENEMY : params.get('enemy');
  if (only && ENEMIES[only]) {
    const quickOrigin = ORIGINS[params.get('origin') ?? ''] ? (params.get('origin') as string) : undefined;
    const quickSlots = Math.min(6, Math.max(1, Number(params.get('slots')) || 3));
    const seed = Number(params.get('seed')) || Date.now();
    playMusic(yearTrack(ENEMIES[only].act));
    // &story=star|exam|ghosts shows that storyline's boss and hall
    const onlyStory = params.get('story') ?? undefined;
    const onlyArt = storyEnemy(only, onlyStory);
    const [, onlyBg] = await Promise.all([loadEnemyArt([onlyArt]), loadFirstBackground(storyBg(combatBgChain(ENEMIES[only].act, ENEMIES[only].tier), ENEMIES[only].act, onlyStory))]);
    const fightOnce = (): void =>
      void show(() => {
        const c = ctx();
        const s = new CombatScene(c.W, c.H, c.top, c.ext, c.foot, {
          enemyId: only,
          enemyArt: onlyArt,
          bgName: onlyBg,
          // ?deck=sp_inferno,sp_rot,... tests crafted spells in a quick fight
          deck: params.get('deck')?.split(',').filter((id) => !!cardDef(id)) ?? Combat.startingDeck(rng(seed)),
          // ?hp=3 starts the quick fight hurt (tests losing, and the ad revive with ?mockads=1)
          hp: Math.min(CONFIG.start_hp, Number(params.get('hp')) || CONFIG.start_hp),
          maxHp: CONFIG.start_hp,
          adRevive: true,
          index: 0,
          total: 1,
          seed,
          // ?slots=4 tests a longer belt (relics can add slots)
          // ?potions=fire_flask,clarity tests the potion belt in a quick fight
          potions: params.get('potions')?.split(',').filter((id) => !!POTION_BY_ID[id]).slice(0, quickSlots) ?? [],
          potionSlots: quickSlots,
          // ?relics=ember_core,... (or ?relics=all) tests the battle relic row in a quick fight
          relics: params.get('relics') === 'all' ? Object.keys(RELIC_BY_ID) : (params.get('relics')?.split(',').filter((id) => !!RELIC_BY_ID[id]) ?? []),
          // ?origin=stormborn&face=stormborn_2 tests an origin (tap the portrait for its passive)
          origin: quickOrigin,
          face: params.get('face') ?? (quickOrigin ? ORIGINS[quickOrigin].faces[0] : undefined),
          // ?gold=20 tests Midas Hex and Fool's Gold
          gold: Number(params.get('gold')) || 0,
          // ?foehp=1 starts the enemy nearly beaten (tests how it falls)
          foeHp: Number(params.get('foehp')) || undefined,
          // ?title=archmage tests a milestone title's passive
          title: params.get('title') ?? undefined,
          // ?familiar=teacup_dragon tests a familiar
          familiar: params.get('familiar') ?? undefined,
          // &famstage=1 (PRO) or 2 (MAX) tests an evolved familiar
          familiarStage: (Math.max(0, Math.min(2, Number(params.get('famstage')) || 0)) as 0 | 1 | 2),
          // ?mastery=10 tests Spell Mastery: every card in the deck at that level
          ...(params.get('mastery') ? { mastery: Object.fromEntries((params.get('deck')?.split(',') ?? Combat.startingDeck(rng(seed))).map((id) => [masteryId(id), Math.min(10, Number(params.get('mastery')) || 0)])) } : {}),
          tutorial: params.has('tutorial') ? { onDone: () => undefined } : undefined,
        }, () => fightOnce());
        void s.start();
        return s;
      });
    fightOnce();
    return;
  }

  // ---------------------------------------------------------------- the run
  // a fresh install first gets the player's progress back from the cloud
  const says = (s: Summary): string => `${s.wins} wins · ${s.runs} runs · ${s.coin} COIN · ${s.spells} spells`;
  const restored = await bootCloud({
    atTitle: () => scene instanceof TitleScene && !scene.destroyed && !switching && !document.hidden,
    ask: async (phone, cloud) => {
      const pick = await (scene as TitleScene).modal('Which progress?', `This phone\n${says(phone)}\n\nCloud save\n${says(cloud)}\n\nThe other one will be erased.`, [
        { label: 'Keep this phone' },
        { label: 'Keep cloud save' },
        { label: 'Decide later' },
      ]);
      return pick === 0 ? 'phone' : pick === 1 ? 'cloud' : 'later';
    },
    // not reloadNow: that would save the old run over the one just brought in
    reload: () => location.reload(),
  });
  keepSynced();
  let run: RunState | null = load();
  // the end-of-run celebration counts from the first start with it
  try {
    initCelebrated();
  } catch (e) {
    logError('celebrated', e);
  }
  // the Library remembers every material, rune and relic a run has held
  const persist = (): void => {
    clockTick(run);
    // milestones: what the run counted since the last save goes to the lifetime stats
    if (run) run.sent = noteRun(tallyOf(run), run.sent);
    save(run);
    if (run) noteFound(Object.keys(run.mats), Object.keys(run.runes), run.relics, run.potions ?? []);
  };
  (window as unknown as { __run: () => RunState | null }).__run = () => run;

  // run timer: counts only while a run screen is open and the app is visible
  /** Whether a run screen (not the title or its pages) is showing. */
  let runScreen = false;
  setInterval(() => clockTick(run), 5000);
  /** Today for the Draft (?daily=2026-12-18 plays another date on the dev server, for tests). */
  const draftToday = (): string => (import.meta.env.DEV && params.get('daily')) || dayKey();
  /** The day the last check ran, so a resume after midnight can start the new day. */
  let checkedDay = dayKey();
  /**
   * A new day (Khen 2026-12-21): an unfinished Draft run and a Duel run from an
   * earlier day are thrown away, so the new day starts fresh. Wins, streaks,
   * calendars and COIN stay. True when anything was dropped.
   */
  const newDay = (): boolean => {
    checkedDay = dayKey();
    let dropped = dropOldDuel();
    if (run?.daily && run.coin === undefined && staleDraft(run.daily, draftToday())) {
      abandonDaily(run.daily);
      run = null;
      save(null);
      dropped = true;
    }
    return dropped;
  };
  newDay();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (!clockRunning()) return;
      clockPause(run);
      if (run) saveTime(run.time ?? 0);
      return;
    }
    if (run && runScreen) clockResume();
    // back after midnight on the title or the Duel page: start the new day there (a run screen waits for the next title)
    else if (!runScreen && dayKey() !== checkedDay) {
      newDay();
      if (scene instanceof TitleScene) title();
      else if (scene instanceof RivalScene) rivalPage();
    }
  });

  /** Reloads the page (a new version, or lost graphics); the run opens again right after. */
  const reloadNow = (): void => {
    if (run) {
      persist();
      try {
        sessionStorage.setItem(RESUME_KEY, '1');
      } catch {
        /* storage blocked: the title's Continue still works */
      }
    }
    location.reload();
  };

  /** The bottom nav bar's tabs (title screen, Store, Library, Bestiary). History opens over the title. */
  const navGo: NavGo = {
    store: () => store(),
    library: () => library(),
    home: () => title(),
    bestiary: () => void bestiary(),
    history: () => title(true),
  };
  /** A page with the nav bar under it: it lays out in H - NAV and the bar fills the rest, down past the phone's bottom bar. */
  const withNav = <S extends RunScreen>(make: (c: Ctx) => S, key: NavKey) => (): S => {
    const full = ctx();
    const page = make({ ...full, H: full.H - NAV, foot: 0 });
    const bar = navBar(page.W, page.ext, full.foot, key, navGo);
    bar.y = page.H;
    page.addChildAt(bar, page.getChildIndex(page.overlay));
    return page;
  };

  const title = (history = false): void => {
    // a new version was installed: pick it up now, between screens
    if (updateReady()) return reloadNow();
    clockPause(run);
    runScreen = false;
    newDay();
    setDream(false);
    playMusic('menu');
    showWithBg(SCREEN_BG.title, () => new TitleScene(ctx(), !!run, () => route(), () => startRun(false), {
      corrupted: (level: number) => startRun(true, level),
      daily: () => startDaily(),
      savedDaily: run?.daily,
      rival: () => rivalPage(),
      store: () => store(),
      library: () => library(),
      bestiary: (familiar?: string) => void bestiary(familiar),
      houseCup: () => houseCupPage(),
      leaderboard: boardOpen() ? () => void openBoard().then((ok) => ok || toast('Try later')) : undefined,
      settings: () => openSettings((scene as TitleScene).overlay, ctx()),
      help: () => showWithBg(SCREEN_BG.help, () => new HowToPlayScene(ctx(), title)),
    }, history === true)).then((opened) => {
      if (!opened) return;
      cloudAtTitle();
      void sendScore();
    });
  };

  // opened from the title or the nav bar, the Store has the nav bar; from the origin or wand pick it doesn't
  const store = (back: () => void = title, tab?: StoreTab): void =>
    void showWithBg(SCREEN_BG.store, back === title ? withNav((c) => new StoreScene(c, back, tab), 'store') : () => new StoreScene(ctx(), back, tab));
  const library = (): void => void showWithBg(SCREEN_BG.library, withNav((c) => new LibraryScene(c, () => title()), 'library'));

  /** Duel page (under the Hollow Door): its start page; after a duel, the Duel tab (or the start page once the run is over) with what it paid. */
  const rivalPage = (done?: { won: boolean; tier: number; coin: number; spirit: number; done: boolean }, tab?: RivalTab): void => {
    // a Duel run from an earlier day is gone (its page opens on the start tab)
    if (newDay()) tab = 'start';
    // the Duel page has the duel music too (kept from the duel just fought)
    const now = wantedTrack();
    playMusic(now && DUEL_TRACKS.includes(now) ? now : duelTrack());
    const house = dayHouse(rivalDay());
    void showWithBg([`bg_lesson_${house}`, 'bg_lesson_neutral', 'bg_title'], () => {
      const page = new RivalScene(ctx(), title, { duel: (t) => rivalDuel(t), pick: rivalPick }, tab ?? (done && !done.done ? 'duel' : 'start'));
      if (done) page.showResult(done.won, done.tier, done.coin, done.spirit, done.done);
      return page;
    }, loadEnemyArt([`rival_${house}`]));
  };
  /** Duel's Start new: pick a character (any owned origin's portrait), then the new run opens on its Shop. */
  const rivalPick = (): void => {
    const last = meta().rival;
    void showWithBg(SCREEN_BG.newRun, () =>
      new OriginScene(ctx(), () => rivalPage(), (origin, face) => {
        rivalStart(rivalDay(), undefined, { origin, face });
        rivalPage(undefined, 'shop');
      }, last?.origin && last.face ? { origin: last.origin, face: last.face } : chosen, () => store(rivalPick, 'origins'), { header: 'Choose your character', button: 'Choose', portraitOnly: true }),
    );
  };
  /**
   * A Duel against today's master at tier `tier`: your bought deck,
   * both sides config rival.hp, no relics, familiar, title, wand, Mastery or origin.
   */
  const rivalDuel = (tier: number): void => {
    const day = rivalDay();
    const house = dayHouse(day);
    const rs = rivalState(day);
    const deck = deckOf(rs);
    const t = RIVAL.tiers[tier];
    const name = masterName(house);
    let used: string[] = [];
    let ended = false;
    playMusic(duelTrack());
    void show(async () => {
      const [bg] = await Promise.all([loadFirstBackground([`bg_lesson_${house}`, 'bg_lesson_neutral']), loadEnemyArt([`rival_${house}`])]);
      used = bg ? [bg] : [];
      const c = ctx();
      const scene = new CombatScene(c.W, c.H, c.top, c.ext, c.foot, {
        enemyId: `rival_${house}`,
        // the character picked at Start new: its portrait only (no origin passive)
        face: rs.face,
        duel: { house, name, deck: masterDeck(day, tier, duelCards()), intro: `${HOUSES[house]?.name ?? 'My house'} plays to win. Show me your ${t.name} best.` },
        bgName: bg,
        deck,
        hp: RIVAL.hp,
        maxHp: RIVAL.hp,
        index: 0,
        total: 1,
        seed: Date.now(),
        mastery: {},
        mods: boostMods(rs),
        house,
        banner: `DUEL · ${t.name.toUpperCase()}`,
        // leaving mid-duel counts as a loss; the Duel run itself is kept
        abandon: {
          label: 'Abandon duel',
          onConfirm: () => {
            if (ended) return;
            ended = true;
            endRival(tier, false, day);
            rivalPage();
          },
        },
        result: {
          winText: `${name} is beaten on ${t.name}!`,
          winButton: 'COLLECT',
          loseText: `${name} wins.`,
          loseButton: 'BACK',
        },
      }, (win) => {
        if (ended) return;
        ended = true;
        const paid = endRival(tier, win, day);
        rivalPage({ won: win, tier, ...paid });
      });
      void scene.start();
      return scene;
    }).then((swapped) => swapped && releaseBackgrounds(used));
  };

  /** The Bestiary; with a familiar id (a title screen showcase tap) it opens on that familiar's page. */
  const bestiary = async (familiar?: string): Promise<void> => {
    // only the foes you have met show their picture
    await loadEnemyArt(meta().seen.filter((id) => ENEMIES[id]));
    showWithBg(SCREEN_BG.bestiary, withNav((c) => new BestiaryScene(c, () => title(), familiar), 'bestiary'));
  };

  /**
   * New run: origin and portrait, then a wand from the carousel, then the
   * sorting quiz, the house card and the difficulty.
   */
  let chosen: { origin: string; face: string } | null = null;
  /** The run being set up is a Corrupted one (the title's Corrupted button). */
  let corruptedPick = false;
  /** Its level (1 Corrupted, 2 Corrupted II, 3 Corrupted III). */
  let corruptedPickLevel = 1;
  const startRun = (corrupted: boolean, level = 1): void => {
    corruptedPick = corrupted;
    corruptedPickLevel = level;
    pickOrigin();
  };
  /** A saved daily run that is thrown away (a new run, or abandoned) counts as a daily loss. */
  const dropDaily = (): void => {
    if (run?.daily && run.coin === undefined) abandonDaily(run.daily);
  };
  /** Gives up the run in progress (map pause menu, battle Settings): it is gone, back to the title. */
  const abandonRun = (): void => {
    dropDaily();
    run = null;
    save(null);
    title();
  };
  /** Daily Challenge: today's run, straight to the spell draft (no origin, wand, Sorting or difficulty pick). */
  const startDaily = (): void => {
    dropDaily();
    // ?daily=2026-12-18 plays another date's challenge (dev server only, for tests)
    run = newDailyRun((import.meta.env.DEV && params.get('daily')) || dayKey());
    persist();
    route();
  };
  const pickOrigin = (): void => {
    playMusic('menu');
    showWithBg(SCREEN_BG.newRun, () =>
      new OriginScene(ctx(), title, (origin, face) => {
        chosen = { origin, face };
        pickWand();
      }, chosen, () => store(pickOrigin, 'origins')),
    );
  };
  const pickWand = (): void => {
    const c = chosen;
    if (!c) return pickOrigin();
    showWithBg(SCREEN_BG.newRun, () =>
      new WandPickScene(ctx(), pickOrigin, (wand) => {
        dropDaily();
        run = newRun(Number(params.get('seed')) || Date.now() % 1e9, wand, c.origin, c.face, heldTitle()?.id);
        // Corrupted: always at Nightmare plus the dream's own boost (no difficulty pick)
        if (corruptedPick) {
          run.corrupted = true;
          run.corruptedLevel = corruptedPickLevel;
          run.tier = 'nightmare';
        }
        persist();
        route();
      }, () => store(pickWand)),
    );
  };

  /**
   * Plays one of the run's story scenes over `host` (once per run; text only,
   * nothing in the run changes but the list of scenes seen).
   */
  /** Plays chat boxes over `host` after loading the art they show (foes, pictures). */
  const playBoxes = async (host: Container, boxes: StoryBox[]): Promise<void> => {
    try {
      const foes = [...new Set(boxes.map((b) => b.enemy).filter((e): e is string => !!e))];
      const pics = boxImages(boxes);
      if (boxes.some((b) => b.dream)) pics.push('portal_cleverdore_dream_face');
      if (boxes.some((b) => b.kind === 'oneiros')) pics.push('portal_oneiros_face');
      if (pics.some((p) => p.startsWith('portal_oneiros'))) pics.push(PETAL_ART);
      await Promise.all([foes.length ? loadEnemyArt(foes) : undefined, pics.length ? loadBackgrounds(pics) : undefined]);
    } catch (err) {
      logError('story art failed', err);
    }
    await playStory(host, ctx(), boxes);
  };

  /**
   * Graduation is won: a normal run cracks the Portal and plays its hint (or
   * the Door breaking); a Corrupted run asks Seal or Wake, plays that ending
   * and the shared Dawn. Text only (the Portal blow is saved first).
   */
  const graduationCoda = async (host: Container, r: RunState): Promise<void> => {
    try {
      const story = ensureStory(r);
      if (r.corrupted) {
        const ch = endingChoice();
        const pick = await pickChoice(host, ctx(), 'The Door is open. What will you do?', [ch.seal, ch.wake]);
        const ending = pick === 1 ? 'wake' : 'seal';
        setEnding(ending);
        await playBoxes(host, corruptedBoxes(ending === 'wake' ? 'end_wake' : 'end_seal', story, r));
        await playBoxes(host, corruptedBoxes('end_dawn', story, r));
        return;
      }
      clockTick(r);
      // the blow is saved now; it is shown (and its story hint played) after the end report
      strikePortal(r);
      if (run === r) persist();
    } catch (err) {
      logError('portal scene failed', err);
    }
  };

  /** Bosses speak with their storyline face. */
  const withStoryArt = (boxes: StoryBox[], r: RunState): StoryBox[] =>
    boxes.map((b) => (b.enemy ? { ...b, enemy: storyEnemy(b.enemy, storyIdOf(r)) } : b));

  const playScene = async (host: Container, r: RunState, key: SceneKey): Promise<void> => {
    try {
      const story = ensureStory(r);
      if (story.seen.includes(key)) return;
      const boxes = withStoryArt(sceneBoxes(story, key, r), r);
      await playBoxes(host, boxes);
      story.seen.push(key);
      if (run === r) persist();
    } catch (err) {
      logError('story scene failed', err);
    }
  };

  const toMap = (): void => {
    if (!run) return;
    backToMap(run);
    persist();
    route();
  };

  /** Longest a screen waits for its paintings before opening without them. */
  const ART_WAIT_MS = 5000;

  /** Opens a screen after loading its painting, then frees the paintings it no longer needs. */
  const showWithBg = (chain: string[], make: () => Container, also?: Promise<void>, keep: string[] = []): Promise<boolean> => {
    let used: string[] = [];
    // this screen's paintings go first: queued map prefetches wait
    pausePrefetch();
    return show(async () => {
      // On a slow connection, open without the art rather than sit on a black
      // screen: the drawn hall (and no event picture) stands in after a few seconds.
      const art = Promise.all([loadFirstBackground(chain), also]);
      const late = new Promise<[undefined, void]>((ok) => setTimeout(() => ok([undefined, undefined]), ART_WAIT_MS));
      const [n] = await Promise.race([art, late]);
      // timed out: one may still land while the screen is built, so keep them all
      used = n ? [n] : chain;
      return make();
    }).then((swapped) => {
      if (swapped) {
        releaseBackgrounds([...used, ...keep]);
        releaseEventArt(!!also);
      }
      return swapped;
    });
  };

  /** While the map is up, download the paintings the next node may need. */
  const prefetchNext = (r: RunState): void => {
    const first = (chain: string[]): string => runBg(chain, r)[0];
    const pool = actEvents(r);
    const fresh = pool.filter((e) => !r.seenEvents.includes(e.id));
    prefetchScreenArt(
      [first(SCREEN_BG.event), first(SCREEN_BG.rest), first(SCREEN_BG.shop), first(SCREEN_BG.gather)],
      (fresh.length ? fresh : pool).map((e) => e.id),
    );
  };

  /** Shows the screen the run is on. */
  const route = (): void => {
    const r = run;
    if (!r) return title();
    const s = r.screen;
    // a new version was installed: pick it up on the map (the run is saved there)
    if (s.kind === 'map' && updateReady()) return reloadNow();
    runScreen = s.kind !== 'won' && s.kind !== 'lost';
    // Corrupted runs have a dark vignette (the won screen is the dawn after it)
    setDream(!!r.corrupted && s.kind !== 'won');
    if (runScreen && !clockRunning() && !document.hidden) clockResume();
    const act = actOf(r);
    // the menu tune for the Sorting and a lost run's end; each year's own tune in it
    // (picked by the run's seed); the Hollow Door's tune after Graduation; the Draft tune all Draft run
    const tune = (): string => {
      if (s.kind === 'lost' || (s.kind === 'won' && r.daily)) return 'menu';
      if (s.kind === 'won') return r.portal || r.corrupted ? DOOR_TRACK : 'menu';
      if (r.daily) return yearTrack(act, r.seed, { draft: true });
      if (s.kind === 'quiz' || s.kind === 'tier' || s.kind === 'draft') return 'menu';
      return yearTrack(act, r.seed, { corrupted: !!r.corrupted });
    };
    playMusic(tune());
    // each year has its own paintings (Year 1's stay as the fallback)
    const bgOf = (chain: string[]): string[] => runBg(chain, r);
    // Corrupted: Everpeak in the dream stands behind the run's rooms
    const roomBg = (chain: string[]): string[] => (r.corrupted ? ['bg_corrupted', ...bgOf(chain)] : bgOf(chain));
    switch (s.kind) {
      case 'quiz':
        showWithBg(SCREEN_BG.quiz, () => new QuizScene(ctx(), r, persist, () => {
          toTierPick(r);
          persist();
          route();
        }));
        break;
      case 'draft':
        showWithBg(SCREEN_BG.quiz, () => new DraftScene(ctx(), r, (id) => {
          pickDraft(r, id);
          persist();
          route();
        }));
        break;
      case 'tier':
        showWithBg(SCREEN_BG.quiz, () => new DifficultyScene(ctx(), r, () => {
          persist();
          route();
        }));
        break;
      case 'map':
        showWithBg(bgOf(SCREEN_BG.map), () =>
          new MapScene(ctx(), r, (id) => {
            const go = (): void => {
              enter(r, id);
              persist();
              route();
            };
            // Graduation: the story's last scene plays when you reach Cleverdore
            const host = scene;
            if (r.map[id]?.kind === 'boss' && act >= FINAL_ACT && host) void playScene(host, r, 'finale_before').then(go);
            else go();
          }, () => void menu(), persist, (() => {
            // the year's story scene plays before the map's opening pan
            const key = yearScene(act);
            if (!key || ensureStory(r).seen.includes(key)) return undefined;
            return async (host: Container) => {
              // the first Corrupted run opens with the Corrupted intro (once per device)
              if (r.corrupted && act === 1 && !meta().portal.intro) {
                playMusic(DOOR_TRACK);
                await playBoxes(host, corruptedBoxes('intro', ensureStory(r), r));
                markCorruptedIntro();
                playMusic(yearTrack(act, r.seed, { corrupted: true }));
              }
              await playScene(host, r, key);
            };
          })()),
        ).then((swapped) => swapped && prefetchNext(r));
        break;
      case 'fight': {
        const n = r.map[s.node];
        // a new player's first battle: the gentlest foe, with a coach
        const tutorial = isTutorialFight(r, s.node, meta());
        if (tutorial && n.enemy !== TUTORIAL_ENEMY) {
          n.enemy = TUTORIAL_ENEMY;
          persist();
        }
        const id = n.enemy!;
        const def = ENEMIES[id];
        noteEnemy(id);
        let used: string[] = [];
        let ended = false;
        void show(async () => {
          // Corrupted: normal foes and elites fight in Everpeak's dream; bosses keep their arenas
          const story = storyIdOf(r);
          const art = storyEnemy(id, story);
          const chain = storyBg(combatBgChain(def.act, def.tier), def.act, story);
          const [, bg] = await Promise.all([loadEnemyArt([art]), loadFirstBackground(r.corrupted && n.kind !== 'boss' ? ['bg_corrupted', ...chain] : chain)]);
          used = bg ? [bg] : [];
          const c = ctx();
          const scene = new CombatScene(c.W, c.H, c.top, c.ext, c.foot, {
            enemyId: id,
            corrupted: r.corrupted,
            corruptedLevel: r.corruptedLevel,
            bgName: bg,
            enemyArt: art,
            deck: battleDeck(r),
            hp: r.hp,
            maxHp: r.maxHp,
            index: r.path.length - 1,
            total: rowsOf(r),
            seed: r.seed + s.node * 101,
            relics: r.wand ? [...r.relics, r.wand] : r.relics,
            buff: wandBuffOps(r),
            face: r.face,
            mods: combatMods(r),
            house: r.house,
            tier: tierOf(r),
            origin: r.origin,
            title: r.title,
            familiar: r.familiar,
            familiarStage: r.familiarStage ?? 0,
            gold: r.gold,
            deathSave: deathSaveOf(r),
            adRevive: !r.adReviveUsed,
            onAdRevive: () => {
              r.adReviveUsed = true;
              persist();
            },
            potions: potionsOf(r),
            potionSlots: potionSlots(r),
            // battle Settings: Abandon run, same as the map's pause menu
            abandon: {
              label: 'Abandon run',
              onConfirm: () => {
                ended = true;
                abandonRun();
              },
            },
            onPotion: (slot) => {
              removePotion(r, slot);
              persist();
            },
            tutorial: tutorial ? { onDone: () => void updateMeta((m) => ({ ...m, tutorialDone: true })) } : undefined,
            banner: n.kind === 'boss' ? 'BOSS FIGHT' : n.kind === 'elite' ? 'ELITE FOE' : `FLOOR ${r.path.length}`,
            result: {
              winText: n.kind === 'boss' ? `${def.name} is beaten!` : `The ${def.name} is beaten. Collect your spoils.`,
              winButton: n.kind === 'boss' ? (act >= 4 ? 'GRADUATE' : `FINISH ${actDef(r).name.toUpperCase()}`) : 'SPOILS',
              loseText: `The ${def.name} got the better of you. This run is over.`,
              loseButton: 'END RUN',
            },
          }, (win, hp, plays, deathSaved, stats) => {
            if (ended) return;
            ended = true;
            const finish = (): void => {
              if (win) noteEnemy(id, true);
              fightOver(r, win, hp, plays, deathSaved, stats);
              persist();
              route();
            };
            if (!win || (n.kind !== 'elite' && n.kind !== 'boss')) return finish();
            // story: the foe's last words, or the Graduation ending (text only)
            if (n.kind === 'boss' && act >= FINAL_ACT) {
              // the Portal counts this fight's biggest hit too
              r.maxHit = Math.max(r.maxHit ?? 0, stats?.maxHit ?? 0);
              // the Hollow Door's tune from Cleverdore's fall to the Door's story
              if (!r.daily && (r.corrupted || modeOpen('door'))) playMusic(DOOR_TRACK);
              return void playScene(scene, r, 'finale_after')
                .then(() => graduationCoda(scene, r))
                .then(finish, finish);
            }
            let boxes: ReturnType<typeof afterFight> = [];
            try {
              boxes = withStoryArt(afterFight(id, def.name, ensureStory(r), r, r.seed + s.node * 7), r);
            } catch (err) {
              logError('story lines failed', err);
            }
            void playStory(scene, c, boxes).then(finish, finish);
          });
          void scene.start();
          return scene;
        }).then((swapped) => swapped && releaseBackgrounds(used));
        break;
      }
      case 'actEnd':
        showWithBg(bgOf(SCREEN_BG.rewardBoss), () =>
          new ActEndScene(ctx(), r, persist, () => {
            nextAct(r);
            persist();
            route();
          }),
        );
        break;
      case 'reward':
        showWithBg(bgOf(r.map[s.node]?.kind === 'boss' ? SCREEN_BG.rewardBoss : SCREEN_BG.reward), () => new RewardScene(ctx(), r, persist, toMap));
        break;
      case 'rest':
        showWithBg(roomBg(SCREEN_BG.rest), () => new RestScene(ctx(), r, persist, toMap));
        break;
      case 'shop':
        showWithBg(roomBg(SCREEN_BG.shop), () => new ShopScene(ctx(), r, persist, toMap));
        break;
      case 'event':
        showWithBg(roomBg(SCREEN_BG.event), () => new EventScene(ctx(), r, persist, toMap), loadEventArt(s.event));
        break;
      case 'gather':
        showWithBg(roomBg(SCREEN_BG.gather), () => new GatherScene(ctx(), r, persist, toMap));
        break;
      case 'familiar':
        showWithBg(roomBg(SCREEN_BG.event), () => new FamiliarScene(ctx(), r, persist, toMap));
        break;
      case 'won':
      case 'lost':
        // COIN for the upgrade shop, given once per run
        clockPause(r);
        if (r.coin === undefined) {
          const before = openOrigins();
          const modesBefore = openModes();
          const result = runResult(r, s.kind === 'won');
          noteXp(r, winXp(result));
          r.coin = endRun(result, {
            at: Date.now(),
            house: r.house,
            wand: r.wand,
            face: r.face,
            origin: r.origin,
            relics: [...r.relics],
            deck: r.deck.length,
            killedBy: s.kind === 'lost' ? r.map[s.node]?.enemy : undefined,
            act,
            time: r.time,
            hit: r.maxHit,
            portal: r.portal?.dmg,
            ...(r.corrupted ? { corrupted: true } : {}),
          });
          const opened = openOrigins().filter((id) => !before.includes(id));
          if (opened.length) r.newOrigins = opened;
          const modes = openModes().filter((x) => !modesBefore.includes(x));
          if (modes.length) r.newModes = modes;
        }
        save(null);
        showWithBg(bgOf(s.kind === 'won' ? SCREEN_BG.won : SCREEN_BG.lost), () =>
          new EndScene(ctx(), r, () => {
            run = null;
            xpReport(r);
          }),
        );
        break;
    }
  };

  /** After the end report: the XP each familiar and card got this run (skipped when none), then the rest. */
  const xpReport = (r: RunState): void => {
    const rows = xpRows(r);
    if (!rows.length) return afterEnd(r);
    void showWithBg(['bg_lesson_neutral', 'bg_title'], () => new XpReportScene(ctx(), rows, () => afterEnd(r)));
  };

  /**
   * After the XP screen: a normal win shows its Portal blow (then the Door's
   * story hint or the Door breaking), then on to the milestones and House Cup.
   */
  const afterEnd = (r: RunState): void => {
    const s = r.portal;
    if (r.screen.kind === 'won' && s) playMusic(DOOR_TRACK);
    if (r.screen.kind !== 'won' || r.corrupted || !s || s.before <= 0) return afterRun(r.house, openedBy(r), r.screen.kind === 'won');
    let sc: PortalStrikeScene | null = null;
    const next = async (): Promise<void> => {
      try {
        if (s.scene && sc && !sc.destroyed) {
          const boxes = portalBoxes(s.scene, ensureStory(r), r);
          // the Door as the blow left it stays in view until the scene shows its own picture
          if (boxes[0] && !boxes[0].img) boxes[0].img = `portal_door_${doorArt(s.after)}`;
          await sc.clearStage();
          await playBoxes(sc, boxes);
        }
      } catch (err) {
        logError('portal scene failed', err);
      }
      const on = (): void => afterRun(r.house, openedBy(r), r.screen.kind === 'won');
      // the Door breaking opens Corrupted mode at once
      if (s.scene === 'door_break') void showWithBg(['bg_corrupted', 'bg_title'], () => new UnlockScene(ctx(), { kind: 'corrupted' }, on));
      else on();
    };
    const doors = portalStrikeArt(s);
    void showWithBg(['bg_title'], () => (sc = new PortalStrikeScene(ctx(), s, () => void next())), loadBackgrounds(doors).catch(() => undefined), doors);
  };

  /**
   * After the end report: the milestones reached (if any), a screen for each
   * thing the run opened (modes, Nightmare origins, titles), then the House Cup,
   * where a win may bring up Google's rating card (review.ts).
   */
  const afterRun = (house?: string, opened: Unlock[] = [], won = false): void => {
    playMusic('menu');
    const cup = (): void => {
      let page: HouseCupScene | null = null;
      void showWithBg(['bg_lesson_neutral', 'bg_title'], () => (page = new HouseCupScene(ctx(), title, { house, onNew: () => startRun(false), onTitle: title }))).then((opened) => {
        if (won && opened) void askForReview(() => scene === page && !switching);
      });
    };
    const announce = (list: Unlock[]): void => {
      const [u, ...rest] = list;
      if (!u) return cup();
      const art = u.kind === 'mode' && u.id === 'duel' ? loadEnemyArt([`rival_${dayHouse(rivalDay())}`]) : undefined;
      void showWithBg(['bg_victory', 'bg_title'], () => new UnlockScene(ctx(), u, () => announce(rest)), art);
    };
    const fresh = newTiers();
    const all: Unlock[] = [...opened, ...fresh.flatMap((n): Unlock[] => (n.title ? [{ kind: 'title', id: n.title.id }] : []))];
    if (fresh.length) void showWithBg(['bg_victory', 'bg_title'], () => new CelebrationScene(ctx(), fresh, () => announce(all)));
    else announce(all);
  };
  /** The modes and origins a finished run's win opened. */
  const openedBy = (r: RunState): Unlock[] => [
    ...(r.newModes ?? []).map((id): Unlock => ({ kind: 'mode', id })),
    ...(r.newOrigins ?? []).map((id): Unlock => ({ kind: 'origin', id })),
  ];
  const houseCupPage = (): void => void showWithBg(['bg_lesson_neutral', 'bg_title'], () => new HouseCupScene(ctx(), title));

  (window as unknown as { __route: () => void }).__route = route;
  // for profiling scripts: open the in-run spellbook on the current screen
  (window as unknown as { __openSpellbook: typeof openSpellbook }).__openSpellbook = openSpellbook;
  // and to check which spell paintings are in memory (full size, small copies)
  (window as unknown as { __art: () => { full: number; small: number } }).__art = () => ({ full: lazyLoadedCount(), small: lazySmallCount() });
  // for screenshot scripts: open the title-screen pages directly
  (window as unknown as { __nav: Record<string, () => void> }).__nav = { title, rival: () => rivalPage(), store: () => store(), library: () => library(), cup: houseCupPage, afterRun, afterEnd: (r?: RunState) => afterEnd(r ?? run!), help: () => showWithBg(SCREEN_BG.help, () => new HowToPlayScene(ctx(), title)), bestiary: () => void bestiary(), wand: () => pickWand(), origin: () => pickOrigin(), rivalPick };

  const menu = async (): Promise<void> => {
    const sc = scene as MapScene | null;
    if (!sc || !run) return;
    const pick = await sc.modal('Paused', 'Your run is saved after every step.', [
      { label: 'Resume', tone: 'green' },
      { label: 'Settings' },
      { label: 'Title screen' },
      { label: 'Abandon run', tone: 'red' },
    ], 0);
    if (pick === 1) openSettings(sc.overlay, ctx());
    if (pick === 2) title();
    if (pick === 3) {
      const sure = await sc.modal('Abandon run?', 'This run will be lost.', [{ label: 'Abandon', tone: 'red' }, { label: 'Keep playing' }]);
      if (sure === 0) abandonRun();
    }
  };

  // The phone's back button (browser, installed app, Android app; see backKey.ts):
  // closes the newest popup or overlay (see ui/back.ts), else the screen's own
  // back runs. With nothing open, back on the map opens the pause menu.
  app.stage.label = 'stage';
  installBackKey(() => {
    if (switching) return true;
    // nothing on screen (a screen failed to open): back rebuilds it
    if (!scene || scene.destroyed) {
      recover();
      return true;
    }
    if (glossOpen()) {
      hideGloss();
      return true;
    }
    if (closeTopOverlay()) return true;
    if (scene instanceof MapScene) {
      void menu();
      return true;
    }
    // title-screen pages (Store, Library, Bestiary, origin and wand pick) go back
    const own = (scene as { onBackKey?: () => void } | null)?.onBackKey;
    if (own) {
      own.call(scene);
      return true;
    }
    // the title screen lets the Android app go to the background; every other
    // screen (a fight, the Sorting, an event...) keeps you where you are
    return !(scene instanceof TitleScene);
  });

  // After a failure: the screen the run is on, else the title. Failing again and
  // again (twice in 30 s) shows the reload message instead of looping.
  let recoveries: number[] = [];
  recover = (): void => {
    const now = Date.now();
    recoveries = recoveries.filter((t) => now - t < 30000);
    if (recoveries.length >= 2) return fatal(new Error('screen keeps failing'));
    recoveries.push(now);
    clearFade();
    if (run) route();
    else title();
  };

  // Lost graphics that the phone does not give back: save and reload.
  guardContext(app, () => {
    if (run) {
      persist();
      sessionStorage.setItem(RESUME_KEY, '1');
    }
  }, () => undefined);

  /**
   * ?story (or ?story=<key>, see STORY_TESTS) opens the story test page: the
   * Portal hints, the Door breaking and every Corrupted scene, played on a
   * throwaway run that is never saved (no meta, Portal or ending changes).
   * &origin=<id>&face=<id>&house=<id>&seed=<n> pick the cast.
   */
  const storyTest = (first: string): void => {
    const seed = Number(params.get('seed')) || Date.now() % 1e9;
    const o = params.get('origin') ?? '';
    const origin = ORIGINS[o] ? o : 'muggle';
    const h = params.get('house') ?? '';
    const house = HOUSES[h] ? h : Object.keys(HOUSES)[0];
    const make = (corrupted: boolean): RunState => {
      const r = newRun(seed, undefined, origin, params.get('face') ?? undefined);
      r.house = house;
      if (corrupted) {
        r.corrupted = true;
        r.tier = 'nightmare';
      } else r.story = pickStory(seed, r);
      return r;
    };
    const normal = make(false);
    const dream = make(true);
    const dreamStory = ensureStory(dream);
    const bg = ['portal_door_open', 'bg_corrupted', 'bg_title'];
    let page: StoryTestScene | null = null;
    const boxesFor = (key: string): { boxes: StoryBox[]; dream: boolean } => {
      if (key.startsWith('hint_')) return { boxes: portalBoxes(key.slice(5), normal.story!, normal), dream: false };
      if (key === 'door_break') return { boxes: portalBoxes('door_break', normal.story!, normal), dream: false };
      if (key === 'corrupted_intro') return { boxes: corruptedBoxes('intro', dreamStory, dream), dream: true };
      if (key.startsWith('corrupted_year')) return { boxes: sceneBoxes(dreamStory, key.slice(10) as SceneKey, dream), dream: true };
      if (key === 'finale_before' || key === 'finale_after') return { boxes: sceneBoxes(dreamStory, key, dream), dream: true };
      if (key === 'end_seal' || key === 'end_wake' || key === 'end_dawn') return { boxes: corruptedBoxes(key, dreamStory, dream), dream: true };
      if (key === 'corrupted_monologues') {
        const foes = ['head_chef_golem', 'cake_of_many_tiers', 'bobby', 'grey_lady_of_the_stacks', 'animated_armor', 'rick', 'moonhowl_wolf', 'thornqueen_spider', 'acro'];
        return { boxes: foes.flatMap((id) => (ENEMIES[id] ? afterFight(id, ENEMIES[id].name, dreamStory, dream, seed) : [])), dream: true };
      }
      return { boxes: [], dream: false };
    };
    const open = (): Promise<boolean> => {
      setDream(false);
      playMusic(DOOR_TRACK);
      return showWithBg(bg, () => (page = new StoryTestScene(ctx(), bg, (k) => void play(k), title)), undefined, bg);
    };
    const strike = (): Promise<void> =>
      new Promise((done) => {
        const s = { hit: 1200, tierMult: 2, dmg: 2400, before: 800, after: 0, scene: 'door_break' };
        const doors = portalStrikeArt(s);
        void showWithBg(['bg_title'], () => new PortalStrikeScene(ctx(), s, done), loadBackgrounds(doors).catch(() => undefined), doors);
      });
    const playKey = async (key: string): Promise<void> => {
      if (key === 'strike') {
        await strike();
        await open();
        return;
      }
      if (key === 'choice') {
        const host = page;
        if (!host || host.destroyed) return;
        setDream(true);
        const ch = endingChoice();
        const pick = await pickChoice(host, ctx(), 'The Door is open. What will you do?', [ch.seal, ch.wake]);
        await playBoxes(host, corruptedBoxes(pick === 1 ? 'end_wake' : 'end_seal', dreamStory, dream));
        await playBoxes(host, corruptedBoxes('end_dawn', dreamStory, dream));
        setDream(false);
        return;
      }
      const { boxes, dream: dark } = boxesFor(key);
      const host = page;
      if (!host || host.destroyed || !boxes.length) return;
      setDream(dark);
      await playBoxes(host, boxes);
      setDream(false);
    };
    let busy = false;
    const play = async (key: string): Promise<void> => {
      if (busy) return;
      busy = true;
      try {
        if (key === 'all') {
          for (const e of STORY_TESTS) if (e.key !== 'all' && e.key !== 'choice') await playKey(e.key);
        } else await playKey(key);
      } catch (err) {
        logError('story test failed', err);
      }
      busy = false;
    };
    void open().then(() => {
      if (STORY_TESTS.some((e) => e.key === first)) void play(first);
    });
  };
  if (params.has('story')) {
    storyTest(params.get('story') ?? '');
    return;
  }

  // ?craft plays the first craft guide on a throwaway run, any number of times:
  // an empty practice spellbook, nothing saved. &seed=<n> &origin=<id> pick the run.
  if (params.has('craft')) {
    const o = params.get('origin') ?? '';
    const practise = (): void => {
      practiceBook();
      const r = newRun(Number(params.get('seed')) || Date.now() % 1e9, undefined, ORIGINS[o] ? o : 'muggle');
      sortInto(r, Object.keys(HOUSES)[0]);
      const first = r.map.find((n) => n.row === 0)!;
      r.path = [first.id];
      r.screen = { kind: 'map' };
      const kind = materialsOf(BASE_RUNES[r.seed % BASE_RUNES.length].id)[0].id;
      addMaterials(r, [kind, kind, kind]);
      void showWithBg(runBg(SCREEN_BG.map, r), () => new MapScene(ctx(), r, practise, practise));
    };
    practise();
    return;
  }

  // ?evolve=<familiar id> plays its evolution scene again and again, nothing
  // bought or saved. &stage=2 shows the last form.
  if (params.has('evolve')) {
    const id = FAMILIAR_BY_ID[params.get('evolve') ?? ''] ? (params.get('evolve') as string) : 'teacup_dragon';
    const stage = params.get('stage') === '2' ? 2 : 1;
    void showWithBg(SCREEN_BG.bestiary, () => {
      const b = new BestiaryScene(ctx(), () => title());
      const play = (): void => void showFamiliarEvolve(b, id, stage, play);
      play();
      return b;
    });
    return;
  }

  // ?continue (or a reload the game did itself) jumps straight back into a saved run
  let resume = false;
  try {
    resume = sessionStorage.getItem(RESUME_KEY) === '1';
    sessionStorage.removeItem(RESUME_KEY);
  } catch {
    /* storage blocked */
  }
  if ((params.has('continue') || resume) && run) route();
  else title();
  if (restored) toast('Progress restored');
}

main().then(started, startFailed);
