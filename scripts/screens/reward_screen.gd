extends "res://scripts/screens/base_screen.gd"
## After a won fight: gold, maybe a potion, relic (elites), and pick 1 of 3
## cards (or skip).

const CardView = preload("res://scripts/ui/card_view.gd")

var kind := "combat"
var card_ids: Array = []
var card_row: HBoxContainer
var card_taken := false


func build() -> void:
	kind = args.get("kind", "combat")
	add_bg(act_bg(), 0.55)
	var cfg := GameData.cfg()
	var lines := []
	# Gold
	var g: Array = cfg["gold"].get(kind, cfg["gold"]["combat"])
	var gold: int = Run.rng.randi_range(int(g[0]), int(g[1])) + Run.mod("gold_bonus")
	Run.gain_gold(gold)
	lines.append(["res://assets/art/icons/gold.svg", "+%d gold" % gold])
	# Relic for elites
	if kind == "elite":
		var rc := Run.relic_choices("elite", 1)
		if rc.size() > 0:
			Run.add_relic(rc[0])
			var r: Dictionary = GameData.relics()[rc[0]]
			lines.append([r["art"], "Relic: %s - %s" % [r["name"], r["text"]]])
	# Potion
	if Run.rng.randi_range(1, 100) <= int(cfg["potion_drop_chance"]) or kind == "elite":
		var pid := Run.random_potion()
		if Run.add_potion(pid):
			var pd: Dictionary = GameData.potions()[pid]
			lines.append([pd["art"], "Potion: %s - %s" % [pd["name"], pd["text"]]])
	# Cards
	var count := 3
	var first_of_act := int(Run.data["rewards_this_act"]) == 0
	if first_of_act:
		count += Run.mod("first_reward_choices")
	if kind == "elite":
		count += Run.mod("elite_reward_choices")
	var rk := kind
	if args.get("reward", "") == "rare":
		card_ids = Run.card_choices("combat", count, "any", "rare")
	else:
		card_ids = Run.card_choices(rk if rk in ["combat", "elite", "boss"] else "combat", count)
	if first_of_act and Run.mod("first_reward_rare") > 0 and card_ids.size() > 0:
		var rare := Run.card_choices("combat", 1, "any", "rare")
		if rare.size() > 0 and not card_ids.has(rare[0]):
			card_ids[card_ids.size() - 1] = rare[0]
	Run.data["rewards_this_act"] = int(Run.data["rewards_this_act"]) + 1
	Run.save()

	var v := column(100, 24, 30)
	v.add_child(UI.label("Victory!", 56, UI.YELLOW, 12))
	for l in lines:
		var h := HBoxContainer.new()
		h.add_theme_constant_override("separation", 12)
		h.add_child(UI.icon_rect(l[0], 56))
		var t := UI.text_block(l[1], 24, Color.WHITE)
		t.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		h.add_child(t)
		v.add_child(h)
	v.add_child(UI.label("Choose a card to add to your deck", 28, Color.WHITE, 8))
	v.add_child(UI.label("(tap to take, hold to read)", 18, Color("dddddd"), 4))
	card_row = HBoxContainer.new()
	card_row.alignment = BoxContainer.ALIGNMENT_CENTER
	card_row.add_theme_constant_override("separation", 12)
	v.add_child(card_row)
	var sc := 1.25 if card_ids.size() <= 3 else 1.0
	for id in card_ids:
		var cv = CardView.new()
		var inst := {"id": id, "up": false, "uid": -1}
		cv.setup(inst, sc)
		cv.tapped.connect(func(): _take(id))
		cv.long_pressed.connect(func(): UI.card_tip(inst))
		card_row.add_child(cv)
	var spacer := Control.new()
	spacer.size_flags_vertical = Control.SIZE_EXPAND_FILL
	v.add_child(spacer)
	var row := HBoxContainer.new()
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_theme_constant_override("separation", 20)
	row.add_child(UI.button("Skip card", _skip, Color("bbbbbb")))
	row.add_child(UI.button("Continue", _continue, UI.GREEN, 32))
	v.add_child(row)
	add_run_bar()


func _take(id: String) -> void:
	if card_taken:
		return
	card_taken = true
	Run.add_card(id)
	UI.toast("Added %s!" % GameData.card(id)["name"])
	card_row.queue_free()
	refresh_run_bar()


func _skip() -> void:
	card_taken = true
	if is_instance_valid(card_row):
		card_row.queue_free()


func _continue() -> void:
	UI.main.after_reward(kind)
