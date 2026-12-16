// Short familiar effect lines (Khen 2026-12-16): no explanations in brackets,
// the status/keyword icon explains itself when tapped ("Apply 2 [Cursed]").

/** The data text with its "(...)" explanations and explainer sentences taken out. */
export function familiarShort(text: string): string {
  return tidy(
    text
      // a cap is a rule, not an explanation: "(max 3 cards)" -> ", max 3"
      .replace(/\s*\(max (\d+)[^)]*\)/g, ', max $1')
      .replace(/\s*\([^)]*\)/g, '')
      .replace(/\s*Armor stays, so it builds up\./g, ''),
  );
}

/**
 * The line for one stage on a page that already says how often the familiar
 * acts (`shownEvery`): when this stage acts on that same cadence, the
 * "Every 3rd turn:" / "each turn" wording is dropped too ("Apply 2 Cursed.").
 */
export function familiarStageLine(text: string, every: number, shownEvery: number): string {
  let t = familiarShort(text);
  if (every === shownEvery && every > 0) {
    t = t.replace(/^(Every \w+ turn|Each turn):\s*/, '').replace(/ each turn(?=\.)/, '');
  }
  // one short sentence reads like a card line: no full stop after the icon
  t = tidy(t);
  return /\.\s/.test(t) ? t : t.replace(/\.$/, '');
}

function tidy(t: string): string {
  t = t.replace(/\s{2,}/g, ' ').trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}
