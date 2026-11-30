extends "res://scripts/screens/base_screen.gd"
## After an act boss (workbook v5 section 2): pick 1 bonus (+1 mana per turn,
## +1 card draw per turn, +1 max hand size; each at most twice per run), then
## pick 1 of 3 relics. Your familiar evolves. Then full heal and next act.

var step := 0
var v: VBoxContainer


func build() -> void:
	add_bg(act_bg(), 0.6)
	# Familiar evolves once after a boss
	var fam: Dictionary = Run.data.get("familiar", {})
	if fam.has("id") and not fam.get("evolved", false):
		fam["evolved"] = true
		UI.toast("%s evolved!" % GameData.familiars()[fam["id"]]["name"])
	Run.data["stats"]["bosses"] = int(Run.data["stats"]["bosses"]) + 1
	v = column(110, 30, 30)
	_bonus_step()
	add_run_bar()


func _clear() -> void:
	for c in v.get_children():
		c.queue_free()


func _bonus_step() -> void:
	_clear()
	v.add_child(UI.label("Year complete!", 52, UI.YELLOW, 12))
	v.add_child(UI.label("Choose a boss bonus", 30, Color.WHITE, 8))
	var maxn := int(GameData.cfg()["boss_bonus_max"])
	var opts := [["mana", "+1 mana per turn", "res://assets/art/icons/mana.svg"], ["draw", "+1 card draw per turn", "res://assets/art/icons/draw_pile.svg"], ["hand", "+1 max hand size", "res://assets/art/icons/deck.svg"]]
	var any := false
	for o in opts:
		var taken := int(Run.data["bonus_taken"][o[0]])
		if taken >= maxn:
			continue
		any = true
		var key: String = o[0]
		var b := UI.button("%s   (taken %d/%d)" % [o[1], taken, maxn], func(): _take_bonus(key), UI.YELLOW, 28)
		b.icon = GameData.tex(o[2])
		b.expand_icon = false
		b.custom_minimum_size = Vector2(0, 90)
		v.add_child(b)
	if not any:
		v.add_child(UI.label("All bonuses taken!", 26, Color.WHITE, 6))
		v.add_child(UI.button("Continue", _relic_step))


func _take_bonus(key: String) -> void:
	Run.data["bonus"][key] = int(Run.data["bonus"][key]) + 1
	Run.data["bonus_taken"][key] = int(Run.data["bonus_taken"][key]) + 1
	_relic_step()


func _relic_step() -> void:
	_clear()
	v.add_child(UI.label("Choose a relic", 40, UI.YELLOW, 10))
	var rc := Run.relic_choices("boss", 3)
	if rc.size() < 3:
		rc.append_array(Run.relic_choices("elite", 3 - rc.size()))
	for rid in rc:
		var r: Dictionary = GameData.relics()[rid]
		var p := UI.panel(UI.PAPER)
		var h := HBoxContainer.new()
		h.add_theme_constant_override("separation", 14)
		p.add_child(h)
		h.add_child(UI.icon_rect(r["art"], 110))
		var t := UI.text_block("%s (%s)\n%s" % [r["name"], r["rarity"].capitalize(), r["text"]], 24)
		t.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		h.add_child(t)
		var id: String = rid
		var cb := func(ev):
			if ev is InputEventMouseButton and ev.pressed:
				Run.add_relic(id)
				_done()
		p.gui_input.connect(cb)
		v.add_child(p)
	v.add_child(UI.button("Skip relic", _done, Color("bbbbbb")))


func _done() -> void:
	UI.main.next_act()
