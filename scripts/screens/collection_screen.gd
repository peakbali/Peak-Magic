extends "res://scripts/screens/base_screen.gd"
## Gallery of every card, relic, wand, potion, familiar and enemy (with its
## animation), so art and data can be reviewed without playing a run.

const CardView = preload("res://scripts/ui/card_view.gd")
const EnemyView = preload("res://scripts/ui/enemy_view.gd")

var content: VBoxContainer
var scroll: ScrollContainer
var show_upgraded := false
var tab := "cards"


func build() -> void:
	add_bg("res://assets/art/bg/title.svg", 0.6)
	var top := VBoxContainer.new()
	top.set_anchors_preset(Control.PRESET_TOP_WIDE)
	top.offset_top = 10
	top.offset_left = 10
	top.offset_right = -10
	add_child(top)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 6)
	top.add_child(row)
	for t in [["cards", "Cards"], ["relics", "Relics"], ["wands", "Wands"], ["potions", "Potions"], ["familiars", "Pets"], ["enemies", "Enemies"]]:
		var key: String = t[0]
		var b := UI.button(t[1], func(): _show(key), UI.YELLOW, 18)
		b.custom_minimum_size = Vector2(0, 52)
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(b)
	var row2 := HBoxContainer.new()
	row2.add_theme_constant_override("separation", 10)
	top.add_child(row2)
	row2.add_child(UI.button("Back", func(): UI.goto("title"), Color("bbbbbb"), 22))
	var up := CheckButton.new()
	up.text = "Show upgraded"
	up.add_theme_color_override("font_color", Color.WHITE)
	up.toggled.connect(_on_up)
	row2.add_child(up)
	scroll = ScrollContainer.new()
	UI.full_rect(scroll)
	scroll.offset_top = 150
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	add_child(scroll)
	content = VBoxContainer.new()
	content.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	content.add_theme_constant_override("separation", 12)
	scroll.add_child(content)
	_show("cards")


func _on_up(on: bool) -> void:
	show_upgraded = on
	_show(tab)


func _show(t: String) -> void:
	tab = t
	for c in content.get_children():
		c.queue_free()
	scroll.scroll_vertical = 0
	match t:
		"cards":
			for h in ["neutral", "griffindale", "ravencrest", "huffleball", "slytherwyn"]:
				content.add_child(UI.label(GameData.houses()[h]["name"], 32, Color(GameData.houses()[h]["color2"]), 8))
				var grid := GridContainer.new()
				grid.columns = 4
				grid.add_theme_constant_override("h_separation", 10)
				grid.add_theme_constant_override("v_separation", 10)
				var cc := CenterContainer.new()
				cc.add_child(grid)
				content.add_child(cc)
				for c in GameData.cards().values():
					if c["house"] != h:
						continue
					var inst := {"id": c["id"], "up": show_upgraded, "uid": -1}
					var cv = CardView.new()
					cv.setup(inst, 1.05)
					cv.tapped.connect(func(): UI.card_tip(inst))
					grid.add_child(cv)
		"relics":
			for r in GameData.relics().values():
				_row(r["art"], "%s  (%s, %s)" % [r["name"], r["rarity"], r["source"]], r["text"])
		"wands":
			for w in GameData.wands().values():
				_row(w["art"], w["name"], "%s\n%s" % [w["look"], w["text"]])
		"potions":
			for p in GameData.potions().values():
				_row(p["art"], p["name"], "%s\n%s" % [p["look"], p["text"]])
		"familiars":
			for f in GameData.familiars().values():
				_row(f["art"], f["name"], "%s\nBase: %s\nEvolved: %s" % [f["look"], f["text"], f["evolved_text"]])
		"enemies":
			var grid2 := GridContainer.new()
			grid2.columns = 2
			grid2.add_theme_constant_override("h_separation", 10)
			grid2.add_theme_constant_override("v_separation", 10)
			var cc2 := CenterContainer.new()
			cc2.add_child(grid2)
			content.add_child(cc2)
			for e in GameData.enemies().values():
				var p := UI.panel(Color(0.12, 0.08, 0.2, 0.9), 3)
				p.custom_minimum_size = Vector2(340, 380)
				var vb := VBoxContainer.new()
				p.add_child(vb)
				vb.add_child(UI.label(e["name"], 20, UI.YELLOW if e["tier"] != "normal" else Color.WHITE, 6))
				vb.add_child(UI.label("Act %d %s · HP %d · anim: %s" % [int(e["act"]), e["tier"], int(e["hp"]), e["anim"]], 14, Color("dddddd"), 4))
				var ev = EnemyView.new()
				ev.custom_minimum_size = Vector2(310, 300)
				ev.size = Vector2(310, 300)
				vb.add_child(ev)
				ev.setup(e)
				var ed: Dictionary = e
				var cb := func(evt):
					if evt is InputEventMouseButton and evt.pressed:
						UI.tip(ed["name"], "%s\n%s" % [ed["look"], ed["gimmick"]], ed["art"])
				p.gui_input.connect(cb)
				grid2.add_child(p)


func _row(art: String, title: String, body: String) -> void:
	var p := UI.panel(UI.PAPER, 3)
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 12)
	p.add_child(h)
	h.add_child(UI.icon_rect(art, 110))
	var t := UI.text_block(title + "\n" + body, 20)
	t.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	h.add_child(t)
	content.add_child(p)
