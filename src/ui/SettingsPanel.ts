// Settings popup: music and sound-effect volume, each with a mute switch, vibration on/off, the problem log and the privacy policy link.
// Opened from the title screen's cog, the map's pause menu and the battle cog.

import { Container, FederatedPointerEvent, Graphics, Rectangle } from 'pixi.js';
import gsap from 'gsap';
import { audioSettings, setAudio, sfx } from '../audio/audio';
import { buzz, canVibrate, setVibration, vibrationOn } from '../haptics';
import { setWarnings, warningsOn } from '../warnings';
import { C, bodyText, headText } from './theme';
import { Btn, kill, panel } from './run/kit';
import { onBack } from './back';
import { confirmBox } from './confirm';
import { logText, readLog } from '../crash';
import { ads } from '../ads';
import { cloudState, signInCloud } from '../cloud';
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
  // the switch rows push the buttons down
  const cloud = cloudState();
  const rows = cloud ? 156 : 104;
  const ph = (abandon ? 470 : 410) + rows;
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

  /** A name with a switch, or with a dim note in its place when the device lacks the feature. */
  const switchRow = (y: number, text: string, right: Container): void => {
    const name = bodyText(text, 20, C.text, { fontWeight: '600' });
    name.anchor.set(0, 0.5);
    name.position.set(26, y);
    right.y = y;
    card.addChild(name, right);
  };
  // iPhones and Firefox cannot vibrate: say so, a missing row looked like a bug (Khen 2026-12-25)
  if (canVibrate()) {
    const sw = toggle(vibrationOn(), (on) => {
      setVibration(on);
      buzz('hit');
    });
    sw.label = 'settingsVibration';
    sw.x = pw - 56;
    switchRow(266, 'Vibration', sw);
  } else {
    const note = bodyText('Not on this browser', 16, C.textDim);
    note.label = 'settingsNoVibration';
    note.anchor.set(1, 0.5);
    note.x = pw - 26;
    switchRow(266, 'Vibration', note);
  }
  const warn = toggle(warningsOn(), setWarnings);
  warn.label = 'settingsWarnings';
  warn.x = pw - 56;
  switchRow(318, 'Warnings', warn);

  // Android app: is the progress kept in the player's Google Play Games account?
  if (cloud === 'out') {
    let trying = false;
    const btn = new Btn('Sign in', 104, 40, () => {
      if (trying) return;
      trying = true;
      void signInCloud().then((ok) => {
        trying = false;
        if (!btn.destroyed) btn.setLabel(ok ? 'On' : 'Try later');
      });
    }, 'dark');
    btn.label = 'settingsCloudSignIn';
    btn.x = pw - 71;
    switchRow(370, 'Cloud save', btn);
  } else if (cloud) {
    const note = bodyText(cloud === 'on' ? 'On' : 'Update the game', 16, C.textDim);
    note.label = 'settingsCloud';
    note.anchor.set(1, 0.5);
    note.x = pw - 26;
    switchRow(370, 'Cloud save', note);
  }

  // testers send this to the developer when the screen went black or froze
  const n = readLog().length;
  const logBtn = new Btn(n ? `Copy problem log (${n})` : 'No problems logged', pw - 60, 40, () => {
    if (!readLog().length) return;
    void copyText(logText()).then((ok) => logBtn.setLabel(ok ? 'Copied! Paste it in a message' : 'Could not copy'));
  }, 'dark');
  logBtn.position.set(pw / 2, 262 + rows);
  card.addChild(logBtn);

  // Google Play requires the privacy policy to be reachable from inside the app
  // European players also get "Ad privacy" beside it, to change their ad consent (Google's rule)
  const both = ads().privacyRequired();
  const privW = both ? (pw - 70) / 2 : pw - 60;
  const privacy = new Btn('Privacy policy', privW, 40, () => void openExternal(PRIVACY_URL), 'dark');
  privacy.position.set(both ? 30 + privW / 2 : pw / 2, 310 + rows);
  card.addChild(privacy);
  if (both) {
    let open = false;
    const adPriv = new Btn('Ad privacy', privW, 40, () => {
      if (open) return;
      open = true;
      void ads()
        .showPrivacy()
        .then((ok) => {
          open = false;
          if (!ok && !adPriv.destroyed) adPriv.setLabel('Try again later');
        });
    }, 'dark');
    adPriv.label = 'settingsAdPrivacy';
    adPriv.position.set(pw - 30 - privW / 2, 310 + rows);
    card.addChild(adPriv);
  }

  if (abandon) {
    const ab = new Btn(abandon.label, pw - 60, 48, () => confirmAbandon(), 'red');
    ab.label = 'settingsAbandon';
    ab.position.set(pw / 2, 370 + rows);
    card.addChild(ab);
  }
  // the confirm: a second small panel over the first
  const confirmAbandon = (): void => {
    if (!abandon) return;
    confirmBox(layer, box, {
      text: `${abandon.label}?`,
      label: 'settingsAbandonYes',
      onYes: () => {
        close();
        abandon.onConfirm();
      },
    });
  };

  const done = new Btn('Done', pw - 60, 48, close, 'green');
  done.position.set(pw / 2, (abandon ? 430 : 370) + rows);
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
