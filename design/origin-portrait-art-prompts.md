# Peak Magic: new origin portrait and relic art prompts

Prompts for the 6 new origins (18 portraits) and their 6 starting relics. Until a painting exists the game draws a coloured placeholder with the portrait's initials, so nothing breaks while you generate.

## How to use

1. Use the same style anchor as the first 6 portraits (for example `player_muggle_1`). Midjourney: `--sref <anchor URL>`. ChatGPT / Gemini: upload it and add "Match the art style, line work, lighting and framing of the attached image exactly."
2. Paste the **STYLE** block, then the portrait line, then the glow line.
3. Square 1:1, 1024 px or larger. Head centered with margin on every side (it is cropped to a circle). No text, no frame.
4. Save as the filename shown and drop it in the project folder **`PLAYER ART/`** (or straight into `src/art/players/` as `.webp`).

## STYLE (paste before every portrait)

> Dark fantasy mobile card game art that fuses modern Marvel-style comic inking with painterly dark fantasy illustration. Bold black ink outlines, cross-hatching and solid spot blacks, painted cel shading, high contrast, rich but slightly muted colors, warm rim light from the upper left, subtle grungy paper texture, expressive stylized cartoon proportions. Cozy and whimsical but dark, never gory. Head-and-shoulders bust of one young wizard student (about 15), three-quarter view turned toward the viewer's right, head centered with margin on every side. Soft dark painted vignette background with the glow color behind the head, no scenery. No UI, no text, no letters, no frame, no border, no logo.

Midjourney: `--ar 1:1 --v 7 --style raw --s 200 --no text, letters, watermark, logo, ui, frame, border, 3d render, gore`

## Portraits

### Stormborn: Born on the sky-cliffs where lightning strikes twice a day.

**Vela Skyhook** `player_stormborn_1.png`  
*Kite-runner of the cliff villages. She was struck by lightning at age six and her hair never laid flat again.*
> A wiry girl with wild white-streaked hair standing on end from static, brass flying goggles pushed up on her forehead, faint kite-string scars across her hands, storm-grey robes with tiny spark burns. Glow behind the head: electric violet and pale yellow.

**Oren Bolt** `player_stormborn_2.png`  
*Son of a lighthouse keeper who stores lightning in glass jars to light the coast. He brought one jar to school.*
> A dark-skinned boy with close-cropped hair, a yellow oilskin raincoat over storm-grey robes, holding up a small glass jar with a crackling bolt of lightning inside that lights his face from below. Glow behind the head: electric violet and pale yellow.

**Pip Thunderwhistle** `player_stormborn_3.png`  
*Smallest bell-ringer of the Storm Temple. Can whistle a thunderclap and is not allowed to.*
> A small round-faced kid with messy dark hair, cheeks puffed mid-whistle, a braided bell-rope worn as a belt, little blue sparks crackling around the ears. Glow behind the head: electric violet and pale yellow.

### Tideborn: Raised in a drowned harbor town where houses stand on shells.

**Marisol Reef** `player_tideborn_1.png`  
*Pearl-diver's daughter who can hold her breath for four minutes. She learned magic to talk to the coral.*
> A girl with damp dark curls, a single pearl earring, a pauldron made from a big scallop shell on her robes, a few droplets of water on her cheeks. Glow behind the head: deep teal and sea green.

**Bram Barnacle** `player_tideborn_2.png`  
*Built like a sea wall. The harbor kids say waves turn around when they see him.*
> A broad-shouldered freckled boy with sandy hair, a thick cable-knit fisherman sweater under his robes, a coil of rope over one shoulder, calm steady eyes. Glow behind the head: deep teal and sea green.

**Nell Shellwright** `player_tideborn_3.png`  
*Grew up inside a giant whelk shell her grandmother enchanted into a house.*
> A girl with short choppy hair held by a spiral seashell hairpin, a wand crusted with tiny barnacles in her hand, warm sunset light on one side of her face. Glow behind the head: deep teal and sea green.

### Emberkin: Descended from the smith-clans who once bargained with dragons.

**Kael Ashforge** `player_emberkin_1.png`  
*Apprentice blacksmith whose hammer swings left little scorch marks. He came to school to learn why.*
> A boy with a soot-smudged face and short dark hair, a scorched leather apron over his robes, eyes with a faint orange glow, a few forge sparks drifting past. Glow behind the head: ember orange and deep red.

**Saffi Cinder** `player_emberkin_2.png`  
*Raised by her great-aunt, who keeps a dragon tooth on the mantel and stories she won't finish.*
> A girl with long copper braids, a dragon-tooth pendant on a leather cord, a thin curl of smoke rising from her fingertips. Glow behind the head: ember orange and deep red.

**Tamsin Coalbrook** `player_emberkin_3.png`  
*Nobody in the family has been cold for nine generations. Tamsin has never owned a scarf.*
> A cheerful kid with rolled-up sleeves and rosy cheeks, a soft heat shimmer around their shoulders, a small miner's lantern hooked to their belt. Glow behind the head: ember orange and deep red.

### Gravewatch: Raised by the lantern-keepers of an old cemetery, among polite ghosts.

**Edda Hollow** `player_gravewatch_1.png`  
*Fell asleep on a grave at age five and woke up able to see the dead. They taught her to read.*
> A pale girl with a sharp black bob, holding up an old iron lantern, two faint translucent blue ghost hands resting on her shoulders, gentle unafraid expression. Glow behind the head: ghostly pale green and cold blue.

**Silas Morrow** `player_gravewatch_2.png`  
*The gravedigger's son. Ghosts tip him in old coins to keep their headstones clean.*
> A lanky boy with untidy black hair, a small shovel over his shoulder, a string of mismatched old coins around his neck, dusty dark robes. Glow behind the head: ghostly pale green and cold blue.

**Wren Lantern** `player_gravewatch_3.png`  
*Was declared dead for three minutes as a baby. Has been very calm ever since.*
> A serene kid with silver-grey eyes and soft ash-blond hair, candle-wax drips on their robes, a small pale moth resting on their shoulder. Glow behind the head: ghostly pale green and cold blue.

### Runewright: From a guild of rune-carvers: magic is a craft, not a birthright.

**Ivo Chiselhand** `player_runewright_1.png`  
*Carved his first working rune at nine and set the guild hall's curtains on fire. Promoted anyway.*
> A boy with brass work goggles around his neck, a carving chisel tucked behind his ear, holding up a small stone rune glowing with carved light. Glow behind the head: warm amber lamplight.

**Mira Etchwell** `player_runewright_2.png`  
*Fourth daughter of a rune-carving family. The guild ignored her, so she taught herself from their scraps.*
> A girl with ink-stained fingers and a messy bun stuck through with a pencil, a leather tool belt of tiny chisels across her robes, a rune sketchbook under her arm. Glow behind the head: warm amber lamplight.

**Toma Gristle** `player_runewright_3.png`  
*The old guild master's grandkid. Can tell a rune's mood by tapping it.*
> A stocky kid with a brass magnifying monocle over one eye, faint glowing rune marks on their knuckles, stone dust on their sleeves. Glow behind the head: warm amber lamplight.

### Starfallen: Found as a baby in a meteor crater and raised by observatory monks.

**Lyra Quill** `player_starfallen_1.png`  
*The monks named her after the constellation that went missing the night she landed.*
> A dark-skinned girl with tight curls and freckles that glow softly like stars, a leather telescope strap across her chest, wonder in her eyes. Glow behind the head: deep indigo with tiny silver stars.

**Cassius Dimm** `player_starfallen_2.png`  
*Glows faintly in the dark, which makes him terrible at hide-and-seek and great at night reading.*
> A boy with faintly luminous pale skin and neat dark hair, simple oval wire spectacles, a rolled star chart in his hand. Glow behind the head: deep indigo with tiny silver stars.

**Nova Pell** `player_starfallen_3.png`  
*Still keeps a tiny piece of the meteor she arrived in. It hums when danger is near.*
> A kid with silver-streaked black hair, a rough crater-stone pendant glowing violet at their collar, calm knowing smile. Glow behind the head: deep indigo with tiny silver stars.

## Starting relics

Same style as the existing relic icons: one object, centered, dark vignette, no text. Save as `relic_<id>.png` in **`RELIC ART/`**.

**Thunder Jar** `relic_thunder_jar.png`
> A small corked glass jar with a crackling lightning bolt trapped inside. Soft electric violet glow behind it, dark vignette, comic inking, no text.

**Drowned Bell** `relic_drowned_bell.png`
> A small barnacle-crusted brass ship bell with seaweed on its rope. Soft sea teal glow behind it, dark vignette, comic inking, no text.

**Ember Satchel** `relic_ember_satchel.png`
> A scorched leather satchel spilling glowing coals and a red pepper. Soft ember orange glow behind it, dark vignette, comic inking, no text.

**Keeper's Lantern** `relic_keepers_lantern.png`
> An old iron graveyard lantern with a pale green ghost flame. Soft ghostly green glow behind it, dark vignette, comic inking, no text.

**Apprentice's Chisel** `relic_apprentice_chisel.png`
> A worn steel carving chisel with a wooden handle, its tip glowing with a rune. Soft amber glow behind it, dark vignette, comic inking, no text.

**Comet Shard** `relic_comet_shard.png`
> A jagged dark meteorite shard with silver veins and a tiny comet tail of light. Soft indigo and silver glow behind it, dark vignette, comic inking, no text.
