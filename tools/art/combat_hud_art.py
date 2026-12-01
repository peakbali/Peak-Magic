"""Combat HUD pieces in the Dawncaster-style layout, drawn from code.

Writes into public/art:
  portrait.svg        placeholder wizard bust (square, the game masks it to a circle).
                      Replace with real portrait art of the same name later.
  ring_portrait.svg   bronze + teal ring that frames the portrait (transparent centre)
  btn_end_turn.svg    the same ring around a teal disc with a gold hourglass
  btn_gear.svg        round dark settings button with a gold cog
  hp_shield.svg       small iron shield that holds the player's HP number
  hp_crest.svg        the enemy HP centrepiece: iron shield, horned skull crest, skull pauldrons
  mana_medallion.svg  bronze medallion with a blue gem (mana number drawn by the game)
  pile_draw.svg       green card tile (draw pile count)
  pile_discard.svg    dark red card tile (discard pile count)
  dashboard.svg       carved dark-wood panel along the bottom, 780x220 (2x of 390x110 logical)

Run: python3 tools/art/combat_hud_art.py
"""
import math

from common import INK, grain, lin, rad, star, svg, write

BRONZE = [(0, "#8a6a48"), (0.45, "#4a3424"), (1, "#1c120c")]
TEAL = [(0, "#9af0d8"), (0.5, "#3cb89a"), (1, "#14604e")]


# ------------------------------------------------------------------ portrait
def portrait():
    defs = (rad("pbg", [(0, "#4ad0d0"), (0.5, "#146a7a"), (1, "#04141c")], 0.5, 0.4, 0.7)
            + lin("hat", [(0, "#3a2a7a"), (1, "#120a30")], 0, 0, 1, 0)
            + lin("cloak", [(0, "#2a1e5a"), (1, "#0a0820")])
            + rad("face", [(0, "#c08a6a"), (1, "#3a2018")], 0.5, 0.2, 0.8)
            + rad("eyeG", [(0, "#8affff", 0.9), (1, "#00e0ff", 0)])
            + grain("g", 0.14, 1.0, 4))
    b = ('<rect width="300" height="300" fill="url(#pbg)"/>'
         f'<path d="M30,300 Q50,210 150,200 Q250,210 270,300Z" fill="url(#cloak)" stroke="{INK}" stroke-width="7"/>'
         f'<path d="M110,206 L150,262 L190,206" fill="#c22a2a" stroke="{INK}" stroke-width="6"/>'
         f'<path d="M124,220 L150,256 L176,220" fill="none" stroke="#e0b25a" stroke-width="5"/>'
         f'<path d="M104,140 Q104,214 150,222 Q196,214 196,140 Z" fill="url(#face)" stroke="{INK}" stroke-width="7"/>'
         f'<path d="M104,140 Q150,178 196,140 L196,170 Q150,190 104,170Z" fill="#000" opacity="0.55"/>'
         '<circle cx="130" cy="166" r="18" fill="url(#eyeG)"/><circle cx="170" cy="166" r="18" fill="url(#eyeG)"/>'
         '<path d="M120,166 Q130,158 140,166 Q130,170 120,166Z" fill="#dfffff"/><path d="M160,166 Q170,158 180,166 Q170,170 160,166Z" fill="#dfffff"/>'
         f'<path d="M138,198 Q150,204 162,198" stroke="{INK}" stroke-width="4" fill="none"/>'
         f'<path d="M60,150 Q150,120 240,150 Q150,170 60,150Z" fill="#1a1240" stroke="{INK}" stroke-width="7"/>'
         f'<path d="M100,146 Q120,80 150,40 Q176,20 214,30 Q186,44 182,70 Q190,110 200,146 Q150,132 100,146Z" fill="url(#hat)" stroke="{INK}" stroke-width="7"/>'
         f'<path d="M104,134 Q150,120 198,134 L200,146 Q150,132 102,146Z" fill="#e0b25a" stroke="{INK}" stroke-width="4"/>'
         f'<path d="{star(160, 100, 14, 5, 5)}" fill="#fff0b0" stroke="{INK}" stroke-width="3"/>')
    write("portrait.svg", svg(300, 300, f'<g filter="url(#g)">{b}</g>', defs))


# ------------------------------------------------------------------ rings and round buttons
def _ring(inner=""):
    """Thick dark-bronze ring with a bright teal inner ring. Centre (r < 108) is left to `inner`."""
    defs = lin("bz", BRONZE) + lin("tl", TEAL) + lin("hi", [(0, "#fff", 0.35), (0.5, "#fff", 0), (1, "#000", 0.3)])
    ring = (f'<path d="M150,4 A146,146 0 1 1 149.9,4 Z M150,40 A110,110 0 1 0 150.1,40 Z" fill-rule="evenodd" fill="url(#bz)" stroke="{INK}" stroke-width="6"/>'
            f'<circle cx="150" cy="150" r="136" fill="none" stroke="#a8865c" stroke-width="2" opacity="0.55"/>'
            f'<circle cx="150" cy="150" r="118" fill="none" stroke="{INK}" stroke-width="22"/>'
            f'<circle cx="150" cy="150" r="118" fill="none" stroke="url(#tl)" stroke-width="15"/>'
            f'<circle cx="150" cy="150" r="118" fill="none" stroke="url(#hi)" stroke-width="15"/>'
            f'<circle cx="150" cy="150" r="109" fill="none" stroke="{INK}" stroke-width="4"/>')
    return defs, inner + ring


def ring_portrait():
    defs, b = _ring()
    write("ring_portrait.svg", svg(300, 300, b, defs))


def end_turn_button():
    defs, b = _ring(
        '<circle cx="150" cy="150" r="112" fill="url(#disc)"/>'
        # flat gold hourglass, the way the reference draws it: bars, two wedges, a waist
        '<g fill="none" stroke="#120a07" stroke-width="16" stroke-linejoin="round" stroke-linecap="round">'
        '<path d="M98,82 L202,82 M98,218 L202,218 M110,92 L190,92 L150,148 Z M150,152 L190,208 L110,208 Z"/></g>'
        '<g stroke="url(#gd)" stroke-width="9" stroke-linejoin="round" stroke-linecap="round">'
        '<path d="M98,82 L202,82 M98,218 L202,218" fill="none"/>'
        '<path d="M110,92 L190,92 L150,148 Z" fill="url(#gd)"/>'
        '<path d="M150,152 L190,208 L110,208 Z" fill="none"/></g>'
        '<path d="M134,186 L166,186 L176,202 L124,202Z" fill="url(#gd)"/>'
    )
    defs += rad("disc", [(0, "#2c7a66"), (0.7, "#0f3c32"), (1, "#06201a")], 0.5, 0.4, 0.7)
    defs += lin("gd", [(0, "#fff0b8"), (0.5, "#e0b25a"), (1, "#9a6a28")])
    write("btn_end_turn.svg", svg(300, 300, f'<g filter="url(#g)">{b}</g>', defs + grain("g", 0.12, 1.0, 5)))


def gear_button():
    defs = lin("rim", [(0, "#4a3a2c"), (1, "#120c08")]) + rad("bd", [(0, "#2a201a"), (1, "#0c0806")]) + lin("gd", [(0, "#fff0b8"), (0.5, "#e0b25a"), (1, "#9a6a28")])
    teeth = star(50, 50, 27, 20, 8, -math.pi / 2)
    b = (f'<circle cx="50" cy="50" r="46" fill="url(#rim)" stroke="{INK}" stroke-width="4"/>'
         f'<circle cx="50" cy="50" r="38" fill="url(#bd)" stroke="#000" stroke-width="2"/>'
         f'<path d="{teeth}" fill="url(#gd)" stroke="{INK}" stroke-width="3" stroke-linejoin="round"/>'
         f'<circle cx="50" cy="50" r="10" fill="#1a120c" stroke="{INK}" stroke-width="3"/>')
    write("btn_gear.svg", svg(100, 100, b, defs))


# ------------------------------------------------------------------ shields and tiles
def hp_shield():
    defs = lin("iron", [(0, "#4a4644"), (0.5, "#2a2826"), (1, "#121110")]) + lin("edge", [(0, "#a8a4a0"), (1, "#4a4644")])
    d = "M50,6 L92,18 Q94,78 50,114 Q6,78 8,18 Z"
    b = (f'<path d="{d}" fill="url(#iron)" stroke="{INK}" stroke-width="6"/>'
         f'<path d="M50,14 L84,24 Q85,74 50,104 Q15,74 16,24 Z" fill="none" stroke="url(#edge)" stroke-width="3" opacity="0.8"/>'
         f'<path d="M50,14 L50,104" stroke="#000" stroke-width="2" opacity="0.25"/>')
    write("hp_shield.svg", svg(100, 120, b, defs))


def hp_crest():
    """300x260. Shield centre is at (150,150); the HP bar runs behind it at y=120."""
    defs = "".join([
        lin("iron", [(0, "#3e3a38"), (0.5, "#262422"), (1, "#121110")]),
        lin("ironL", [(0, "#5a5654"), (1, "#24221f")]),
        lin("edge", [(0, "#b8b4b0"), (1, "#4a4644")]),
        lin("bone", [(0, "#f4ead0"), (0.6, "#d6c6a0"), (1, "#8a7a5a")]),
        lin("horn", [(0, "#a07a50"), (0.5, "#6a4a2c"), (1, "#2a1a10")]),
        lin("pod", [(0, "#4a2422"), (1, "#1a0a0a")]),
        grain("g", 0.14, 1.0, 7),
    ])
    b = []
    # skull pauldrons on both sides, behind the shield
    for sx in (-1, 1):
        cx = 150 + sx * 74
        b.append(f'<g transform="translate({cx},112) scale({sx},1)">'
                 f'<path d="M-30,-14 Q-30,-40 0,-42 Q30,-40 30,-14 L26,12 Q14,30 0,30 Q-14,30 -26,12Z" fill="url(#ironL)" stroke="{INK}" stroke-width="5"/>'
                 f'<path d="M-18,-6 Q-12,-14 -4,-6 Q-10,4 -18,-6Z M18,-6 Q12,-14 4,-6 Q10,4 18,-6Z" fill="#0a0808"/>'
                 f'<path d="M-6,14 L-6,22 M0,14 L0,24 M6,14 L6,22" stroke="#0a0808" stroke-width="3"/>'
                 f'<path d="M24,-30 L44,-44 L34,-18Z" fill="url(#ironL)" stroke="{INK}" stroke-width="4" stroke-linejoin="round"/>'
                 '</g>')
    # empty sockets under the shield (decoration, like the reference's pips)
    for i, a in enumerate([-0.95, -0.48, 0, 0.48, 0.95]):
        x = 150 + math.sin(a) * 74
        y = 172 + math.cos(a) * 60
        b.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="15" fill="url(#iron)" stroke="{INK}" stroke-width="5"/>'
                 f'<circle cx="{x:.1f}" cy="{y:.1f}" r="9" fill="url(#pod)"/>')
    # the shield
    d = "M150,62 L212,76 Q216,178 150,232 Q84,178 88,76 Z"
    b.append(f'<path d="{d}" fill="url(#iron)" stroke="{INK}" stroke-width="7"/>')
    b.append(f'<path d="M150,72 L203,84 Q206,172 150,220 Q94,172 97,84 Z" fill="none" stroke="url(#edge)" stroke-width="3" opacity="0.75"/>')
    b.append(f'<path d="M150,62 L150,232 L88,76 Q92,150 150,232Z" fill="#000" opacity="0.18"/>')
    for x, y in [(100, 88), (200, 88), (150, 214)]:
        b.append(f'<circle cx="{x}" cy="{y}" r="4" fill="#8a8480" stroke="{INK}" stroke-width="2"/>')
    # horned skull crest on top
    b.append(f'<path d="M126,48 Q94,40 92,14 Q104,32 124,30 Q116,18 122,6 Q128,30 140,38Z" fill="url(#horn)" stroke="{INK}" stroke-width="5" stroke-linejoin="round"/>')
    b.append(f'<path d="M174,48 Q206,40 208,14 Q196,32 176,30 Q184,18 178,6 Q172,30 160,38Z" fill="url(#horn)" stroke="{INK}" stroke-width="5" stroke-linejoin="round"/>')
    b.append(f'<path d="M150,18 Q176,18 178,44 Q178,58 168,64 L166,76 L134,76 L132,64 Q122,58 122,44 Q124,18 150,18Z" fill="url(#bone)" stroke="{INK}" stroke-width="5"/>')
    b.append('<path d="M134,44 Q140,36 146,46 Q140,54 134,44Z M166,44 Q160,36 154,46 Q160,54 166,44Z" fill="#1a0e08"/>')
    b.append('<path d="M150,52 L146,60 L154,60Z" fill="#1a0e08"/>')
    b.append(f'<path d="M140,66 L140,76 M150,66 L150,77 M160,66 L160,76" stroke="{INK}" stroke-width="3"/>')
    write("hp_crest.svg", svg(300, 260, f'<g filter="url(#g)">{"".join(b)}</g>', defs))


def mana_medallion():
    defs = (lin("bz", [(0, "#c89a5a"), (0.5, "#7a5428"), (1, "#3a240e")])
            + rad("gem", [(0, "#d0f0ff"), (0.3, "#4a9aff"), (0.8, "#163a9a"), (1, "#061440")], 0.42, 0.34, 0.75))
    b = (f'<circle cx="60" cy="60" r="56" fill="url(#bz)" stroke="{INK}" stroke-width="5"/>'
         + "".join(f'<circle cx="{60 + math.cos(a) * 48:.1f}" cy="{60 + math.sin(a) * 48:.1f}" r="3" fill="#2a1a0a"/>'
                   for a in [k * math.pi / 6 for k in range(12)])
         + f'<circle cx="60" cy="60" r="40" fill="url(#gem)" stroke="{INK}" stroke-width="5"/>'
         f'<ellipse cx="46" cy="42" rx="14" ry="7" fill="#fff" opacity="0.45" transform="rotate(-30 46 42)"/>')
    write("mana_medallion.svg", svg(120, 120, b, defs))


def pile(name, c1, c2, seed):
    defs = lin("f", [(0, c1), (1, c2)]) + grain("g", 0.2, 1.2, seed)
    b = (f'<rect x="5" y="5" width="70" height="100" rx="6" fill="url(#f)" stroke="{INK}" stroke-width="5"/>'
         f'<rect x="11" y="11" width="58" height="88" rx="3" fill="none" stroke="#000" stroke-width="2" opacity="0.35"/>'
         f'<path d="M14,30 L26,40 L22,52 M60,70 L50,78 L54,92 M58,16 L48,26" stroke="#000" stroke-width="2" fill="none" opacity="0.3"/>')
    write(f"{name}.svg", svg(80, 110, f'<g filter="url(#g)">{b}</g>', defs))


# ------------------------------------------------------------------ dashboard
def dashboard():
    """780x220 = 390x110 logical, bottom-anchored. Lip at y=44 (logical H-88)."""
    W, H = 780, 220
    defs = "".join([
        lin("wood", [(0, "#3a281c"), (0.25, "#24170f"), (1, "#0c0705")]),
        lin("carve", [(0, "#4a3424"), (1, "#1a100a")]),
        lin("slot", [(0, "#060403"), (1, "#1a120c")]),
        lin("lip", [(0, "#7a5a3c"), (1, "#2a1a10")]),
        grain("g", 0.18, 0.8, 9),
    ])
    lip = 44
    b = []
    # short carved scrolls rising behind the two rings (kept outside the card area)
    for sx, cx in ((1, 92), (-1, W - 92)):
        b.append(f'<g transform="translate({cx},0) scale({sx},1)">'
                 f'<path d="M-70,{lip + 6} Q-80,{lip - 22} -44,{lip - 34} Q-6,{lip - 44} 22,{lip - 16} Q-4,{lip - 26} -30,{lip - 18} Q-52,{lip - 8} -50,{lip + 8}Z" '
                 f'fill="url(#carve)" stroke="{INK}" stroke-width="4"/>'
                 '</g>')
    # main panel
    b.append(f'<path d="M0,{lip} L{W},{lip} L{W},{H} L0,{H}Z" fill="url(#wood)" stroke="{INK}" stroke-width="5"/>')
    b.append(f'<rect x="0" y="{lip}" width="{W}" height="6" fill="url(#lip)"/>')
    b.append(f'<rect x="0" y="{lip + 6}" width="{W}" height="3" fill="#000" opacity="0.6"/>')
    # carved swirls along the panel
    for x in (250, 530):
        b.append(f'<path d="M{x - 40},{lip + 26} Q{x},{lip + 6} {x + 40},{lip + 26}" fill="none" stroke="#000" stroke-width="5" opacity="0.35"/>')
    # recessed centre slot (logical x 112..262, y H-50..H-10)
    sx0, sx1, sy0, sy1 = 224, 524, 120, 200
    b.append(f'<rect x="{sx0}" y="{sy0}" width="{sx1 - sx0}" height="{sy1 - sy0}" rx="12" fill="url(#slot)" stroke="#4a3424" stroke-width="4"/>')
    b.append(f'<rect x="{sx0 + 4}" y="{sy0 + 4}" width="{sx1 - sx0 - 8}" height="8" rx="4" fill="#000" opacity="0.5"/>')
    b.append(f'<path d="{star((sx0 + sx1) / 2, sy0 - 2, 8, 3, 4)}" fill="#8a6a48"/>')
    write("dashboard.svg", svg(W, H, f'<g filter="url(#g)">{"".join(b)}</g>', defs))


def main():
    portrait()
    ring_portrait()
    end_turn_button()
    gear_button()
    hp_shield()
    hp_crest()
    mana_medallion()
    pile("pile_draw", "#2f6a48", "#123a24", 11)
    pile("pile_discard", "#6a2a26", "#2a0c0a", 12)
    dashboard()


if __name__ == "__main__":
    main()
