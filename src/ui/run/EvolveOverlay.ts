// Shows the evolutions earned in the last fight or event (design doc 6): a
// short glow as each card moves up a stage, and the stage 3 choice as two
// cards side by side.

import { Container, Graphics } from 'pixi.js';
import gsap from 'gsap';
import { cardDef } from '../../game/data';
import { chooseBranch, evoSteps, type RunState } from '../../game/run';
import { CARD_H, CARD_W } from '../CardView';
import { burst, flashAt, wait } from '../fx';
import { C, bodyText, headText } from '../theme';
import { Btn, RunScreen, cardSprite, kill } from './kit';
import { onBack } from '../back';

const STAGE_WORD = ['', 'stage 1', 'stage 2', 'stage 3', 'stage 4'];

function previous(id: string): string {
  const [base, tag] = id.split('@');
  const n = Number(tag[0]);
  if (n <= 2) return base;
  if (n === 3) return `${base}@2`;
  return `${base}@3${tag[1] ?? 'a'}`;
}

/** True if there is anything to show. */
export function hasEvolutions(run: RunState): boolean {
  return !!(run.evoNew?.length || run.evoChoice?.length);
}

/** Plays every pending evolution, then resolves. `onChange` saves the run. */
export async function showEvolutions(s: RunScreen, run: RunState, onChange: () => void): Promise<void> {
  if (!hasEvolutions(run)) return;
  const { W, H, ext } = s;
  const layer = new Container();
  layer.eventMode = 'static';
  layer.addChild(new Graphics().rect(-ext - 2, 0, W + ext * 2 + 4, H).fill({ color: 0x05030a, alpha: 0.9 }));
  s.overlay.addChild(layer);
  gsap.from(layer, { alpha: 0, duration: 0.25 });
  // a choice between two paths: back does nothing here
  onBack(layer, () => undefined);
  const page = new Container();
  layer.addChild(page);
  const clear = (): void => {
    for (const ch of page.removeChildren()) kill(ch as Container);
  };
  const mid = { x: W / 2, y: H * 0.45 };
  const sc = Math.min((W - 130) / CARD_W, (H * 0.42) / CARD_H);
  const button = (label: string): Promise<void> =>
    new Promise((res) => {
      const b = new Btn(label, 200, 50, () => res(), 'green');
      b.position.set(W / 2, H - 60);
      page.addChild(b);
      gsap.from(b, { alpha: 0, duration: 0.25 });
    });

  // simple stage ups first (stage 2, and stage 4 on a chosen branch)
  while (run.evoNew?.length) {
    const id = run.evoNew[0];
    run.evoNew = run.evoNew.slice(1);
    onChange();
    const def = cardDef(id);
    if (!def) continue;
    clear();
    const head = headText('Spell evolved!', 42);
    head.position.set(W / 2, mid.y - (CARD_H * sc) / 2 - 40);
    page.addChild(head);
    const before = cardSprite(previous(id), sc);
    before.position.copyFrom(mid);
    page.addChild(before);
    await wait(0.35);
    await new Promise<void>((res) => gsap.to(before.scale, { x: 0.01, duration: 0.2, ease: 'power2.in', onComplete: res }));
    kill(before);
    flashAt(page, mid.x, mid.y, 0xfff0b8, 4);
    burst(page, mid.x, mid.y, C.gold, 24, 200, 0.24);
    const after = cardSprite(id, sc);
    after.position.copyFrom(mid);
    after.scale.set(0.01, sc);
    page.addChild(after);
    await new Promise<void>((res) => gsap.to(after.scale, { x: sc, duration: 0.3, ease: 'back.out(2)', onComplete: res }));
    const baseId = id.split('@')[0];
    const steps = evoSteps(baseId, run);
    const stage = def.evo?.stage ?? 2;
    const used = run.uses?.[baseId] ?? 0;
    const next = !steps || stage >= 4 ? '' : used >= steps[stage - 1] ? ' It is ready to evolve again: choose its path next.' : ` Next stage at ${steps[stage - 1]} uses.`;
    const sub = bodyText(
      `${def.name.replace(/ [IV]+$/, '')} reached ${STAGE_WORD[stage]} after ${used} uses.${next}`,
      17,
      C.text,
      { align: 'center', wordWrap: true, wordWrapWidth: W - 60 },
    );
    sub.anchor.set(0.5, 0);
    sub.position.set(W / 2, mid.y + (CARD_H * sc) / 2 + 16);
    page.addChild(sub);
    await button('Nice!');
  }

  // the stage 3 choice: Power or Flow
  while (run.evoChoice?.length) {
    const base = run.evoChoice[0];
    clear();
    const name = cardDef(base).name;
    const head = headText(`${name} evolves`, 38);
    head.position.set(W / 2, s.top + 70);
    if (head.width > W - 30) head.scale.set((W - 30) / head.width);
    page.addChild(head);
    const sub = bodyText('Choose one. The other path is closed for this run.', 17, C.textDim, { align: 'center' });
    sub.anchor.set(0.5, 0);
    sub.position.set(W / 2, s.top + 98);
    page.addChild(sub);
    const csc = Math.min((W - 48) / 2 / CARD_W, (H * 0.5) / CARD_H);
    const picked = await new Promise<'a' | 'b'>((res) => {
      (['a', 'b'] as const).forEach((b, i) => {
        const v = cardSprite(`${base}@3${b}`, csc);
        const x = W / 2 + (i ? 1 : -1) * ((CARD_W * csc) / 2 + 8);
        v.position.set(x, H * 0.48);
        page.addChild(v);
        gsap.from(v, { alpha: 0, y: v.y + 30, duration: 0.3, delay: i * 0.1 });
        const tag = headText(b === 'a' ? 'Power' : 'Flow', 26, { fill: b === 'a' ? 0xff9a6a : 0x7ad8ff });
        tag.position.set(x, H * 0.48 + (CARD_H * csc) / 2 + 22);
        const why = bodyText(b === 'a' ? 'Bigger numbers' : 'Cheaper or faster', 14, C.textDim);
        why.anchor.set(0.5, 0);
        why.position.set(x, tag.y + 16);
        page.addChild(tag, why);
        v.eventMode = 'static';
        v.cursor = 'pointer';
        v.on('pointertap', () => res(b));
      });
    });
    chooseBranch(run, base, picked);
    // the stage 3 card was just chosen on screen, so it needs no second reveal
    run.evoNew = (run.evoNew ?? []).filter((x) => x !== `${base}@3${picked}`);
    onChange();
    clear();
    const chosen = cardSprite(`${base}@3${picked}`, sc);
    chosen.position.copyFrom(mid);
    page.addChild(chosen);
    flashAt(page, mid.x, mid.y, 0xfff0b8, 4);
    burst(page, mid.x, mid.y, picked === 'a' ? 0xff9a6a : 0x7ad8ff, 24, 200, 0.24);
    gsap.from(chosen.scale, { x: sc * 1.2, y: sc * 1.2, duration: 0.35, ease: 'back.out(2)' });
    await wait(0.9);
    // a stage 4 that came straight after the choice
    while (run.evoNew?.length) {
      const id = run.evoNew[0];
      run.evoNew = run.evoNew.slice(1);
      onChange();
      clear();
      const v = cardSprite(id, sc);
      v.position.copyFrom(mid);
      page.addChild(v);
      const h2 = headText('And again: stage 4!', 38);
      h2.position.set(W / 2, mid.y - (CARD_H * sc) / 2 - 40);
      page.addChild(h2);
      flashAt(page, mid.x, mid.y, 0xfff0b8, 4);
      await button('Nice!');
    }
  }
  await new Promise<void>((res) => gsap.to(layer, { alpha: 0, duration: 0.2, onComplete: res }));
  kill(layer);
}
