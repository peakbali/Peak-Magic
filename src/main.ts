import '@fontsource/bebas-neue/400.css';
import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/600.css';
import { Application, Container, Graphics, Text } from 'pixi.js';
import gsap from 'gsap';
import { Combat, rng } from './game/engine';
import { CONFIG, ENEMIES, SLICE_ENEMIES } from './game/data';
import { combatBgChain, loadArt, loadBackgrounds, loadEnemyArt } from './ui/assets';
import { CombatScene } from './ui/CombatScene';
import { ENEMY_ORDER, GalleryScene } from './ui/GalleryScene';
import { FONT_BODY, FONT_HEAD } from './ui/theme';

const DESIGN_W = 390;
const MIN_H = 700;

/** Reads the phone's notch / status-bar inset (Capacitor and mobile browsers). */
function safeTop(): number {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;top:0;height:0;padding-top:env(safe-area-inset-top);visibility:hidden';
  document.body.appendChild(probe);
  const v = parseFloat(getComputedStyle(probe).paddingTop) || 0;
  probe.remove();
  return v;
}

interface Run {
  deck: string[];
  hp: number;
  maxHp: number;
  fight: number;
}

async function main(): Promise<void> {
  const app = new Application();
  await app.init({
    resizeTo: window,
    background: 0x0b0806,
    antialias: true,
    resolution: Math.min(3, window.devicePixelRatio || 1),
    autoDensity: true,
  });
  document.getElementById('app')!.appendChild(app.canvas);

  const root = new Container();
  app.stage.addChild(root);

  // loading text while fonts and art load
  const loading = new Text({ text: 'Loading…', style: { fill: 0xe0b25a, fontSize: 20, fontFamily: 'sans-serif' } });
  loading.anchor.set(0.5);
  loading.position.set(window.innerWidth / 2, window.innerHeight / 2);
  app.stage.addChild(loading);
  await Promise.all([
    document.fonts.load(`40px "${FONT_HEAD}"`),
    document.fonts.load(`500 20px "${FONT_BODY}"`),
    document.fonts.load(`600 20px "${FONT_BODY}"`),
    loadArt((p) => (loading.text = `Loading… ${Math.round(p * 100)}%`)),
  ]);

  const params = new URLSearchParams(location.search);
  // ?enemy=<id> fights just that enemy (any of the 20 in data/enemies.json)
  const only = params.get('enemy');
  const FIGHTS = only && ENEMIES[only] ? [only] : SLICE_ENEMIES;
  await Promise.all([
    loadEnemyArt(FIGHTS),
    loadBackgrounds(FIGHTS.flatMap((id) => combatBgChain(ENEMIES[id].act, ENEMIES[id].tier))),
  ]);
  loading.destroy();

  const seed = Number(params.get('seed')) || Date.now();
  const startFight = Math.min(FIGHTS.length - 1, Math.max(0, Number(params.get('fight')) || 0));
  const newRun = (): Run => ({ deck: Combat.startingDeck(rng(seed)), hp: CONFIG.start_hp, maxHp: CONFIG.start_hp, fight: startFight });
  let run = newRun();
  let scene: CombatScene | null = null;
  let dims = { W: DESIGN_W, H: 844 };

  const fit = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const scale = Math.min(w / DESIGN_W, h / MIN_H);
    dims = { W: DESIGN_W, H: h / scale };
    root.scale.set(scale);
    root.position.set((w - DESIGN_W * scale) / 2, 0);
  };

  const fade = new Graphics();
  const showFight = (): void => {
    const old = scene;
    fit();
    scene = new CombatScene(dims.W, dims.H, safeTop() / root.scale.x, root.position.x / root.scale.x, {
      enemyId: FIGHTS[run.fight],
      deck: run.deck,
      hp: run.hp,
      maxHp: run.maxHp,
      index: run.fight,
      total: FIGHTS.length,
      seed: seed + run.fight * 101 + Math.floor(Math.random() * (params.get('seed') ? 0 : 1e6)),
    }, (win, hp) => {
      if (win) {
        run.hp = hp;
        run.fight++;
        if (run.fight >= FIGHTS.length) run = { ...newRun(), fight: 0 };
      } else {
        run.hp = run.maxHp; // slice: retry the same fight at full HP
      }
      transition();
    });
    root.addChild(scene);
    if (old) old.destroy({ children: true });
    void scene.start();
    (window as unknown as { __scene: CombatScene }).__scene = scene;
  };

  const transition = (): void => {
    fade.clear().rect(0, 0, window.innerWidth, window.innerHeight).fill(0x000000);
    fade.alpha = 0;
    app.stage.addChild(fade);
    gsap.to(fade, {
      alpha: 1,
      duration: 0.35,
      onComplete: () => {
        showFight();
        app.stage.addChild(fade);
        gsap.to(fade, { alpha: 0, duration: 0.4, delay: 0.05 });
      },
    });
  };

  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      // Rebuilding mid-fight would lose the fight, so only refit the root.
      const before = dims.H;
      fit();
      if (Math.abs(before - dims.H) > 40 && scene) {
        /* layout stays; a large change (rotation) is rare in portrait-locked builds */
      }
    }, 150);
  });

  if (params.has('gallery')) {
    // ?gallery (or ?gallery=<id>) opens the enemy gallery instead of a fight
    fit();
    const g = new GalleryScene(dims.W, dims.H, safeTop() / root.scale.x, root.position.x / root.scale.x, Math.max(0, ENEMY_ORDER.indexOf(params.get('gallery') ?? '')));
    root.addChild(g);
    await g.show(Math.max(0, ENEMY_ORDER.indexOf(params.get('gallery') ?? '')));
    (window as unknown as { __gallery: GalleryScene }).__gallery = g;
    return;
  }
  showFight();
}

void main();
