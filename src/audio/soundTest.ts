// ?sounds: a plain page with a button for every sound effect and music track,
// so they can be heard (and judged) one by one.

import { SOUNDS } from './synth';
import { initAudio, playMusic, setAudio, sfx, type Track } from './audio';

export function showSoundTest(): void {
  initAudio();
  setAudio({});
  document.body.style.cssText = 'margin:0;background:#120c08;color:#f0e2c4;font:16px system-ui,sans-serif;overflow:auto;height:auto';
  document.documentElement.style.overflow = 'auto';
  document.getElementById('app')?.remove();
  const root = document.createElement('div');
  root.style.cssText = 'max-width:560px;margin:0 auto;padding:16px';
  const back = `${location.pathname}`;
  root.innerHTML = `<h1 style="color:#e0b25a;margin:8px 0">Sound test</h1>
    <p style="opacity:.8;margin:0 0 12px">Tap a button to hear it. Tap twice to hear the small pitch change each play gets. <a style="color:#e0b25a" href="${back}">Back to the game</a></p>`;
  const btn = (label: string, on: () => void): HTMLButtonElement => {
    const b = document.createElement('button');
    b.textContent = label;
    b.style.cssText = 'margin:4px;padding:10px 12px;border-radius:10px;border:2px solid #6a4a2a;background:#2a2018;color:#f0e2c4;font:inherit;cursor:pointer';
    b.onclick = on;
    return b;
  };
  const section = (title: string): HTMLDivElement => {
    const h = document.createElement('h2');
    h.textContent = title;
    h.style.cssText = 'color:#e0b25a;font-size:18px;margin:18px 0 6px';
    root.appendChild(h);
    const d = document.createElement('div');
    root.appendChild(d);
    return d;
  };
  const music = section('Music (crossfades)');
  const tracks: [Track, string][] = [['menu', 'Main menu'], ['year1', 'Year 1'], ['year2', 'Year 2'], ['year3', 'Year 3'], ['boss', 'Cleverdore']];
  for (const [t, label] of tracks) music.appendChild(btn(label, () => playMusic(t)));
  music.appendChild(btn('Music off', () => setAudio({ musicOn: false })));
  music.appendChild(btn('Music on', () => setAudio({ musicOn: true })));
  const groups = new Map<string, HTMLDivElement>();
  for (const [id, s] of Object.entries(SOUNDS)) {
    let g = groups.get(s.group);
    if (!g) groups.set(s.group, (g = section(s.group)));
    g.appendChild(btn(s.label, () => sfx(id)));
  }
  const strong = section('Hit sizes');
  strong.appendChild(btn('Small hit', () => sfx('hit', 0)));
  strong.appendChild(btn('Big hit', () => sfx('hit', 1)));
  strong.appendChild(btn('Gathering, start', () => sfx('gather', 0)));
  strong.appendChild(btn('Gathering, nearly full', () => sfx('gather', 1)));
  document.body.appendChild(root);
}
