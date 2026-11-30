extends "res://scripts/screens/base_screen.gd"
## Story events (workbook v5 section 7). Choices with a house/origin
## requirement only appear for that house/origin.

var ev: Dictionary
var v: VBoxContainer


func build() -> void:
	ev = args["event"]
	add_bg(act_bg(), 0.55)
	v = column(90, 30, 30)
	var art := TextureRect.new()
	art.texture = GameData.tex(ev.get("art", ""))
	art.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	art.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	art.custom_minimum_size = Vector2(0, 380)
	v.add_child(art)
	var title := UI.label(ev["name"], 36, UI.YELLOW, 10)
	title.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	v.add_child(title)
	var p := UI.panel(UI.PAPER)
	p.add_child(UI.text_block(ev["text"], 26))
	v.add_child(p)
	for ch in ev["choices"]:
		var req: Dictionary = ch.get("requires", {})
		var tag := ""
		if req.has("origin"):
			if Run.data["origin"] != req["origin"]:
				continue
			tag = "[%s] " % GameData.origins()[req["origin"]]["name"]
		if req.has("house"):
			if Run.data.get("house", "") != req["house"]:
				continue
			tag = "[%s] " % GameData.houses()[req["house"]]["name"]
		var choice: Dictionary = ch
		var b := UI.button("%s%s\n» %s" % [tag, ch["text"], ch["result"]], func(): _pick(choice), UI.YELLOW, 22)
		b.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		b.custom_minimum_size = Vector2(0, 96)
		v.add_child(b)
	if ev.get("placeholder", false):
		v.add_child(UI.label("(prototype placeholder event)", 16, Color("bbbbbb"), 4))
	add_run_bar()


func _pick(ch: Dictionary) -> void:
	for c in v.get_children():
		if c is Button:
			c.disabled = true
	var fight := {}
	for op in ch["ops"]:
		if op["op"] == "fight":
			fight = op
			continue
		await run_event_op(op)
	Run.save()
	refresh_run_bar()
	if not fight.is_empty():
		Run.data["flags"]["last_enemy"] = ""
		UI.goto("combat", {"enemy": fight["enemy"], "kind": "combat", "reward": fight.get("reward", "")})
		return
	if int(Run.data["hp"]) <= 0:
		UI.goto("end", {"won": false})
		return
	await UI.choose(ev["name"], ch["result"], ["Continue"])
	UI.goto("map")


## Shared by events and lessons.
static func run_event_op(op: Dictionary) -> void:
	match op["op"]:
		"heal":
			Run.heal(int(op["amount"]))
		"lose_hp":
			Run.data["hp"] = max(1, int(Run.data["hp"]) - int(op["amount"]))
		"gold":
			Run.gain_gold(int(op["amount"]))
		"max_hp":
			Run.data["max_hp"] = int(Run.data["max_hp"]) + int(op["amount"])
			Run.data["hp"] = clamp(int(Run.data["hp"]) + max(0, int(op["amount"])), 1, int(Run.data["max_hp"]))
		"card", "add_card":
			Run.add_card(op["id"])
			UI.toast("Gained %s" % GameData.card(op["id"]).get("name", "a card"))
		"card_random":
			var ids := Run.card_choices("combat", 1, op.get("house", "any"), op.get("rarity", ""))
			if ids.size() > 0:
				Run.add_card(ids[0])
				UI.toast("Gained %s" % GameData.card(ids[0])["name"])
		"card_choice":
			var ids2 := Run.card_choices("combat", int(op.get("count", 3)), op.get("house", "any"), op.get("rarity", ""))
			await pick_card_to_add(ids2, "Choose a card")
		"mythic_choice":
			await pick_card_to_add(Run.mythic_choices(3), "Choose a forbidden Mythic card")
		"potion":
			var pid := Run.random_potion()
			if Run.add_potion(pid):
				UI.toast("Gained %s" % GameData.potions()[pid]["name"])
			else:
				UI.toast("Potion slots full!", UI.RED)
		"upgrade_choose":
			var ups := Run.upgradable()
			if ups.size() > 0:
				var pick: Array = await UI.pick_cards(ups, 1, "Choose a card to upgrade")
				if pick.size() > 0:
					Run.upgrade_card(int(ups[pick[0]]["uid"]))
		"upgrade_random":
			var ups2 := Run.upgradable()
			for i in int(op.get("amount", 1)):
				if ups2.is_empty():
					break
				var c = Run.pick(ups2)
				ups2.erase(c)
				c["up"] = true
			UI.toast("Cards upgraded!")
		"remove_choose":
			var deck: Array = Run.data["deck"].duplicate()
			if deck.size() > 1:
				var pick2: Array = await UI.pick_cards(deck, 1, "Choose a card to remove", "pick", true)
				if pick2.size() > 0:
					Run.remove_card(int(deck[pick2[0]]["uid"]))
		"familiar_choice":
			var ids3 := Run.familiar_choices(int(op.get("count", 3)))
			var names := []
			for id in ids3:
				var f: Dictionary = GameData.familiars()[id]
				names.append("%s: %s" % [f["name"], f["text"]])
			var cur: Dictionary = Run.data.get("familiar", {})
			var body := "Your familiar can be summoned in fights (2 mana, then rests 3 turns)."
			if cur.has("id"):
				body += "\nThis replaces %s." % GameData.familiars()[cur["id"]]["name"]
			var r := await UI.choose("Choose a familiar", body, names, "Keep what I have" if cur.has("id") else "No thanks")
			if r >= 0:
				Run.data["familiar"] = {"id": ids3[r], "evolved": false}


static func pick_card_to_add(ids: Array, title: String) -> void:
	if ids.is_empty():
		return
	var insts := []
	for id in ids:
		insts.append({"id": id, "up": false, "uid": -1})
	var pick: Array = await UI.pick_cards(insts, 1, title, "pick", true)
	if pick.size() > 0:
		Run.add_card(ids[pick[0]])
