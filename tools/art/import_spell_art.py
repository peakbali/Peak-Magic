"""Imports the spell paintings from the project folder.

Usage: python3 tools/art/import_spell_art.py "<SPELL ART folder>" [out_dir] [only these names...]

Gemini pads many of them with a flat dark band (and a few portrait ones with
a frame), so flat rows and columns at the edges are trimmed first. Then each
is cover-cropped to the card's art window (368 x 308, CardView ART) and saved
as a 768 px wide WebP in src/art/spells/spell_<name>.webp.
"""
import os
import sys

import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'art', 'spells')
RATIO = 368 / 308
WIDTH = 768

# Uploaded file (Gemini_Generated_Image_ prefix dropped) -> spell art name, matched by
# looking at each image against design/spell-art-prompts.md.
SOURCES = {
    '1y0tu01y0tu01y0t (1)': 'ash_to_dust',
    '1y0tu01y0tu01y0t (2)': 'rain_squall',
    '1y0tu01y0tu01y0t (3)': 'healing_spring',
    '1y0tu01y0tu01y0t (4)': 'undertow',
    '1y0tu01y0tu01y0t (5)': 'mirror_pool',
    '1y0tu01y0tu01y0t (6)': 'ebb_and_flow',
    '1y0tu01y0tu01y0t (7)': 'drown',
    '1y0tu01y0tu01y0t (8)': 'dust_devil',
    '1y0tu01y0tu01y0t (9)': 'crystal_shield',
    '1y0tu01y0tu01y0t': 'ember_clock',
    'a7zmwta7zmwta7zm (1)': 'radiance',
    'a7zmwta7zmwta7zm (2)': 'nightfall',
    'a7zmwta7zmwta7zm (3)': 'clarity',
    'a7zmwta7zmwta7zm (4)': 'time_stop',
    'a7zmwta7zmwta7zm (5)': 'fire_whirl',
    'a7zmwta7zmwta7zm (6)': 'oblivion',
    'a7zmwta7zmwta7zm (7)': 'sunflare',
    'a7zmwta7zmwta7zm (8)': 'black_flame',
    'a7zmwta7zmwta7zm (9)': 'focused_flare',
    'a7zmwta7zmwta7zm': 'gale',
    # 'f4ccv1f4ccv1f4cc': golden sigil in a swirl, matches no prompt; not used
    'sccfiasccfiasccf (1)': 'whisperwind',
    'sccfiasccfiasccf (2)': 'pollen_gust',
    'sccfiasccfiasccf (3)': 'swift_thought',
    'sccfiasccfiasccf (4)': 'tailwind',
    'sccfiasccfiasccf (5)': 'vacuum',
    'sccfiasccfiasccf (6)': 'twilight',
    'sccfiasccfiasccf (7)': 'blessing',
    'sccfiasccfiasccf (8)': 'insight',
    'sccfiasccfiasccf (9)': 'dawn_again',
    'sccfiasccfiasccf': 'dawn_breeze',
    'wul0f2wul0f2wul0 (1)': 'rune_wall',
    'wul0f2wul0f2wul0 (2)': 'fossil_ward',
    'wul0f2wul0f2wul0': 'grave_grasp',
    'y0n6rdy0n6rdy0n6 (1)': 'tidal_wall',
    'y0n6rdy0n6rdy0n6 (2)': 'bedrock',
    'y0n6rdy0n6rdy0n6 (3)': 'bloom',
    'y0n6rdy0n6rdy0n6 (4)': 'steam_burst',
    'y0n6rdy0n6rdy0n6 (5)': 'magma_fist',
    'y0n6rdy0n6rdy0n6 (6)': 'phoenix_spark',
    'y0n6rdy0n6rdy0n6 (7)': 'mud_wall',
    'y0n6rdy0n6rdy0n6 (8)': 'dewfall',
    'y0n6rdy0n6rdy0n6 (9)': 'ironbark',
    'y0n6rdy0n6rdy0n6': 'inferno',
    # batch 3 (2026-12-01), in prompt order #45-#77
    'qjolcxqjolcxqjol': 'paradox',
    'qjolcxqjolcxqjol (1)': 'lionheart',
    'qjolcxqjolcxqjol (2)': 'brave_blaze',
    'qjolcxqjolcxqjol (3)': 'valiant_tide',
    'qjolcxqjolcxqjol (4)': 'shield_charge',
    'qjolcxqjolcxqjol (5)': 'battle_cry',
    'qjolcxqjolcxqjol (6)': 'righteous_strike',
    'qjolcxqjolcxqjol (7)': 'daring_feint',
    'qjolcxqjolcxqjol (8)': 'second_wind',
    'qjolcxqjolcxqjol (9)': 'battle_plan',
    'u01ylau01ylau01y': 'charge_again',
    'u01ylau01ylau01y (1)': 'reckless_smite',
    'u01ylau01ylau01y (2)': 'grand_library',
    'u01ylau01ylau01y (3)': 'starfire',
    'u01ylau01ylau01y (4)': 'frostbind',
    'u01ylau01ylau01y (5)': 'tome_wall',
    'u01ylau01ylau01y (6)': 'page_storm',
    'u01ylau01ylau01y (7)': 'revelation',
    'u01ylau01ylau01y (8)': 'doubt_charm',
    'u01ylau01ylau01y (9)': 'herbology',
    'yf5nbjyf5nbjyf5n': 'rot',
    'yf5nbjyf5nbjyf5n (1)': 'nightmare',
    'yf5nbjyf5nbjyf5n (2)': 'withering_hour',
    'yf5nbjyf5nbjyf5n (3)': 'hollow_cut',
    'yf5nbjyf5nbjyf5n (4)': 'calm_mind',
    'yf5nbjyf5nbjyf5n (5)': 'regrowth',
    'yf5nbjyf5nbjyf5n (6)': 'life_drain',
    'yf5nbjyf5nbjyf5n (7)': 'precognition',
    'yf5nbjyf5nbjyf5n (8)': 'mindbreak',
    'yw76ypyw76ypyw76': 'eureka',
    'yw76ypyw76ypyw76 (1)': 'prophecy',
    'yw76ypyw76ypyw76 (2)': 'forbidden_text',
    # batch 5 (2026-12-01, project folder "9 missing spell"), Loyalty spells #78-#84
    'yw76ypyw76ypyw76 (3)': 'loyal_bond',
    'yw76ypyw76ypyw76 (4)': 'hearthfire',
    'yw76ypyw76ypyw76 (5)': 'sett_spring',
    'yw76ypyw76ypyw76 (6)': 'burrow_down',
    'yw76ypyw76ypyw76 (7)': 'kindred_breeze',
    'yw76ypyw76ypyw76 (8)': 'warm_lantern',
    'yw76ypyw76ypyw76 (9)': 'kept_secret',
    '2je4s62je4s62je4': 'sinkhole',
    '8wmuer8wmuer8wmu': 'eclipse',
    # batch 4 (2026-12-01), house-rune spells #85-#105
    'cfmny5cfmny5cfmn': 'friendly_rivalry',
    'tos6pctos6pctos6': 'withering_curse',
    'tos6pctos6pctos6 (1)': 'leeching_bite',
    'tos6pctos6pctos6 (2)': 'silver_tongue',
    'tos6pctos6pctos6 (3)': 'borrowed_time',
    'tos6pctos6pctos6 (4)': 'soul_bargain',
    'tos6pctos6pctos6 (5)': 'scholar_knight',
    'tos6pctos6pctos6 (6)': 'shield_brothers',
    'tos6pctos6pctos6 (7)': 'glory_hound',
    'tos6pctos6pctos6 (8)': 'study_group',
    'tos6pctos6pctos6 (9)': 'cunning_plan',
    'wy9pgkwy9pgkwy9p': 'garden_friends',
    'wy9pgkwy9pgkwy9p (1)': 'kind_words',
    'wy9pgkwy9pgkwy9p (2)': 'old_friends',
    'wy9pgkwy9pgkwy9p (3)': 'unbreakable',
    'wy9pgkwy9pgkwy9p (4)': 'grand_ambition',
    'wy9pgkwy9pgkwy9p (5)': 'blood_flame',
    'wy9pgkwy9pgkwy9p (6)': 'poisoned_chalice',
    'wy9pgkwy9pgkwy9p (7)': 'shed_skin',
    'wy9pgkwy9pgkwy9p (8)': 'coil',
    'wy9pgkwy9pgkwy9p (9)': 'gilded_fang',
    # Grand Spells (uploaded as "GRAND SPELL (n).jpg"); saved as spell_<id without gs_>
    'GRAND SPELL (1)': 'sunburst',
    'GRAND SPELL (2)': 'forbidden_pact',
    'GRAND SPELL (3)': 'ancient_grove',
    'GRAND SPELL (4)': 'omniscience',
    'GRAND SPELL (5)': 'dragonheart',
    'GRAND SPELL (6)': 'nightmare_realm',
    'GRAND SPELL (7)': 'twilight_mind',
    'GRAND SPELL (8)': 'phantom_step',
    'GRAND SPELL (9)': 'haste',
    'GRAND SPELL (10)': 'graveroot',
    'GRAND SPELL (11)': 'sun_clock',
    'GRAND SPELL (12)': 'tide_of_ages',
    'GRAND SPELL (13)': 'fountain_of_youth',
    'GRAND SPELL (14)': 'great_garden',
    'GRAND SPELL (15)': 'meteor',
    'GRAND SPELL (16)': 'thunderstorm',
    # 44 new Grand Spells (PR #61; project folder "GRAND SPELL", .jpeg), matched by eye
    # against design/grand-spell-art-prompts.md
    '4h32il4h32il4h32(1)': 'conspiracy',
    '4h32il4h32il4h32(2)': 'paladins_verdict',
    '4h32il4h32il4h32(3)': 'doomsday_clock',
    '4h32il4h32il4h32(4)': 'black_sun',
    '4h32il4h32il4h32(5)': 'petrified_forest',
    '4h32il4h32il4h32(6)': 'reapers_harvest',
    '4h32il4h32il4h32': 'heroes_wall',
    '5uvu495uvu495uvu': 'lantern_keep',
    '6d190y6d190y6d19': 'night_watch',
    '6jmyej6jmyej6jmy': 'seers_warning',
    '6m9r966m9r966m9r': 'cobra_strike',
    '8d93638d93638d93(1)': 'silver_mirror',
    '8d93638d93638d93(2)': 'shatterpoint',
    '8d93638d93638d93(3)': 'monsoon',
    '8d93638d93638d93(4)': 'singularity',
    '8d93638d93638d93(5)': 'plague_wind',
    '8d93638d93638d93(6)': 'eternal_hour',
    '8d93638d93638d93(7)': 'last_stand',
    '8d93638d93638d93(8)': 'glacial_thesis',
    '8d93638d93638d93(9)': 'hearth_haven',
    '8d93638d93638d93': 'phoenix_rite',
    '9oo9qe9oo9qe9oo9': 'oracles_codex',
    '9p1lts9p1lts9p1l': 'hexfire',
    'clhljnclhljnclhl': 'starfall_thesis',
    'fojxrnfojxrnfojx': 'venom_tongue',
    'pyao8gpyao8gpyao': 'gentle_counsel',
    'rbg4rorbg4rorbg4': 'fortress_of_facts',
    't05a4ot05a4ot05a(1)': 'spirit_storm',
    't05a4ot05a4ot05a': 'blood_moon',
    'um5cu5um5cu5um5c(1)': 'bulwark_vow',
    'um5cu5um5cu5um5c(2)': 'wrath_unbound',
    'um5cu5um5cu5um5c': 'skyfall_charge',
    'vgqmr3vgqmr3vgqm': 'unbreakable_bond',
    'w3b15cw3b15cw3b1(1)': 'deluge',
    'w3b15cw3b15cw3b1(2)': 'mountains_heart',
    'w3b15cw3b15cw3b1(3)': 'tempest',
    'w3b15cw3b15cw3b1(4)': 'solar_crown',
    'w3b15cw3b15cw3b1(5)': 'dread_hollow',
    'w3b15cw3b15cw3b1(6)': 'world_seed',
    'w3b15cw3b15cw3b1(7)': 'hivemind',
    'w3b15cw3b15cw3b1(8)': 'event_horizon',
    'w3b15cw3b15cw3b1(9)': 'paragon',
    'w3b15cw3b15cw3b1': 'cataclysm',
    'y5x1oby5x1oby5x1': 'crown_of_thorns',
    # 60 newer Grand Spells (PR #251), in subfolders of "GRAND SPELL", matched by eye
    # against design/grand-spell-art-prompts-batch2.md
    '1-10. special cards/2286ee86bc8c5c25': 'heartwood_rite',
    '1-10. special cards/2286ee86bc8c5c25(1)': 'midas_hex',
    '1-10. special cards/2286ee86bc8c5c25(2)': 'perfect_recall',
    '1-10. special cards/2286ee86bc8c5c25(3)': 'call_familiar',
    '1-10. special cards/2286ee86bc8c5c25(4)': 'metamorphosis',
    '1-10. special cards/2286ee86bc8c5c25(5)': 'out_of_the_void',
    '1-10. special cards/2286ee86bc8c5c25(6)': 'living_spell',
    '1-10. special cards/2286ee86bc8c5c25(7)': 'loyal_guardian',
    '1-10. special cards/2286ee86bc8c5c25(8)': 'flash_of_genius',
    '1-10. special cards/2286ee86bc8c5c25(9)': 'fools_gold',
    'new griffindale/5b05592142d09394': 'duelists_oath',
    'new griffindale/5b05592142d09394(1)': 'red_mist',
    'new griffindale/5b05592142d09394(2)': 'opening_roar',
    'new griffindale/5b05592142d09394(3)': 'victory_lap',
    'new griffindale/5b05592142d09394(4)': 'cornered_lion',
    'new griffindale/5b05592142d09394(5)': 'war_drum',
    'new griffindale/5b05592142d09394(6)': 'gauntlet_throw',
    'new griffindale/5b05592142d09394(7)': 'golden_riposte',
    'new ravencrest/3f244ef70593feed': 'second_reading',
    'new ravencrest/3f244ef70593feed (1)': 'storm_theorem',
    'new ravencrest/3f244ef70593feed (2)': 'frozen_moment',
    'new ravencrest/3f244ef70593feed (3)': 'study_plan',
    'new ravencrest/3f244ef70593feed (4)': 'loophole',
    'new ravencrest/3f244ef70593feed (5)': 'morning_syllabus',
    'new ravencrest/3f244ef70593feed (6)': 'thesis_defense',
    'new ravencrest/3f244ef70593feed (7)': 'eclipse_chart',
    'new ravencrest/3f244ef70593feed (8)': 'living_library',
    'new huffleball/c5f6112da7237384': 'badgers_wall',
    'new huffleball/c5f6112da7237384(1)': 'campfire_story',
    'new huffleball/c5f6112da7237384(2)': 'elder_oak',
    'new huffleball/c5f6112da7237384(3)': 'brave_little_badger',
    'new huffleball/c5f6112da7237384(4)': 'stay_close',
    'new huffleball/c5f6112da7237384(5)': 'echoing_howl',
    'new huffleball/c5f6112da7237384(6)': 'old_quilt',
    'new slythewyn/3060b7e32f3c247f': 'toxic_reckoning',
    'new slythewyn/3060b7e32f3c247f (1)': 'doom_contract',
    'new slythewyn/3060b7e32f3c247f (2)': 'dirty_shortcut',
    'new slythewyn/3060b7e32f3c247f (3)': 'scapegoat',
    'new slythewyn/3060b7e32f3c247f (4)': 'stolen_crown',
    'new slythewyn/3060b7e32f3c247f (5)': 'overreach',
    'new slythewyn/3060b7e32f3c247f (6)': 'last_word',
    'new slythewyn/1': 'smoke_and_lies',
    'neutral/c8f0d9288c4e9cb5': 'brittle_bones',
    'neutral/c8f0d9288c4e9cb5 (1)': 'crumbling_keep',
    'neutral/c8f0d9288c4e9cb5 (2)': 'turned_hourglass',
    'neutral/c8f0d9288c4e9cb5 (3)': 'long_breath',
    'neutral/c8f0d9288c4e9cb5 (4)': 'final_firework',
    'neutral/c8f0d9288c4e9cb5 (5)': 'flash_flood',
    'neutral/c8f0d9288c4e9cb5 (6)': 'sunrise_bell',
    'neutral/c8f0d9288c4e9cb5 (7)': 'smoldering_fuse',
    'neutral/c8f0d9288c4e9cb5 (8)': 'hall_of_mirrors',
    'neutral/c8f0d9288c4e9cb5 (9)': 'ghost_walk',
    'neutral/c8f0d9288c4e9cb5 (10)': 'echo_chamber',
    'neutral/c8f0d9288c4e9cb5 (11)': 'boomerang_charm',
    'neutral/7a8f8709dfa6044a': 'hidden_pocket',
    'neutral/7a8f8709dfa6044a(1)': 'ashes_to_wings',
    'neutral/7a8f8709dfa6044a(2)': 'embers_rising',
    'neutral/7a8f8709dfa6044a(3)': 'stoneskin_drill',
    'neutral/7a8f8709dfa6044a(4)': 'patient_stone',
    'neutral/7a8f8709dfa6044a(5)': 'spark_swarm',
}

# Picture area to keep (fractions of the upload) before the cover crop: Gemini
# painted a caption under Second Wind, and framed two portrait paintings with
# blurred copies of themselves at the sides.
CROP = {
    'qjolcxqjolcxqjol (8)': (0.0, 0.0, 1.0, 0.8),
    'u01ylau01ylau01y (6)': (0.25, 0.0, 0.75, 1.0),
    'u01ylau01ylau01y (7)': (0.25, 0.0, 0.75, 1.0),
    # Loyal Bond came inside a thin painted frame; Kindred Breeze has a dark band on top
    'yw76ypyw76ypyw76 (3)': (0.025, 0.03, 0.975, 0.72),
    'yw76ypyw76ypyw76 (7)': (0.0, 0.115, 1.0, 0.86),
    # new Grand Spells: Gemini painted a dark caption band under most, and framed a few
    # (centre panel between blurred copies, parchment border)
    '4h32il4h32il4h32(1)': (0.0, 0.0, 1.0, 0.83),  # conspiracy
    '4h32il4h32il4h32(2)': (0.02, 0.01, 0.98, 0.81),  # paladins_verdict
    '4h32il4h32il4h32(3)': (0.0, 0.0, 1.0, 0.92),  # doomsday_clock
    '4h32il4h32il4h32(4)': (0.315, 0.0, 0.685, 0.85),  # black_sun
    '4h32il4h32il4h32(5)': (0.0, 0.0, 1.0, 0.8),  # petrified_forest
    '4h32il4h32il4h32(6)': (0.315, 0.0, 0.685, 0.77),  # reapers_harvest
    '4h32il4h32il4h32': (0.0, 0.0, 1.0, 0.83),  # heroes_wall
    '6d190y6d190y6d19': (0.0, 0.0, 1.0, 0.77),  # night_watch
    '6m9r966m9r966m9r': (0.0, 0.0, 1.0, 0.79),  # cobra_strike
    '8d93638d93638d93(1)': (0.0, 0.0, 1.0, 0.8),  # silver_mirror
    '8d93638d93638d93(2)': (0.0, 0.0, 1.0, 0.78),  # shatterpoint
    '8d93638d93638d93(3)': (0.305, 0.0, 0.685, 0.79),  # monsoon
    '8d93638d93638d93(4)': (0.03, 0.02, 0.97, 0.765),  # singularity
    '8d93638d93638d93(5)': (0.0, 0.0, 1.0, 0.73),  # plague_wind
    '8d93638d93638d93(6)': (0.0, 0.0, 1.0, 0.77),  # eternal_hour
    '8d93638d93638d93(7)': (0.0, 0.0, 1.0, 0.77),  # last_stand
    '8d93638d93638d93(8)': (0.0, 0.0, 1.0, 0.83),  # glacial_thesis
    '8d93638d93638d93(9)': (0.05, 0.0, 0.75, 0.76),  # hearth_haven
    '9oo9qe9oo9qe9oo9': (0.0, 0.0, 1.0, 0.78),  # oracles_codex
    '9p1lts9p1lts9p1l': (0.0, 0.0, 1.0, 0.8),  # hexfire
    'fojxrnfojxrnfojx': (0.0, 0.0, 1.0, 0.77),  # venom_tongue
    'pyao8gpyao8gpyao': (0.0, 0.0, 1.0, 0.78),  # gentle_counsel
    't05a4ot05a4ot05a(1)': (0.0, 0.0, 1.0, 0.77),  # spirit_storm
    't05a4ot05a4ot05a': (0.0, 0.0, 1.0, 0.81),  # blood_moon
    'um5cu5um5cu5um5c(1)': (0.0, 0.0, 1.0, 0.79),  # bulwark_vow
    'um5cu5um5cu5um5c(2)': (0.0, 0.0, 1.0, 0.79),  # wrath_unbound
    'um5cu5um5cu5um5c': (0.0, 0.0, 1.0, 0.8),  # skyfall_charge
    'vgqmr3vgqmr3vgqm': (0.305, 0.0, 0.69, 0.62),  # unbreakable_bond
    'w3b15cw3b15cw3b1(1)': (0.0, 0.0, 1.0, 0.8),  # deluge
    'w3b15cw3b15cw3b1(2)': (0.0, 0.0, 1.0, 0.77),  # mountains_heart
    'w3b15cw3b15cw3b1(3)': (0.0, 0.0, 1.0, 0.8),  # tempest
    'w3b15cw3b15cw3b1(4)': (0.045, 0.03, 0.955, 0.8),  # solar_crown
    'w3b15cw3b15cw3b1(5)': (0.035, 0.02, 0.965, 0.8),  # dread_hollow
    'w3b15cw3b15cw3b1(6)': (0.0, 0.0, 1.0, 0.75),  # world_seed
    'w3b15cw3b15cw3b1(7)': (0.015, 0.02, 0.985, 0.835),  # hivemind
    'w3b15cw3b15cw3b1(8)': (0.0, 0.0, 1.0, 0.76),  # event_horizon
    'w3b15cw3b15cw3b1(9)': (0.0, 0.0, 1.0, 0.78),  # paragon
    'w3b15cw3b15cw3b1': (0.0, 0.0, 1.0, 0.86),  # cataclysm
    'y5x1oby5x1oby5x1': (0.0, 0.0, 1.0, 0.83),  # crown_of_thorns
    'rbg4rorbg4rorbg4': (0.0, 0.0, 1.0, 0.5),  # fortress_of_facts
    # moved left, so the card's arch keeps the raven
    'new ravencrest/3f244ef70593feed (4)': (0.02, 0.0, 0.8, 1.0),  # loophole
}


def trim_flat(a: np.ndarray, flat: float = 9.0) -> tuple:
    """Box (x0, y0, x1, y1) without the flat bands at the edges."""
    g = a.mean(axis=2)
    rs, cs = g.std(axis=1), g.std(axis=0)
    y0, y1, x0, x1 = 0, g.shape[0], 0, g.shape[1]
    while y1 - y0 > 100 and rs[y1 - 1] < flat:
        y1 -= 1
    while y1 - y0 > 100 and rs[y0] < flat:
        y0 += 1
    while x1 - x0 > 100 and cs[x1 - 1] < flat:
        x1 -= 1
    while x1 - x0 > 100 and cs[x0] < flat:
        x0 += 1
    # a few px more, to lose the soft edge of the band
    m = 6
    return x0 + m, y0 + m, x1 - m, y1 - m


def convert(path: str, box=None) -> Image.Image:
    im = Image.open(path).convert('RGB')
    if box:
        W, H = im.size
        im = im.crop((int(box[0] * W), int(box[1] * H), int(box[2] * W), int(box[3] * H)))
    x0, y0, x1, y1 = trim_flat(np.asarray(im).astype(np.float32))
    w, h = x1 - x0, y1 - y0
    if w / h > RATIO:
        nw = int(h * RATIO)
        x0 += (w - nw) // 2
        w = nw
    else:
        nh = int(w / RATIO)
        y0 += int((h - nh) * 0.45)
        h = nh
    return im.crop((x0, y0, x0 + w, y0 + h)).resize((WIDTH, round(WIDTH / RATIO)), Image.LANCZOS)


def find(src: str, stem: str) -> str:
    """The uploaded file for a SOURCES key, which may start with a subfolder."""
    folder, base = os.path.split(stem)
    for name in (f'Gemini_Generated_Image_{base}', base):
        for ext in ('.jpg', '.jpeg'):
            path = os.path.join(src, folder, name + ext)
            if os.path.exists(path):
                return path
    raise FileNotFoundError(f'{stem} not in {src}')


def main() -> None:
    src = sys.argv[1]
    out_dir = sys.argv[2] if len(sys.argv) > 2 else OUT
    os.makedirs(out_dir, exist_ok=True)
    only = set(sys.argv[3:])
    for stem, name in SOURCES.items():
        if only and name not in only:
            continue
        path = find(src, stem)
        out = convert(path, CROP.get(stem))
        dst = os.path.join(out_dir, f'spell_{name}.webp')
        out.save(dst, 'WEBP', quality=80, method=6)
        print(f'{name:18s} {os.path.getsize(dst) // 1024:4d} KB')


if __name__ == '__main__':
    main()
