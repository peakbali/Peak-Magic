// Evolutions (design doc 6): uses earn a card the right to evolve, gold pays
// for it (config evolve_cost: Lv2 50, Lv3 75, Lv4 100). After a fight or an
// event this offers each newly ready card: the card now and what it becomes,
// side by side, with an Evolve button that shows the price and greys out when
// you can't pay. A Grand Spell also spends runes from its own recipe (config
// evolve_grand_runes: Lv2 1, Lv3 2, Lv4 3), shown as a row of rune icons with
// how many you hold. Stage 3 is the Power / Flow choice. Each copy of a card
// evolves on its own, so two ready Infernos are offered one after the other. "Later" keeps the card
// ready; the deck view offers it again any time.

import { Container, Graphics } from 'pixi.js';
import gsap from 'gsap';
import { cardDef } from '../../game/data';
import { canPayEvo, copyCount, evoAt, evoRunesOwned, evolutionsToOffer, evolve, evolvedAt, taggedAt, markEvoOffered, readyEvo, type ReadyEvo, type RunState } from '../../game/run';
import { CARD_H, CARD_W } from '../CardView';
import { burst, flashAt, wait } from '../fx';
import { C, bodyText, headText } from '../theme';
import { Btn, RunScreen, cardSprite, kill } from './kit';
import { onBack } from '../back';
import { icon } from './Spellbook';

/** "50 gold" or "50 gold + 2 runes". */
export function evoPrice(r: ReadyEvo): string {
  return r.runes ? `${r.cost} gold + ${r.runes} rune${r.runes === 1 ? '' : 's'}` : `${r.cost} gold`;
}

/** A Grand Spell's rune cost: its recipe runes with how many you hold of each. */
function runeRow(run: RunState, r: ReadyEvo): Container {
  const row = new Container();
  const gap = 64;
  r.runeIds.forEach((x, i) => {
    const have = run.runes[x] ?? 0;
    const ic = icon(`rune_${x}`, 30);
    ic.position.set(i * gap - 12, 0);
    if (!have) ic.alpha = 0.4;
    const n = headText(`x${have}`, 18, { fill: have ? 0xe8e2d4 : 0x8a8078 });
    n.anchor.set(0, 0.5);
    n.position.set(i * gap + 6, 1);
    row.addChild(ic, n);
  });
  row.pivot.x = ((r.runeIds.length - 1) * gap) / 2;
  return row;
}

/** True if there is anything to offer after this fight or event. */
export function hasEvolutions(run: RunState): boolean {
  return evolutionsToOffer(run).length > 0;
}

/**
 * Offers ready evolutions one by one, then resolves. With `only` (a deck
 * index), offers just that copy (from the deck view), whether it was offered
 * before or not.
 * `onChange` saves the run and refreshes the gold on screen.
 */
export async function showEvolutions(s: RunScreen, run: RunState, onChange: () => void, only?: number): Promise<void> {
  const next = (skipped: Set<number>): ReadyEvo | undefined => {
    if (only !== undefined) {
      const r = readyEvo(run, only);
      return r && !skipped.has(r.copy) ? r : undefined;
    }
    return evolutionsToOffer(run).find((r) => !skipped.has(r.copy));
  };
  const skipped = new Set<number>();
  if (!next(skipped)) return;
  const { W, H, ext } = s;
  const layer = new Container();
  layer.eventMode = 'static';
  layer.addChild(new Graphics().rect(-ext - 2, 0, W + ext * 2 + 4, H + s.foot).fill({ color: 0x05030a, alpha: 0.97 }));
  s.overlay.addChild(layer);
  gsap.from(layer, { alpha: 0, duration: 0.25 });
  const page = new Container();
  layer.addChild(page);
  const clear = (): void => {
    for (const ch of page.removeChildren()) kill(ch as Container);
  };
  let later: (() => void) | null = null;
  onBack(layer, () => later?.());
  const mid = { x: W / 2, y: H * 0.47 };
  const sc = Math.min((W - 130) / CARD_W, (H * 0.42) / CARD_H);
  const csc = Math.min((W - 48) / 2 / CARD_W, (H * 0.46) / CARD_H);
  const leftX = W / 2 - ((CARD_W * csc) / 2 + 8);
  const rightX = W / 2 + ((CARD_W * csc) / 2 + 8);

  for (let r = next(skipped); r; r = next(skipped)) {
    if (only === undefined) markEvoOffered(run, r);
    onChange();
    clear();
    const base = cardDef(r.id);
    const afford = canPayEvo(run, r);
    const owned = evoRunesOwned(run, r);
    const head = headText(r.stage === 3 ? `${base.name} evolves` : 'Ready to evolve!', 38);
    head.position.set(W / 2, s.top + 62);
    if (head.width > W - 30) head.scale.set((W - 30) / head.width);
    page.addChild(head);
    // with several copies, say this is one of them (each evolves on its own)
    const copies = copyCount(run, r.id);
    const which = copies > 1 ? ` This is 1 of your ${copies} ${base.name} cards; the others keep their own level.` : '';
    const sub = bodyText(
      (r.stage === 3 ? `Lv ${r.stage} costs ${evoPrice(r)}. Pick a path: the other closes for this run.` : `${base.name} can reach Lv ${r.stage} for ${evoPrice(r)}.`) + which,
      16,
      C.textDim,
      { align: 'center', wordWrap: true, wordWrapWidth: W - 50 },
    );
    sub.anchor.set(0.5, 0);
    sub.position.set(W / 2, s.top + 90);
    page.addChild(sub);
    const cardY = mid.y + 6;
    const cardBottom = cardY + (CARD_H * csc) / 2;

    // a gold line under the cards: what you have, and what's missing
    const short: string[] = [];
    if (run.gold < r.cost) short.push(`${r.cost - run.gold} gold`);
    if (owned < r.runes) short.push(`${r.runes - owned} rune${r.runes - owned === 1 ? '' : 's'}`);
    const have = r.runes ? `You have ${run.gold} gold and ${owned} matching rune${owned === 1 ? '' : 's'}` : `You have ${run.gold} gold`;
    const purse = bodyText(
      afford ? `${have}.` : `${have}: ${short.join(' and ')} short. It stays ready, evolve it from your deck later.`,
      15,
      afford ? C.gold : 0xff8a7a,
      { align: 'center', wordWrap: true, wordWrapWidth: W - 50 },
    );
    purse.anchor.set(0.5, 0);
    page.addChild(purse);

    const addRunes = (y: number): void => {
      if (!r.runes) return;
      const rr = runeRow(run, r);
      rr.position.set(W / 2, y);
      page.addChild(rr);
    };

    const choice = await new Promise<'later' | 'a' | 'b' | 'go'>((res) => {
      later = () => res('later');
      const laterBtn = new Btn('Later', r.stage === 3 ? 200 : 150, 50, () => res('later'), 'dark');
      if (r.stage === 3) {
        (['a', 'b'] as const).forEach((b, i) => {
          const x = i ? rightX : leftX;
          const v = cardSprite(taggedAt(run, r.at, `3${b}`), csc);
          v.position.set(x, cardY);
          if (!afford) v.alpha = 0.45;
          page.addChild(v);
          gsap.from(v, { alpha: 0, y: v.y + 30, duration: 0.3, delay: i * 0.1 });
          const tag = headText(b === 'a' ? 'Power' : 'Flow', 26, { fill: b === 'a' ? 0xff9a6a : 0x7ad8ff });
          tag.position.set(x, cardBottom + 22);
          const why = bodyText(b === 'a' ? 'Bigger numbers' : 'Cheaper or faster', 14, C.textDim);
          why.anchor.set(0.5, 0);
          why.position.set(x, tag.y + 16);
          page.addChild(tag, why);
          if (afford) {
            v.eventMode = 'static';
            v.cursor = 'pointer';
            v.on('pointertap', () => res(b));
          }
        });
        purse.position.set(W / 2, cardBottom + 60);
        addRunes(purse.y + purse.height + 26);
        laterBtn.position.set(W / 2, H - 60);
      } else {
        const now = cardSprite(evolvedAt(run, r.at), csc);
        now.position.set(leftX, cardY);
        const then = cardSprite(taggedAt(run, r.at, r.stage === 2 ? '2' : `4${evoAt(run, r.at)?.branch ?? 'a'}`), csc);
        then.position.set(rightX, cardY);
        if (!afford) then.alpha = 0.55;
        page.addChild(now, then);
        gsap.from(then, { alpha: 0, x: then.x - 30, duration: 0.3, delay: 0.1 });
        for (const [x, t] of [[leftX, 'Now'], [rightX, `Lv ${r.stage}`]] as const) {
          const l = headText(t, 24, { fill: x === rightX ? C.gold : 0xd8dde8 });
          l.position.set(x, cardBottom + 20);
          page.addChild(l);
        }
        purse.position.set(W / 2, cardBottom + 42);
        addRunes(purse.y + purse.height + 26);
        const go = new Btn('Evolve', 170, 54, () => res('go'), 'gold', evoPrice(r));
        go.setEnabled(afford);
        go.position.set(W / 2 + 90, H - 60);
        laterBtn.position.set(W / 2 - 90, H - 60);
        page.addChild(go);
      }
      page.addChild(laterBtn);
    });
    later = null;
    if (choice === 'later' || !evolve(run, r.at, choice === 'a' || choice === 'b' ? choice : undefined)) {
      skipped.add(r.copy);
      continue;
    }
    onChange();
    // the reveal: the new card big in the middle
    clear();
    const id = evolvedAt(run, r.at);
    const v = cardSprite(id, sc);
    v.position.copyFrom(mid);
    page.addChild(v);
    const h2 = headText(`Lv ${r.stage}!`, 42);
    h2.position.set(W / 2, mid.y - (CARD_H * sc) / 2 - 36);
    page.addChild(h2);
    flashAt(page, mid.x, mid.y, 0xfff0b8, 4);
    const hue = r.stage === 3 ? (choice === 'a' ? 0xff9a6a : 0x7ad8ff) : C.gold;
    burst(page, mid.x, mid.y, hue, 24, 200, 0.24);
    gsap.from(v.scale, { x: sc * 1.2, y: sc * 1.2, duration: 0.35, ease: 'back.out(2)' });
    const paid = bodyText(`Paid ${evoPrice(r)}. ${run.gold} gold left.`, 16, C.gold, { align: 'center' });
    paid.anchor.set(0.5, 0);
    paid.position.set(W / 2, mid.y + (CARD_H * sc) / 2 + 14);
    page.addChild(paid);
    await wait(1.1);
  }
  await new Promise<void>((res) => gsap.to(layer, { alpha: 0, duration: 0.2, onComplete: res }));
  kill(layer);
}
