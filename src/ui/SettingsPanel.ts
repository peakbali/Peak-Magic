// Settings popup: music and sound-effect volume, each with a mute switch, vibration on/off, the problem log and the privacy policy link.
// Opened from the title screen's cog, the map's pause menu and the battle cog.

import { Container, FederatedPointerEvent, Graphics, Rectangle } from 'pixi.js';
import gsap from 'gsap';
import { audioSettings, setAudio, sfx } from '../audio/audio';
import { buzz, canVibrate, setVibration, vibrationOn } from '../haptics';
import { C, bodyText, headText } from './theme';
import { Btn, kill, panel } from './run/kit';
import { onBack } from './back';
import { logText, readLog } from '../crash';
import { PRIVACY_URL, openExternal } from '../pwa';

export interface SettingsBox {
  W: number;
  H: number;
  ext: number;
}

/** A 0..1 slider; `onChange` fires while dragging, `onEnd` once on release. */
function slider(w: number, value: number, onChange: (v: number) => void, onEnd: () => void): Container & { set: (v: number, on: boolean) => void } {
  const c = new Container() as Container & { set: (v: number, on: boolean) => void };
  const track = new Graphics();
  const fill = new Graphics();
  const knob = new Graphics().circle(0, 0, 14).fill(0xf0d9a0).stroke({ width: 3, color: 0x5a3a14 });
  c.addChild(track, fill, knob);
  let v = value;
  let on = true;
  const draw = (): void => {
    track.clear().roundRect(0, -6, w, 12, 6).fill(0x1a120c).stroke({ width: 2, color: 0x6a4a2a });
    fill.clear();
    if (v > 0) fill.roundRect(0, -6, Math.max(12, w * v), 12, 6).fill(on ? C.gold : 0x6a5a4a);
    knob.x = w * v;
    knob.alpha = on ? 1 : 0.5;
  };
  c.set = (nv, non) => {
    v = nv;
    on = non;
    draw();
  };
  draw();
  c.eventMode = 'static';
  c.cursor = 'pointer';
  c.hitArea = new Rectangle(-20, -26, w + 40, 52);
  let dragging = false;
  const at = (e: FederatedPointerEvent): void => {
    const x = c.toLocal(e.global).x;
    v = Math.round(Math.max(0, Math.min(1, x / w)) * 20) / 20;
    draw();
    onChange(v);
  };
  c.on('pointerdown', (e) => {
    e.stopPropagation();
    dragging = true;
    at(e);
  });
  c.on('globalpointermove', (e) => dragging && at(e));
  const end = (): void => {
    if (!dragging) return;
    dragging = false;
    onEnd();
  };
  c.on('pointerup', end);
  c.on('pointerupoutside', end);
  return c;
}

/** An on/off switch, centred on its position; `onChange` fires on each tap. */
function toggle(value: boolean, onChange: (on: boolean) => void): Container {
  const w = 74;
  const h = 34;
  const c = new Container();
  const track = new Graphics();
  const knob = new Graphics().circle(0, 0, 13).fill(0xf0d9a0).stroke({ width: 3, color: 0x5a3a14 });
  const word = bodyText('', 16, C.text, { fontWeight: '600' });
  word.anchor.set(0.5);
  c.addChild(track, word, knob);
  let on = value;
  const draw = (): void => {
    track.clear().roundRect(-w / 2, -h / 2, w, h, h / 2).fill(on ? 0x3f7a35 : 0x1a120c).stroke({ width: 2, color: 0x6a4a2a });
    word.text = on ? 'On' : 'Off';
    word.x = on ? -12 : 12;
    word.style.fill = on ? C.text : C.textDim;
  };
  const side = (): number => (on ? 1 : -1) * (w / 2 - h / 2);
  draw();
  knob.x = side();
  c.eventMode = 'static';
  c.cursor = 'pointer';
  c.hitArea = new Rectangle(-w / 2 - 10, -26, w + 20, 52);
  c.on('pointertap', () => {
    on = !on;
    draw();
    gsap.to(knob, { x: side(), duration: 0.15, overwrite: true });
    sfx('tap');
    onChange(on);
  });
  return c;
}

/** A red "Abandon run" button at the bottom (battle Settings, Khen 2026-12-19); `onConfirm` runs after a confirm. */
export interface AbandonOpt {
  label: string;
  onConfirm: () => void;
}

export function openSettings(host: Container, box: SettingsBox, onClose?: () => void, abandon?: AbandonOpt): Container {
  const { W, H, ext } = box;
  const layer = new Container();
  layer.eventMode = 'static';
  const dim = new Graphics().rect(-ext - 2, -100, W + ext * 2 + 4, H + 200).fill({ color: 0x000000, alpha: 0.72 });
  dim.eventMode = 'static';
  layer.addChild(dim);

  const pw = W - 40;
  // phones that cannot vibrate (iPhone) get no switch for it
  const vib = canVibrate() ? 52 : 0;
  const ph = (abandon ? 470 : 410) + vib;
  const card = new Container();
  card.position.set(20, (H - ph) / 2);
  card.addChild(panel(pw, ph, 12, 0.97));
  const t = headText('Settings', 34);
  t.position.set(pw / 2, 38);
  card.addChild(t);

  const close = (): void => {
    layer.eventMode = 'none';
    gsap.to(layer, { alpha: 0, duration: 0.15, onComplete: () => kill(layer) });
    onClose?.();
  };
  onBack(layer, close);
  dim.on('pointertap', close);

  const row = (y: number, label: string, key: 'music' | 'sfx', onKey: 'musicOn' | 'sfxOn'): void => {
    const name = bodyText(label, 20, C.text, { fontWeight: '600' });
    name.anchor.set(0, 0.5);
    name.position.set(26, y);
    card.addChild(name);
    const pct = bodyText('', 18, C.textDim, { fontWeight: '600' });
    pct.anchor.set(1, 0.5);
    pct.position.set(pw - 104, y);
    card.addChild(pct);
    const sl = slider(
      pw - 52 - 26 - 4,
      audioSettings()[key],
      (v) => {
        setAudio({ [key]: v, [onKey]: v > 0 ? true : audioSettings()[onKey] });
        refresh();
      },
      () => key === 'sfx' && sfx('coin'),
    );
    sl.position.set(30, y + 38);
    card.addChild(sl);
    const mute = new Btn('', 74, 40, () => {
      setAudio({ [onKey]: !audioSettings()[onKey] });
      refresh();
    }, 'dark');
    mute.position.set(pw - 56, y);
    card.addChild(mute);
    const muteLabel = bodyText('', 16, C.text, { fontWeight: '600' });
    muteLabel.anchor.set(0.5);
    mute.addChild(muteLabel);
    const refresh = (): void => {
      const s = audioSettings();
      const on = s[onKey];
      pct.text = on ? `${Math.round(s[key] * 100)}%` : 'Off';
      muteLabel.text = on ? 'Mute' : 'Unmute';
      muteLabel.style.fill = on ? C.text : C.goldLight;
      sl.set(s[key], on);
    };
    refresh();
  };
  row(92, 'Music', 'music', 'musicOn');
  row(182, 'Sound effects', 'sfx', 'sfxOn');

  if (vib) {
    const name = bodyText('Vibration', 20, C.text, { fontWeight: '600' });
    name.anchor.set(0, 0.5);
    name.position.set(26, 266);
    const sw = toggle(vibrationOn(), (on) => {
      setVibration(on);
      buzz('hit');
    });
    sw.label = 'settingsVibration';
    sw.position.set(pw - 56, 266);
    card.addChild(name, sw);
  }

  // testers send this to the developer when the screen went black or froze
  const n = readLog().length;
  const logBtn = new Btn(n ? `Copy problem log (${n})` : 'No problems logged', pw - 60, 40, () => {
    if (!readLog().length) return;
    void copyText(logText()).then((ok) => logBtn.setLabel(ok ? 'Copied! Paste it in a message' : 'Could not copy'));
  }, 'dark');
  logBtn.position.set(pw / 2, 262 + vib);
  card.addChild(logBtn);

  // Google Play requires the privacy policy to be reachable from inside the app
  const privacy = new Btn('Privacy policy', pw - 60, 40, () => void openExternal(PRIVACY_URL), 'dark');
  privacy.position.set(pw / 2, 310 + vib);
  card.addChild(privacy);

  if (abandon) {
    const ab = new Btn(abandon.label, pw - 60, 48, () => confirmAbandon(), 'red');
    ab.label = 'settingsAbandon';
    ab.position.set(pw / 2, 370 + vib);
    card.addChild(ab);
  }
  // the confirm: a second small panel over the first
  const confirmAbandon = (): void => {
    if (!abandon) return;
    const cl = new Container();
    cl.eventMode = 'static';
    const cw = W - 60;
    const chh = 200;
    const shade = new Graphics().rect(-ext - 2, -100, W + ext * 2 + 4, H + 200).fill({ color: 0x000000, alpha: 0.5 });
    shade.eventMode = 'static';
    const box2 = new Container();
    box2.position.set(30, (H - chh) / 2);
    box2.addChild(panel(cw, chh, 12, 0.98));
    const q = headText(`${abandon.label}?`, 30);
    q.position.set(cw / 2, 40);
    box2.addChild(q);
    const shut = (): void => kill(cl);
    const yes = new Btn('Abandon', cw - 50, 48, () => {
      kill(cl);
      close();
      abandon.onConfirm();
    }, 'red');
    yes.label = 'settingsAbandonYes';
    yes.position.set(cw / 2, 100);
    const no = new Btn('Keep playing', cw - 50, 48, shut, 'dark');
    no.position.set(cw / 2, 158);
    box2.addChild(yes, no);
    box2.eventMode = 'static';
    cl.addChild(shade, box2);
    onBack(cl, shut);
    shade.on('pointertap', shut);
    layer.addChild(cl);
    gsap.from(box2.scale, { x: 0.92, y: 0.92, duration: 0.2, ease: 'back.out(2)' });
  };

  const done = new Btn('Done', pw - 60, 48, close, 'green');
  done.position.set(pw / 2, (abandon ? 430 : 370) + vib);
  card.addChild(done);
  card.eventMode = 'static';
  layer.addChild(card);
  host.addChild(layer);
  gsap.from(layer, { alpha: 0, duration: 0.18 });
  gsap.from(card.scale, { x: 0.92, y: 0.92, duration: 0.25, ease: 'back.out(2)' });
  return layer;
}

/** Puts text on the clipboard (with an older fallback for some phone browsers). */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}
