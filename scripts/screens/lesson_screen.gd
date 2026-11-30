extends "res://scripts/screens/base_screen.gd"
## Lesson: Act 1 = neutral lesson (choose 1 of 3 neutral uncommon/rare cards,
## get 1 neutral relic). Acts 2-3 = house lesson (choose 1 of 3 house cards,
## get the house relic).


func build() -> void:
	add_bg("res://assets/art/bg/lesson.svg", 0.35)
	var act := int(Run.data["act"])
	var house: String = Run.data.get("house", "")
	var house_lesson := act >= 2 and house != ""
	var v := column(110, 30, 30)
	var teacher := "Professor of General Magic"
	if house_lesson:
		teacher = GameData.houses()[house]["head"].split(":")[0]
	v.add_child(UI.label("Lesson", 52, UI.YELLOW, 12))
	var tl := UI.label(teacher, 26, Color.WHITE, 6)
	tl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	v.add_child(tl)
	# relic
	var rid := ""
	if house_lesson:
		var hr: String = GameData.cfg()["house_relics"][house]
		if not Run.data["relics"].has(hr):
			rid = hr
		else:
			var hrc := Run.relic_choices("elite", 1)
			rid = hrc[0] if hrc.size() > 0 else ""
	else:
		var cands := []
		for r in GameData.relics().values():
			if r["pool"] == "elite" and r["link"] == "any" and not Run.data["relics"].has(r["id"]):
				cands.append(r["id"])
		rid = Run.pick(cands) if cands.size() > 0 else ""
	if rid != "":
		Run.add_relic(rid)
		var r: Dictionary = GameData.relics()[rid]
		var p := UI.panel(UI.PAPER)
		var h := HBoxContainer.new()
		h.add_child(UI.icon_rect(r["art"], 90))
		var t := UI.text_block("You learned a trick!\n%s: %s" % [r["name"], r["text"]], 22)
		t.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		h.add_child(t)
		p.add_child(h)
		v.add_child(p)
	var ids := []
	if house_lesson:
		ids = Run.card_choices("combat", 3, house, "uncommon")
		var rare := Run.card_choices("combat", 1, house, "rare")
		if rare.size() > 0 and not ids.has(rare[0]):
			ids[ids.size() - 1] = rare[0]
	else:
		ids = Run.card_choices("combat", 2, "neutral", "uncommon")
		var rare2 := Run.card_choices("combat", 1, "neutral", "rare")
		ids.append_array(rare2)
	Run.save()
	var spacer := Control.new()
	spacer.size_flags_vertical = Control.SIZE_EXPAND_FILL
	v.add_child(spacer)
	v.add_child(UI.button("Choose your lesson card", func(): _choose(ids), UI.YELLOW, 30))
	v.add_child(UI.button("Leave", func(): UI.main.after_reward("lesson"), Color("bbbbbb")))
	add_run_bar()


func _choose(ids: Array) -> void:
	var EventScreen = load("res://scripts/screens/event_screen.gd")
	await EventScreen.pick_card_to_add(ids, "Choose a lesson card")
	Run.save()
	UI.main.after_reward("lesson")
