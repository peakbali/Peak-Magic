"""Placeholder icons for every status and keyword, drawn as emoji in SVG.

Usage:  python3 tools/art/status_icons.py
Writes public/art/icon_<key>.svg for each key below that has no drawn icon yet
(the hand-drawn ones, like icon_weak.svg, are left alone). Swap any file for
real art of the same name later.
"""

import os

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'art')

# status or keyword id -> emoji
EMOJI = {
    # statuses
    'burn': '🔥', 'poison': '🧪', 'bleed': '🩸', 'cursed': '💀', 'frail': '🦴',
    'stun': '💫', 'paralyze': '⚡', 'focus': '🎯', 'fury': '💢',
    'next_attack': '📯', 'next_turn_attack': '⚔️', 'double_damage': '💥', 'phoenix': '🪶',
    'web': '🕸️', 'spirit_burn': '🏮', 'spirit_mend': '🌳', 'retain': '🔒', 'barricade': '🏰',
    'ember_clock': '⏰', 'draw_next': '🔮', 'discount': '🍃', 'evade': '👻',
    'battle_plan': '🗺️', 'mana_next': '💧',
    # keywords
    'jinx': '🐈‍⬛', 'vanish': '🌫️', 'ready': '✋', 'fleeting': '⌛', 'echo': '🔁',
    'rebound': '↩️', 'channel': '🌀', 'foresight': '👁️', 'ritual': '🕯️',
    'first_cast': '☝️', 'overflow': '🌊', 'brave': '🦁', 'together': '🤝', 'unstable': '⚠️',
}

SVG = (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">'
    '<text x="32" y="34" text-anchor="middle" dominant-baseline="central" font-size="46" '
    'font-family="Noto Color Emoji, Apple Color Emoji, Segoe UI Emoji, sans-serif">{e}</text></svg>'
)


def main() -> None:
    for key, e in EMOJI.items():
        p = os.path.join(OUT, f'icon_{key}.svg')
        if os.path.exists(p) and 'Emoji' not in open(p, encoding='utf-8').read():
            continue  # hand-drawn icon
        with open(p, 'w', encoding='utf-8') as f:
            f.write(SVG.format(e=e))
        print(p)


if __name__ == '__main__':
    main()
