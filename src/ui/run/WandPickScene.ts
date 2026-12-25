// New run, step one: swipe through the wands you own and pick the one to
// carry. The sorting quiz comes next.

import { Container, Graphics } from 'pixi.js';
import gsap from 'gsap';
import { WANDS, WAND_BY_ID, meta, modeLockText, modeOpen, selectWand } from '../../game/meta';
import { richBody } from '../richText';
import { C, bodyText, headText } from '../theme';
import { Btn, SCREEN_BG, type Ctx } from './kit';
import { paintedPanel } from '../uiArt';
import { wandIcon } from './WandShop';
import { Carousel, PageScreen } from './widgets';

export class WandPickScene extends PageScreen {
  constructor(ctx: Ctx, onExit: () => void, onPick: (wand: string) => void, onStore: () => void) {
    super(ctx, SCREEN_BG.newRun, onExit, 0.35);
    const y = this.header('Choose a wand');
    const m = meta();
    const owned = WANDS.filter((w) => m.wands.includes(w.id));
    const sub = bodyText('Swipe to pick the wand you carry this run.', 16, C.textDim, { align: 'center', wordWrap: true, wordWrapWidth: this.W - 60 });
    sub.anchor.set(0.5, 0);
    sub.position.set(this.W / 2, y + 6);
    this.body.addChild(sub);

    const btnY = this.H - 48;
    const top = sub.y + sub.height + 16;
    const ch = Math.min(400, btnY - 124 - top);
    const cw = Math.min(250, ch * 0.7);
    let pick = Math.max(0, owned.findIndex((w) => w.id === m.wand));
    const name = headText(owned[pick].name, 30);
    const make = (i: number): Container => {
      const w = owned[i];
      const c = new Container();
      const frame = paintedPanel(cw, ch, 'highlight', 26);
      if (frame) {
        frame.position.set(-cw / 2, -ch / 2);
        c.addChild(frame);
      } else c.addChild(new Graphics().roundRect(-cw / 2, -ch / 2, cw, ch, 14).fill(0x1a1410).stroke({ width: 3, color: C.gold }));
      // soft glow behind the wand
      const glow = new Graphics();
      for (let k = 0; k < 14; k++) glow.circle(0, 0, 20 + k * 6).fill({ color: 0xffd880, alpha: 0.025 });
      glow.position.set(0, -ch * 0.18);
      c.addChild(glow);
      const pic = wandIcon(w, Math.min(cw * 0.66, ch * 0.42));
      pic.position.set(0, -ch * 0.18);
      c.addChild(pic);
      const t = richBody(w.text, 16, C.text, { wordWrapWidth: cw - 44, align: 'center' });
      t.pivot.x = (cw - 44) / 2;
      t.position.set(0, ch * 0.06);
      if (t.height > ch * 0.2) t.scale.set((ch * 0.2) / t.height);
      c.addChild(t);
      if (w.active) {
        const ac = richBody(`${w.active.name}: ${w.active.text}`, 14, C.goldLight, { wordWrapWidth: cw - 44, align: 'center' });
        ac.pivot.x = (cw - 44) / 2;
        ac.position.set(0, t.y + t.height + 6);
        const room = ch / 2 - 18 - ac.y;
        if (ac.height > room) ac.scale.set(Math.max(0.6, room / ac.height));
        c.addChild(ac);
      }
      return c;
    };
    const car = new Carousel(owned.length, pick, this.W, ch + 50, make, (i) => {
      pick = i;
      name.text = owned[i].name.toUpperCase();
      fitName();
    });
    car.position.set(this.W / 2, top + ch / 2);
    this.body.addChild(car);
    const fitName = (): void => {
      name.scale.set(1);
      if (name.width > this.W - 40) name.scale.set((this.W - 40) / name.width);
    };
    name.position.set(this.W / 2, top + ch + 46);
    fitName();
    this.body.addChild(name);
    const more = WANDS.length - owned.length;
    const open = modeOpen('wands');
    const hint = bodyText(more && !open ? `Wand store: ${modeLockText('wands')}` : more ? `${owned.length} owned · ${more} more in the Store` : 'You own every wand', 14, C.textDim, { fontWeight: '600', letterSpacing: 1 });
    hint.anchor.set(0.5);
    hint.position.set(this.W / 2, name.y + 28);
    this.body.addChild(hint);
    if (more && open) {
      hint.eventMode = 'static';
      hint.cursor = 'pointer';
      hint.on('pointertap', onStore);
    }
    const go = new Btn('Start run', 260, 56, () => {
      const id = owned[pick].id;
      if (WAND_BY_ID[id]) selectWand(id);
      onPick(id);
    }, 'green');
    go.position.set(this.W / 2, btnY);
    this.body.addChild(go);
    gsap.from(car, { alpha: 0, duration: 0.35 });
  }
}
