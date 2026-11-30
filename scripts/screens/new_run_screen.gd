extends "res://scripts/screens/base_screen.gd"
## Pick origin, wand and name. (Meta unlocks are not in the prototype, so
## every wand is available.)

var origin := "muggle"
var wand := "willow_wand"
var name_edit: LineEdit
var seed_edit: LineEdit
var origin_box: HBoxContainer
var wand_grid: GridContainer
var wand_info: Label


func build() -> void:
	add_bg("res://assets/art/bg/act1.svg", 0.55)
	var sc := ScrollContainer.new()
	UI.full_rect(sc)
	sc.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	add_child(sc)
	var v := VBoxContainer.new()
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	v.add_theme_constant_override("separation", 14)
	sc.add_child(v)
	var pad := MarginContainer.new()
	v.add_child(pad)
	v.add_child(UI.label("A new first-year arrives!", 40, UI.YELLOW, 10))
	v.add_child(UI.label("Choose your origin", 28, Color.WHITE, 8))
	origin_box = HBoxContainer.new()
	origin_box.alignment = BoxContainer.ALIGNMENT_CENTER
	origin_box.add_theme_constant_override("separation", 20)
	v.add_child(origin_box)
	_build_origins()
	v.add_child(UI.label("Choose your wand", 28, Color.WHITE, 8))
	wand_grid = GridContainer.new()
	wand_grid.columns = 5
	wand_grid.add_theme_constant_override("h_separation", 10)
	wand_grid.add_theme_constant_override("v_separation", 10)
	var wc := CenterContainer.new()
	wc.add_child(wand_grid)
	v.add_child(wc)
	var wp := UI.panel(UI.PAPER)
	wp.custom_minimum_size = Vector2(660, 90)
	wand_info = UI.text_block("", 22)
	wp.add_child(wand_info)
	var wpc := CenterContainer.new()
	wpc.add_child(wp)
	v.add_child(wpc)
	_build_wands()
	var form := VBoxContainer.new()
	form.add_theme_constant_override("separation", 8)
	var fc := CenterContainer.new()
	fc.add_child(form)
	v.add_child(fc)
	name_edit = LineEdit.new()
	name_edit.placeholder_text = "Your name"
	name_edit.text = "Pip"
	name_edit.custom_minimum_size = Vector2(500, 60)
	form.add_child(name_edit)
	seed_edit = LineEdit.new()
	seed_edit.placeholder_text = "Seed (optional, same seed = same maps)"
	seed_edit.custom_minimum_size = Vector2(500, 60)
	form.add_child(seed_edit)
	var row := HBoxContainer.new()
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_theme_constant_override("separation", 20)
	row.add_child(UI.button("Back", func(): UI.goto("title"), Color("bbbbbb")))
	row.add_child(UI.button("  Start the year!  ", _start, UI.GREEN, 32))
	v.add_child(row)
	var pad2 := Control.new()
	pad2.custom_minimum_size = Vector2(0, 40)
	v.add_child(pad2)


func _build_origins() -> void:
	for c in origin_box.get_children():
		c.queue_free()
	for id in GameData.origins().keys():
		var o: Dictionary = GameData.origins()[id]
		var p := UI.panel(UI.YELLOW if id == origin else UI.PAPER, 5 if id == origin else 3)
		p.custom_minimum_size = Vector2(320, 0)
		var vb := VBoxContainer.new()
		p.add_child(vb)
		vb.add_child(UI.icon_rect(o["portrait"], 170))
		vb.add_child(UI.label(o["name"], 30, Color.WHITE, 8))
		var r = GameData.relics().get(o["relic"], {})
		var t := UI.text_block("%s\n%s\nRelic: %s - %s" % [o["stat_text"], o["passive_text"], r.get("name", ""), r.get("text", "")], 17)
		t.custom_minimum_size = Vector2(290, 0)
		vb.add_child(t)
		var oid: String = id
		var cb := func(ev):
			if ev is InputEventMouseButton and ev.pressed:
				origin = oid
				_build_origins()
		p.gui_input.connect(cb)
		origin_box.add_child(p)


func _build_wands() -> void:
	for c in wand_grid.get_children():
		c.queue_free()
	for w in GameData.wands().values():
		var wid: String = w["id"]
		var p := UI.panel(UI.YELLOW if wid == wand else Color("3a2a55"), 4 if wid == wand else 2, 10)
		p.custom_minimum_size = Vector2(118, 118)
		p.add_child(UI.icon_rect(w["art"], 96))
		var cb := func(ev):
			if ev is InputEventMouseButton and ev.pressed:
				wand = wid
				_build_wands()
		p.gui_input.connect(cb)
		wand_grid.add_child(p)
	var wd: Dictionary = GameData.wands()[wand]
	wand_info.text = "%s (%s)\n%s  Best with: %s" % [wd["name"], wd["look"], wd["text"], wd["best_with"]]


func _start() -> void:
	Run.new_run(origin, wand, name_edit.text.strip_edges(), seed_edit.text.strip_edges())
	UI.goto("map")
