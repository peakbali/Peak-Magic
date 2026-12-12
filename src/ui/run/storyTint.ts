// Per-storyline hue for the map parchment (Khen 2026-12-12). The art and the
// node icons stay the same; only the sheet's colour shifts, so each storyline
// feels different at a glance. Tweak `strength` (0 = untouched, 1 = full hue)
// or `color` here.

export interface MapTint {
  /** Hue to lay over the parchment (keeps its light/dark detail, 'color' blend). */
  color: string;
  /** 0..1: how strongly the parchment takes that hue. */
  strength: number;
  /** 0..1: how strongly the dimmed painting behind the sheet is tinted. */
  bgStrength: number;
}

export const STORY_MAP_TINT: Record<string, MapTint> = {
  // the classic warm parchment, unchanged
  exam: { color: '#e6d4ad', strength: 0, bgStrength: 0 },
  // cool indigo-blue
  star: { color: '#3558d8', strength: 0.7, bgStrength: 0.45 },
  // richer warm gold with a touch of red
  crests: { color: '#e0902e', strength: 0.5, bgStrength: 0.35 },
  // pale green-grey
  ghosts: { color: '#93b39a', strength: 0.6, bgStrength: 0.4 },
};

/** The tint for a storyline id, or null when it leaves the map as is. */
export function mapTint(storyId: string | undefined): MapTint | null {
  const t = storyId ? STORY_MAP_TINT[storyId] : undefined;
  return t && (t.strength > 0 || t.bgStrength > 0) ? t : null;
}

/** A Pixi sprite tint (multiply) that moves white toward `color` by `k`. */
export function spriteTint(color: string, k: number): number {
  const c = parseInt(color.slice(1), 16);
  const mix = (sh: number): number => Math.round(255 + (((c >> sh) & 255) - 255) * k);
  return (mix(16) << 16) | (mix(8) << 8) | mix(0);
}
