"""Cut the AI relic icons out of their glowing tile backgrounds.

Usage:  python3 tools/art/cutout_relics.py "<RELIC ART folder>" [out_dir] [relic_id ...]
Same cutout as tools/art/cutout_materials.py; writes src/art/relics/relic_<id>.webp.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import cutout_materials as cm  # noqa: E402

# relics whose tile glow survives the first peel: glow hue (OpenCV, 0-180)
cm.PEEL_HUE.update({'bent_spoon': 15, 'chalk_stub': 20, 'echo_bell': 85, 'owl_feather_pen': 85, 'spare_quill': 15, 'sugar_quill': 15, 'stained_glass_shard': 110})
cm.PEEL_SAT.update({k: 110 for k in ('bent_spoon', 'chalk_stub', 'spare_quill', 'sugar_quill', 'echo_bell')})

cm.HOLE_SEEDS.update({'lucky_horseshoe': [(0.5, 0.4, 0.07), (0.5, 0.25, 0.05), (0.5, 0.55, 0.04)]})

# origin starting relics (2026-12-07): smooth cork / wood would be peeled as glow, so those skip the
# generic peel, peel their glow by hue, and seed the parts GrabCut drops
cm.PEEL_GRAD_FOR.update({'apprentice_chisel': 0, 'thunder_jar': 0})
cm.PEEL_HUE.update({'drowned_bell': 85, 'thunder_jar': 135})
cm.PEEL_SAT.update({'drowned_bell': 60, 'thunder_jar': 60})
cm.FG_SEEDS.update({
    'thunder_jar': [(0.55, 0.245, 0.03), (0.46, 0.197, 0.012), (0.54, 0.195, 0.012), (0.62, 0.2, 0.012)],
    'apprentice_chisel': [(0.72, 0.28, 0.035), (0.65, 0.35, 0.025), (0.78, 0.22, 0.03), (0.4, 0.62, 0.03)],
})
cm.HOLE_SEEDS.update({'apprentice_chisel': [
    (0.3, 0.3, 0.15), (0.7, 0.7, 0.15), (0.42, 0.2, 0.08), (0.2, 0.45, 0.08),
    (0.61, 0.53, 0.06), (0.43, 0.35, 0.06), (0.52, 0.62, 0.05), (0.33, 0.47, 0.05)]})

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'art', 'relics')

# Uploaded file (Gemini_Generated_Image_ prefix dropped) -> relic id, matched by looking at each image
# against design/relic-art-prompts-v6.md.
SOURCES = {
    '31kmxf31kmxf31km (1)': 'mirror_shard',
    '31kmxf31kmxf31km (2)': 'gargoyle_bookend',
    '31kmxf31kmxf31km (3)': 'potion_belt',
    '31kmxf31kmxf31km (4)': 'echo_bell',
    '31kmxf31kmxf31km (5)': 'pocket_hourglass',
    '31kmxf31kmxf31km (6)': 'fang_bracelet',
    '31kmxf31kmxf31km (7)': 'roaring_medal',
    '31kmxf31kmxf31km (8)': 'stained_glass_shard',
    '31kmxf31kmxf31km (9)': 'ever_full_inkwell',
    '31kmxf31kmxf31km': 'mana_pebble',
    'hexko9hexko9hexk (1)': 'brass_compass',
    'hexko9hexko9hexk (2)': 'old_library_card',
    'hexko9hexko9hexk (3)': 'ember_charm',
    'hexko9hexko9hexk (4)': 'badger_pin',
    'hexko9hexko9hexk (5)': 'sun_medallion',
    'hexko9hexko9hexk (6)': 'owl_feather_pen',
    'hexko9hexko9hexk (7)': 'honey_jar',
    'hexko9hexko9hexk (8)': 'toxic_thimble',
    'hexko9hexko9hexk (9)': 'snakeskin_pouch',
    'hexko9hexko9hexk': 'sealing_wax',
    'kbmz8akbmz8akbmz (1)': 'mother_oak_acorn',
    'kbmz8akbmz8akbmz (2)': 'serpent_eye',
    'kbmz8akbmz8akbmz (3)': 'cracked_crystal_ball',
    'kbmz8akbmz8akbmz (4)': 'founder_s_hourglass',
    'kbmz8akbmz8akbmz (5)': 'phoenix_egg',
    'kbmz8akbmz8akbmz (6)': 'prism_of_four_houses',
    'kbmz8akbmz8akbmz (7)': 'endless_scroll',
    'kbmz8akbmz8akbmz (8)': 'griffin_plume',
    'kbmz8akbmz8akbmz (9)': 'star_chart',
    'kbmz8akbmz8akbmz': 'clockwork_owl',
    'raf69wraf69wraf6': 'chipped_teacup',
    'wos746wos746wos7 (1)': 'lucky_acorn',
    'wos746wos746wos7 (2)': 'inkwell_of_plenty',
    'wos746wos746wos7 (3)': 'woolly_scarf',
    'wos746wos746wos7 (4)': 'bent_spoon',
    'wos746wos746wos7 (5)': 'gold_button',
    'wos746wos746wos7 (6)': 'toad_charm',
    'wos746wos746wos7 (7)': 'soft_slippers',
    'wos746wos746wos7 (8)': 'chalk_stub',
    'wos746wos746wos7 (9)': 'sugar_quill',
    'wos746wos746wos7': 'spare_quill',
    'cfb8g5cfb8g5cfb8': 'lion_s_banner',
    'cfb8g5cfb8g5cfb8 (1)': 'burrow_stone',
    'cfb8g5cfb8g5cfb8 (2)': 'serpent_fang',
    'cfb8g5cfb8g5cfb8 (3)': 'lucky_charm',
    'cfb8g5cfb8g5cfb8 (4)': 'wing_dust_pouch',
    'cfb8g5cfb8g5cfb8 (5)': 'lucky_horseshoe',
    'cfb8g5cfb8g5cfb8 (6)': 'heirloom_ring',
    # starting relics of the 6 origins added in PR #67 (project folder "starting relic/")
    '43yra643yra643yr': 'thunder_jar',
    '43yra643yra643yr(1)': 'drowned_bell',
    '43yra643yra643yr(2)': 'ember_satchel',
    '43yra643yra643yr(3)': 'keepers_lantern',
    '43yra643yra643yr(4)': 'apprentice_chisel',
    '43yra643yra643yr(5)': 'comet_shard',
}


def main() -> None:
    src = sys.argv[1]
    out_dir = sys.argv[2] if len(sys.argv) > 2 else OUT
    only = set(sys.argv[3:])
    os.makedirs(out_dir, exist_ok=True)
    for stem, rid in SOURCES.items():
        if only and rid not in only:
            continue
        out = cm.cutout(cm.find(src, stem), rid)
        dst = os.path.join(out_dir, f'relic_{rid}.webp')
        out.save(dst, 'WEBP', quality=90, method=6, alpha_quality=90)
        print(f'{rid:24s} {os.path.getsize(dst) // 1024:4d} KB')


if __name__ == '__main__':
    main()
