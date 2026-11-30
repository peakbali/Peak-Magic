extends Control
## Shared helpers for every screen: background, top run bar (HP, gold,
## potions, relics, deck) and a vertical content column.

var args: Dictionary = {}
var bar: HBoxContainer


func setup(a: Dictionary) -> void:
	args = a
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	build()


func build() -> void:
	pass


func add_bg(path: String, dim := 0.35) -> void:
	var bg := TextureRect.new()
	bg.texture = GameData.tex(path)
	bg.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	bg.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	bg.mouse_filter = Control.MOUSE_FILTER_IGNORE
	UI.full_rect(bg)
	add_child(bg)
	if dim > 0:
		var d := ColorRect.new()
		d.color = Color(0, 0, 0, dim)
		d.mouse_filter = Control.MOUSE_FILTER_IGNORE
		UI.full_rect(d)
		add_child(d)


func act_bg() -> String:
	if Run.active():
		return Run.act_info().get("bg", "")
	return "res://assets/art/bg/act1.svg"


## Top bar with run info. Every icon is tappable for its description.
func add_run_bar(on_potion: Callable = Callable()) -> Control:
	var holder := PanelContainer.new()
	var sb := UI.style(Color(0.08, 0.06, 0.12, 0.92), 0, 0, UI.INK, false)
	sb.content_margin_top = 6
	sb.content_margin_bottom = 6
	holder.add_theme_stylebox_override("panel", sb)
	holder.set_anchors_preset(Control.PRESET_TOP_WIDE)
	holder.offset_bottom = 70
	add_child(holder)
	bar = HBoxContainer.new()
	bar.add_theme_constant_override("separation", 6)
	holder.add_child(bar)
	refresh_run_bar(on_potion)
	return holder


func refresh_run_bar(on_potion: Callable = Callable()) -> void:
	if bar == null or not Run.active():
		return
	for c in bar.get_children():
		c.queue_free()
	var d := Run.data
	bar.add_child(UI.tap_icon("res://assets/art/icons/hp.svg", 44, "Health", "Your HP. Reach 0 and the run ends. You fully heal after each act.", "%d" % int(d["hp"])))
	var hpl := UI.label("%d/%d" % [int(d["hp"]), int(d["max_hp"])], 20, Color("ff8080"), 6)
	bar.add_child(hpl)
	bar.add_child(UI.tap_icon("res://assets/art/icons/gold.svg", 40, "Gold", "Spend gold in the shop on cards, potions, upgrades and removals."))
	bar.add_child(UI.label(str(int(d["gold"])), 20, UI.YELLOW, 6))
	var info := Run.act_info()
	var house_txt: String = GameData.houses().get(d.get("house", ""), {}).get("name", "Unsorted")
	bar.add_child(UI.tap_icon("res://assets/art/icons/map.svg", 40, "%s: %s" % [info["name"], info["location"]],
		"Floor %d. Origin: %s. House: %s. Seed: %s" % [int(d["floor"]), GameData.origins()[d["origin"]]["name"], house_txt, d.get("seed_text", "")]))
	# potions
	var pots: Array = d["potions"]
	for i in Run.potion_slots():
		if i < pots.size():
			var pd: Dictionary = GameData.potions()[pots[i]]
			var idx: int = i
			var b := UI.icon_rect(pd["art"], 40)
			b.mouse_filter = Control.MOUSE_FILTER_STOP
			var cb := func(ev):
				if ev is InputEventMouseButton and ev.pressed:
					if on_potion.is_valid():
						on_potion.call(idx)
					else:
						UI.tip(pd["name"], pd["text"] + "\n\n(Use potions during a fight.)", pd["art"])
			b.gui_input.connect(cb)
			bar.add_child(b)
		else:
			bar.add_child(UI.tap_icon("res://assets/art/icons/potion_empty.svg", 40, "Empty potion slot", "Potions come from fights, events and the shop."))
	# deck button
	bar.add_child(UI.click_icon("res://assets/art/icons/deck.svg", 40, show_deck))
	bar.add_child(UI.label(str(d["deck"].size()), 20, Color.WHITE, 6))
	# relics (scroll)
	var sc := ScrollContainer.new()
	sc.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	sc.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	sc.custom_minimum_size = Vector2(100, 48)
	bar.add_child(sc)
	var rel := HBoxContainer.new()
	sc.add_child(rel)
	var w = GameData.wands().get(d.get("wand", ""))
	if w:
		rel.add_child(UI.tap_icon(w["art"], 42, w["name"] + " (wand)", w["text"]))
	for rid in d["relics"]:
		var r = GameData.relics().get(rid)
		if r:
			rel.add_child(UI.tap_icon(r["art"], 42, r["name"], "%s\n\n(%s relic)" % [r["text"], r["rarity"].capitalize()]))
	var fam: Dictionary = d.get("familiar", {})
	if fam.has("id"):
		var fd = GameData.familiars().get(fam["id"])
		if fd:
			rel.add_child(UI.tap_icon(fd["art"], 42, fd["name"] + (" (evolved)" if fam.get("evolved", false) else ""),
				"Familiar.\nNow: %s\nEvolved: %s" % [fd["evolved_text"] if fam.get("evolved", false) else fd["text"], fd["evolved_text"]]))


func show_deck() -> void:
	var cards: Array = Run.data["deck"].duplicate()
	cards.sort_custom(func(a, b): return str(a["id"]) < str(b["id"]))
	await UI.pick_cards(cards, 0, "Your deck (%d cards)" % cards.size(), "view", false)


func column(top := 90, side := 30, bottom := 30) -> VBoxContainer:
	var v := VBoxContainer.new()
	UI.full_rect(v)
	v.offset_top = top
	v.offset_left = side
	v.offset_right = -side
	v.offset_bottom = -bottom
	v.add_theme_constant_override("separation", 16)
	add_child(v)
	return v
