"""Writes design/familiar-evolution-art-prompts.md and .docx (Pro + Max art for the 36 familiars).
Edit FAMS below and re-run: python3 tools/gen_familiar_evo_prompts.py"""
import os
from docx import Document
from docx.shared import Pt

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# id, name, effect (base), what the base art shows, PRO subject, MAX subject
FAMS = [
 ("teacup_dragon", "Teacup Dragon", "Apply 1 Burn each turn.",
  "small red dragon with bat wings sitting in a white teacup",
  "a young red dragon, twice the size, now too big for its teacup: it perches on the rim of a cracked ornate teapot with one claw inside, wings half open, horns grown longer, little curl of smoke from its nostrils, a few hot scorch marks on the porcelain",
  "a regal red dragon lord coiled around a huge antique silver teapot like a treasure hoard, wings fully spread, crown of swept-back horns, armoured chest scales, mouth open breathing a short tight jet of fire straight forward, a teacup hanging from its tail tip like a trophy"),
 ("mist_toad", "Mist Toad", "Every 2nd turn: apply 1 Poison.",
  "fat green toad sitting on a small white cloud",
  "a bigger, warty green toad with toxic yellow-green spots and a puffed throat sac, sitting on a thicker storm-grey cloud, a single drop of green venom on its lip",
  "a giant swamp toad king, heavy and wise, with a crown of lily pads and reeds, poison-green warts in a pattern down its back, sitting on a dark swirling cloud of green fog that hugs its body, its long tongue curled holding a dripping venom drop"),
 ("ribbon_snake", "Ribbon Snake", "Every 2nd turn: apply 1 Bleed.",
  "green snake with a silver bow tie",
  "a longer green snake with sharper diamond scale pattern, two long silver fangs, the bow now a silver ribbon wrapped twice around its neck with blade-sharp edges, coiled ready to strike",
  "a great emerald serpent rearing high in an S-curve, a hood like a cobra edged in silver, fangs like curved silver daggers, many silver ribbons trailing along its body like a duelist's sashes, red-tipped tail"),
 ("hex_newt", "Hex Newt", "Every 3rd turn: apply 1 Cursed (the enemy loses 2 max HP).",
  "purple newt with cyan curse runes on its back",
  "a larger purple newt with a frilled crest along its spine, more cyan curse runes branded across its back and tail, a tiny rune circle floating against its front claw",
  "a mythic purple salamander sorcerer with a tall frilled crest and long whip tail, its whole body covered in a cyan curse-rune tattoo pattern, standing up on its hind legs holding a small black hex stone, a ring of rune symbols drawn in the air close around its raised claw"),
 ("star_raven", "Star Raven", "Apply 1 Weak each turn.",
  "dark blue raven with starry speckled feathers",
  "a bigger dark blue raven with longer tail feathers, the star speckles now forming small constellations on its wings, a sharp silver beak tip, wings half raised",
  "a huge night-sky raven with wings fully spread showing whole constellations painted in its feathers, three long tail plumes, a silver crescent-moon crest on its head, piercing pale eyes"),
 ("ember_fox_kit", "Ember Fox Kit", "Apply 1 Exposed each turn.",
  "orange fox kit with a small burning tail tip",
  "a teenage orange fox, longer legs and sleeker body, two tails each with a small flame at the tip, sharp alert ears, sly grin",
  "a majestic adult fire fox in a proud stance with three big fluffy tails ending in flames, dark red markings around its eyes and legs, a golden collar, piercing amber eyes that look straight through armour"),
 ("frost_ferret", "Frost Ferret", "Apply 2 Frail each turn.",
  "white ferret standing up",
  "a longer white ferret with icy pale blue stripes, frost crystals on its whiskers and paw tips, a small icicle collar",
  "a sleek snow-white ermine queen with a long flowing tail tipped in ice, a delicate crown of icicles, frost-patterned fur, standing tall on a chunk of blue ice, breath visible as a small frosty puff"),
 ("thunder_hare", "Thunder Hare", "Every 4th turn: Stun the enemy (it skips its next move).",
  "grey hare sitting with long ears",
  "a bigger, more athletic grey hare with zigzag lightning-bolt shaped ears and a lightning-shaped blaze of white fur on its chest, powerful back legs, small sparks touching its ear tips",
  "a giant storm hare mid-leap in a powerful pose, storm-grey fur with bright yellow lightning stripes, huge jagged lightning ears, a short crackling bolt running between its ears, thunder-cloud tuft of fur on its tail"),
 ("static_eel", "Static Eel", "Every 2nd turn: apply 1 Paralyze.",
  "small blue eel inside a corked glass jar",
  "a longer blue eel bursting half out of a cracked glass jar, with yellow electric stripes along its body and tiny sparks touching its fins",
  "a great blue thunder eel free of its jar, coiled in the air in a spiral, glass shards of the old jar stuck in its back like armour, bright yellow lightning stripes, crackling fins and a frilled electric mane"),
 ("pebble_golem", "Pebble Golem", "Gain 1 Block each turn.",
  "tiny rock golem with a moss hat and glowing yellow eyes",
  "a taller rock golem built from bigger stones, a thicker moss cloak over its shoulders, one arm ending in a flat stone slab like a small shield",
  "a massive boulder guardian with a broad chest, moss and small ferns growing on its shoulders like a mantle, a huge round stone tower shield on one arm, carved rune lines on its stones, glowing yellow eyes"),
 ("prickle_hedgehog", "Prickle Hedgehog", "Gain 1 Armor each turn. Armor stays, so it builds up.",
  "round hedgehog with dark spines",
  "a bigger hedgehog whose spines are now shiny iron spikes, a small iron plate on its forehead",
  "a heavy armoured war-hedgehog, spines turned into long polished steel blades fanning out like a crown, riveted iron plates on its back and paws like knight armour"),
 ("lantern_moth", "Lantern Moth", "Heal 1 each turn.",
  "fuzzy moth with a round glowing lantern body",
  "a bigger moth with wider patterned wings in gold and dusk blue, its body now a brass-framed lantern with a warm light inside, feathery antennae",
  "a great guardian moth with huge ornate wings patterned like stained-glass windows, its body a tall ornate brass lantern with a warm light inside, a small healing leaf held in its front legs"),
 ("glowcap_sprite", "Glowcap Sprite", "Every 2nd turn: gain 2 Mend (heal 2, then 1).",
  "small sprite with a big brown mushroom cap with glowing spots and a leaf body",
  "an older mushroom sprite with a wider spotted cap, a small mushroom growing on its shoulder, holding a twig staff with a tiny mushroom on top",
  "an ancient mushroom elder with a huge layered cap like a roof, long moss beard, a staff of twisted root crowned with a glowing mushroom, small mushrooms sprouting along its arms"),
 ("shell_turtle", "Shell Turtle", "Every 2nd turn: Keep Block (your Block stays into your next turn).",
  "turtle with a shell made of blue crystals",
  "a bigger turtle whose crystal shell has grown into taller clusters of blue crystal, crystal plates on its front legs",
  "a giant fortress turtle carrying a whole blue crystal citadel on its back like towers, thick crystal armour on its head and legs, calm wise eyes"),
 ("mirror_magpie", "Mirror Magpie", "Gain 2 Mirror each turn (hit back for 2 once if you are hit).",
  "black and white magpie holding a small hand mirror",
  "a bigger magpie with long iridescent tail feathers, holding a larger ornate oval mirror in one foot, small mirror shards worked into its wing feathers",
  "a grand magpie knight with a tall tail, wings edged in silver mirror-like feathers, holding up a big polished round mirror shield in front of its chest, a silver head crest"),
 ("mist_kitten", "Mist Kitten", "Every 4th turn: Phantom Step (the enemy's next attack misses).",
  "grey kitten whose edges fade into wisps",
  "a young grey cat, leaner, its tail and paws fading into smoke, one faint see-through after-image of itself just behind it",
  "a tall ghost-grey phantom cat with very long tail made of mist, its body half see-through, two faint after-images trailing behind it as if it just stepped aside, calm pale eyes"),
 ("phoenix_chick", "Phoenix Chick", "Once per fight: the first time you would drop to 0 HP, heal to 3 instead.",
  "fluffy red-orange chick with a little flame crest",
  "a young phoenix, bigger, with real red and gold wing feathers, a longer flame crest and two long tail feathers ending in small flames",
  "a full-grown phoenix with spread wings of red and gold, a tall flame crest like a crown, long trailing tail feathers, standing on a small pile of ash it rose from"),
 ("dust_bunny", "Dust Bunny", "Each turn: remove 1 stack of a debuff from you (Stun and Web first).",
  "fluffy grey bunny",
  "a bigger fluffier grey bunny with a tiny feather duster held in its paws and a bit of cobweb stuck on one ear",
  "a large proud grey rabbit housekeeper with a tidy apron, a broom over its shoulder and a feather duster in its other paw, very clean shiny fur, a ball of torn cobweb at its feet"),
 ("griffin_chick", "Griffin Chick", "Gain 1 Fury each turn (+1.5 damage on your attacks this turn).",
  "fluffy gold griffin chick with tiny wings and a lion tail",
  "a young golden griffin, bigger, real eagle wings half spread, sharp beak, lion body with a tufted tail, screeching",
  "a majestic adult griffin rearing up, huge golden eagle wings fully spread, white feathered head, a lion's muscular body and paws, sharp talons raised, fierce eyes"),
 ("lion_cub", "Lion Cub", "Every 3rd turn: gain 1 Power (lasts the fight).",
  "lion cub with a red mane, mid-roar",
  "a young lion with a fuller red mane, bigger paws, one paw raised in a strong stance, roaring",
  "a mighty red-maned lion king with a huge flowing mane, a golden circlet on its brow, powerful muscular body, roaring with head high"),
 ("shield_beetle", "Shield Beetle", "Every 3rd turn: gain 1 Focus (lasts the fight).",
  "brown beetle whose shell looks like a round bronze shield",
  "a bigger beetle whose shell is a larger bronze shield with a rune engraved at its centre, a short horn on its head",
  "a huge rhinoceros beetle warlord with a long curved horn, its shell two great bronze tower shields with engraved rune bands, bronze armour plates on its legs"),
 ("rage_imp", "Rage Imp", "Every 4th turn: Wrath (your attacks deal double damage this turn).",
  "small red imp with horns and bat wings, stamping its feet",
  "a bigger red imp with longer curved horns, clenched fists, angry snarl, bigger bat wings, a spiked tail",
  "a hulking red demon brute with huge curled horns, broad shoulders, wings spread, both fists raised, veins on its arms, spiked tail, howling with rage"),
 ("hummingbird", "Hummingbird", "Your first card each turn: +1 damage if it attacks, else gain 1 Block.",
  "emerald hummingbird with wings spread and long beak",
  "a bigger emerald hummingbird with a ruby throat and long forked tail feathers, beak sharp like a needle",
  "a royal hummingbird with a crest of emerald plumes, long ribbon tail feathers, wings blurred with speed, its long beak like a fencing rapier"),
 ("badger_pup", "Badger Pup", "Gain 1 Bond each turn (the Hearth Spirit stays with you).",
  "round black, white and brown badger pup sitting in a green and gold striped scarf",
  "a bigger young badger standing up on its hind legs, the same green and gold striped scarf now long and blowing back, a small leather satchel across its chest, sturdy claws, a loyal determined look, one paw raised as if calling a friend",
  "a big broad badger guardian of the hearth standing tall, wearing a long green and gold striped hooded cloak with the hood down, a sturdy wooden staff with a small hanging lantern in one paw, thick silver-tipped fur on its shoulders, warm kind eyes, a small carved hearth-stone charm on a cord around its neck"),
 ("grove_fawn", "Grove Fawn", "While the Hearth Spirit is with you, it always has Hearthfire and Ancient Grove.",
  "spotted brown fawn with small branching antlers",
  "a young deer with longer legs and fewer spots, its antlers grown into branching twigs with fresh green leaves and one small hanging acorn, a garland of ivy around its neck",
  "a majestic forest stag with huge antlers like an ancient tree, covered in leaves, moss and small white flowers, ivy draped along its back, a few small mushrooms at its hooves, its white spots arranged like dappled sunlight, calm noble gaze"),
 ("ink_owlet", "Ink Owlet", "Foresight 2 each turn.",
  "brown horned owl with ink-stained feathers holding a quill, ink pot at its feet",
  "a bigger horned owl with round brass spectacles, holding a long quill in one talon and an unrolled scroll in the other, more ink stains on its wingtips, ink pot at its feet",
  "a grand scholar owl with tall ear tufts and a short scholar's capelet, round brass spectacles, wings holding a big open spellbook, a quill tucked behind one ear tuft, a stack of books and two ink pots at its feet, wise all-seeing eyes"),
 ("dream_sloth", "Dream Sloth", "Every 2nd turn: draw 1 extra card next turn.",
  "brown sloth sleeping while hanging from a golden crescent moon",
  "a bigger sloth in a striped blue nightcap hanging from a larger golden crescent moon, a small pillow tucked under one arm, eyes half open, a playing card held loosely in one claw",
  "a huge dreamy sloth king draped over a big golden crescent moon, wearing a long dark blue robe with small stars on it and a nightcap with a little star at the tip, a fan of three cards held lazily in one long claw, peaceful smile"),
 ("mana_wisp", "Mana Wisp", "Every 3rd turn: gain 1 extra mana next turn. Overflow counts 1 more mana.",
  "floating blue flame spirit with a happy face",
  "a bigger blue flame spirit with two little flame arms, a small faceted blue mana crystal floating inside its chest, a taller flame tip, happy cheeky face",
  "a tall blue flame elemental with strong flame arms and a flame tail, a big faceted blue mana crystal set in its chest, a crown-shaped flame on its head, two small blue crystals orbiting close to its shoulders, confident grin"),
 ("echo_bat", "Echo Bat", "Every 4th turn: your next spell this turn plays twice.",
  "dark purple-brown bat with huge ears, standing on its wing claws",
  "a bigger dark purple-brown bat with even larger ears, ring lines like sound waves patterned on its wing membranes, mouth open mid-squeak",
  "a large bat sage with enormous ears, wings fully spread with sound-wave ring patterns, two faint see-through copies of its head just beside it as an echo, small silver rings in its ears"),
 ("moon_tortoise", "Moon Tortoise", "Each turn: gain 1 Block for each card you kept in hand from last turn (max 3).",
  "old tortoise with a crescent moon carved on its dark shell",
  "a bigger tortoise whose shell shows a full moon and a few stars carved in gold, a small brass hourglass strapped to its back, patient eyes",
  "a giant ancient moon tortoise, its high-domed shell carved with all the moon phases in gold around the rim, a stone hourglass mounted on top like a tower, a long white beard, very slow and calm"),
 ("bounce_frog", "Bounce Frog", "Every 3rd turn: the next spell you play this turn comes back to your hand.",
  "springy green frog mid-hop",
  "a bigger green frog mid-hop with long coiled legs, darker green stripes, a small wooden boomerang held in one hand",
  "a big acrobat frog leaping high with very long spring legs, a ruffled performer's collar, juggling a boomerang and a playing card that loop back to its hands"),
 ("shadow_cat", "Shadow Cat", "Once per turn, when one of your cards Vanishes, deal 2 damage.",
  "black cat with yellow eyes and a smoky tail",
  "a bigger sleek black cat, its tail and paws trailing into black smoke, sharper yellow eyes, claws out, back arched",
  "a large shadow panther made of living darkness, piercing yellow eyes, a very long smoky tail, its edges melting into black smoke, long claws out, prowling low"),
 ("firefly_swarm", "Firefly Swarm", "Each turn: add a Firefly to your hand (0 mana, deal 1 damage, gone after this turn).",
  "corked glass jar full of fireflies with a wire handle",
  "a bigger lantern-shaped glass jar with a brass lid, more fireflies inside and three cute fireflies sitting on the lid and handle",
  "a large ornate brass and glass firefly lantern, a big queen firefly with a tiny crown sitting proudly on top, many fireflies clinging to the frame, the door of the lantern open with two fireflies flying out close to it"),
 ("crumb_mouse", "Crumb Mouse", "Each turn: Vanish 1 Jinx from your hand and gain 2 Block.",
  "brown mouse nibbling a torn paper note",
  "a bigger brown mouse holding a half-eaten torn paper slip in one paw and a round biscuit like a small shield in the other, crumbs on its whiskers",
  "a brave brown mouse knight wearing a thimble helmet, a big round biscuit shield, a sewing needle as a sword, standing on a pile of shredded paper slips, proud whiskers"),
 ("blood_bat", "Blood Bat", "Your first Ritual spell each turn costs 1 less HP.",
  "small dark red bat with wings spread and a round belly",
  "a bigger dark red bat with a drop-shaped belly, longer fangs, wing membranes veined dark crimson, hanging upside down from a small branch",
  "a large crimson bat lord with a high stiff collar like a cape, ruby eyes, a drop-shaped red gem set in its chest, wings spread wide, a tiny silver ritual dagger held in one wing claw"),
 ("scrappy_mongoose", "Scrappy Mongoose", "Each turn you are at or below half HP: gain 3 Block.",
  "brown mongoose with bandages, fists raised",
  "a bigger mongoose with more bandages, boxing hand-wraps, a small sticking plaster on its nose, a fighting stance with fists up",
  "a veteran mongoose champion with a scarred face and one torn ear, bandaged arms, a champion's belt around its waist, a round wooden buckler on one arm, standing in a strong guard, unbreakable grin"),
]

STYLE = ("Dark fantasy mobile card game art, modern Marvel-style comic inking with painterly shading. Bold black outlines, "
 "cross-hatching, solid spot blacks, cel shading, high contrast, slightly muted rich colors, warm rim light from the upper left, "
 "expressive cartoon proportions, strong silhouette that reads at small size. A single creature, full body from head to feet "
 "including tail and wings, nothing cropped, standing or hovering at the bottom centre of the image, three-quarter view, facing "
 "the same way as the reference image. Isolated cut-out sticker style with a thick clean dark outline around the whole silhouette. "
 "Background: one flat solid pure magenta color (#FF00FF) filling the whole image edge to edge, no gradient, no vignette, no glow, "
 "no cast shadow, no ground, no scenery, no border, no circle. Do not use magenta or pink anywhere on the creature. Any magic "
 "effect is small and touches the body: no floating particles, no embers, no sparkles, no glow aura. No UI, no text, no letters, "
 "no card frame, no icons.")

PRO_LEAD = ("PRO evolution of the creature in the reference image: the SAME creature grown up one stage. Keep its species, face, "
 "eye color, main colors and markings so it is instantly recognizable, but make it older, stronger and more detailed, filling "
 "about 75% of the frame, still charming. ")
MAX_LEAD = ("MAX evolution (final form) of the creature in the reference image: the SAME creature at its grandest, regal mythic "
 "form. Keep its species, face, eye color, main colors and markings so it is instantly recognizable, but make it big, proud and "
 "powerful, with the most detail, filling about 90% of the frame, impressive rather than cute. ")

HOW = [
 "Each prompt is one image, square 1:1, same cut-out rules as the Base art: one creature, full body, flat solid magenta background (#FF00FF) that we key out on import, then the 3 px dark outline gets added like the Base set.",
 "**Always upload the Base painting as the reference image** (it is in the project folder `FAMILIAR ART/` and in the repo at `src/art/familiars/familiar_<id>.webp`). Then paste the prompt. The lead tells the AI to evolve that exact creature, so the three stages read as one family.",
 "  - ChatGPT / Gemini: upload the Base image, paste the prompt, and add \"Match the reference image's art style exactly.\"",
 "  - Midjourney: add `--ar 1:1 --v 7 --style raw --s 200 --cref <base image URL> --sref <base image URL>`.",
 "Tip: make the PRO first, then upload Base + PRO together when making the MAX, so the line of three stays consistent.",
 "Check each image: same species and colors as the Base, whole body in frame (feet, tail, wings, horns, antlers not cut off), clean dark outline, pure flat magenta behind it with no shadow or scenery, no magenta on the creature, no floating sparks or embers, no text.",
 "Name the files `familiar_<id>_pro.png` and `familiar_<id>_max.png` (ids are listed below) and drop them in a new project folder **`FAMILIAR EVOLUTION ART/`**, then ask for an import.",
]

PREFACE = ("Every familiar keeps its current painting as its **BASE** form and gets two new paintings: **PRO evolution** and "
 "**MAX evolution**, so 36 x 2 = 72 images. Each stage visibly grows the same creature: PRO is bigger, older and better equipped; "
 "MAX is the grand, regal, mythic final form. The new details hint at what the familiar does in battle (the effect is shown in "
 "brackets for reference; it is not part of the prompt).")


def build():
    md = ["# Peak Magic: familiar evolution art prompts (PRO + MAX, 72 images)", "", PREFACE, "", "## How to use", ""]
    for i, h in enumerate(HOW):
        md.append("   " + h.strip() if h.startswith("  -") else f"{sum(1 for x in HOW[:i+1] if not x.startswith('  -'))}. {h}")
    md += ["", "## The 36 familiars", ""]
    for n, (fid, name, eff, base, pro, mx) in enumerate(FAMS, 1):
        md += [f"### {n}. {name}", "", f"Effect: {eff}  ", f"Base art: {base} (`familiar_{fid}.webp`)", "",
               f"**PRO** `familiar_{fid}_pro.png`", "", f"> {PRO_LEAD}Subject: {pro}. {STYLE}", "",
               f"**MAX** `familiar_{fid}_max.png`", "", f"> {MAX_LEAD}Subject: {mx}. {STYLE}", ""]
    out = os.path.join(ROOT, "design", "familiar-evolution-art-prompts.md")
    open(out, "w").write("\n".join(md))

    doc = Document()
    st = doc.styles["Normal"]; st.font.name = "Calibri"; st.font.size = Pt(10.5)
    doc.add_heading("Peak Magic: familiar evolution art prompts (PRO + MAX, 72 images)", 0)
    doc.add_paragraph(PREFACE.replace("**", ""))
    doc.add_heading("How to use", 1)
    for h in HOW:
        t = h.replace("**", "").replace("`", "")
        doc.add_paragraph(t.strip()[2:] if t.startswith("  -") else t,
                          style="List Bullet 2" if t.startswith("  -") else "List Number")
    doc.add_heading("The 36 familiars", 1)
    for n, (fid, name, eff, base, pro, mx) in enumerate(FAMS, 1):
        doc.add_heading(f"{n}. {name}", 2)
        p = doc.add_paragraph(); r = p.add_run(f"Effect: {eff}\nBase art: {base} (familiar_{fid}.webp)"); r.italic = True
        for tag, lead, sub in (("PRO", PRO_LEAD, pro), ("MAX", MAX_LEAD, mx)):
            p = doc.add_paragraph(); r = p.add_run(f"{tag}  familiar_{fid}_{tag.lower()}.png"); r.bold = True
            doc.add_paragraph(f"{lead}Subject: {sub}. {STYLE}")
    doc.save(os.path.join(ROOT, "design", "familiar-evolution-art-prompts.docx"))


if __name__ == "__main__":
    assert len(FAMS) == 36 and len({f[0] for f in FAMS}) == 36
    build()
