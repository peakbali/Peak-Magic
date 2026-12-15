// Story test page (?story in the URL): a list of the Hollow Door and Corrupted
// scenes, each one a button that plays it. Nothing is saved: main.ts plays the
// scenes on a throwaway run that is never stored.

import { C, headText } from '../theme';
import { Btn, type Ctx } from './kit';
import { PageScreen, ScrollBox } from './widgets';

export interface StoryTestEntry {
  key: string;
  label: string;
  /** Group heading shown above the first entry of a group. */
  group: string;
}

/** Every scene the test page offers, in story order. Keys are the ?story= values. */
export const STORY_TESTS: StoryTestEntry[] = [
  { key: 'hint_first', label: 'First win hint', group: 'Normal wins (Portal hints)' },
  { key: 'hint_75', label: 'Door at 75%', group: 'Normal wins (Portal hints)' },
  { key: 'hint_50', label: 'Door at 50%', group: 'Normal wins (Portal hints)' },
  { key: 'hint_25', label: 'Door at 25%', group: 'Normal wins (Portal hints)' },
  { key: 'hint_10', label: 'Door at 10%', group: 'Normal wins (Portal hints)' },
  { key: 'strike', label: 'Breaking blow screen', group: 'The Door breaks' },
  { key: 'door_break', label: 'Door breaks (story)', group: 'The Door breaks' },
  { key: 'corrupted_intro', label: 'Corrupted intro', group: 'Corrupted run' },
  { key: 'corrupted_year1', label: 'Year 1 opening', group: 'Corrupted run' },
  { key: 'corrupted_year2', label: 'Year 2 opening', group: 'Corrupted run' },
  { key: 'corrupted_year3', label: 'Year 3 opening', group: 'Corrupted run' },
  { key: 'corrupted_monologues', label: 'Elite + boss lines', group: 'Corrupted run' },
  { key: 'finale_before', label: 'Before Dreaming Cleverdore', group: 'Corrupted finale' },
  { key: 'finale_after', label: 'After Dreaming Cleverdore', group: 'Corrupted finale' },
  { key: 'choice', label: 'Seal or Wake choice', group: 'Corrupted finale' },
  { key: 'end_seal', label: 'Ending: Seal', group: 'Corrupted finale' },
  { key: 'end_wake', label: 'Ending: Let him wake', group: 'Corrupted finale' },
  { key: 'end_dawn', label: 'Dawn (shared ending)', group: 'Corrupted finale' },
  { key: 'all', label: 'Play everything in order', group: 'All' },
];

export class StoryTestScene extends PageScreen {
  constructor(ctx: Ctx, bg: string[], onPick: (key: string) => void, onExit: () => void) {
    super(ctx, bg, onExit, 0.55);
    const y0 = this.header('Story test');
    const w = Math.min(420, this.W - 60);
    const box = new ScrollBox(w, this.H - y0 - 30);
    box.position.set((this.W - w) / 2, y0 + 14);
    this.body.addChild(box);
    let y = 4;
    let group = '';
    for (const e of STORY_TESTS) {
      if (e.group !== group) {
        group = e.group;
        const t = headText(group, 20, { fill: C.gold });
        t.position.set(w / 2, y + 18);
        box.inner.addChild(t);
        y += 40;
      }
      const b = new Btn(e.label, w - 20, 52, () => {
        if (!box.dragged()) onPick(e.key);
      }, e.key === 'all' ? 'gold' : 'dark');
      b.position.set(w / 2, y + 26);
      box.inner.addChild(b);
      y += 60;
    }
    box.setContentHeight(y + 20);
  }
}
