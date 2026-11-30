extends "res://scripts/screens/base_screen.gd"
## Combat screen, laid out as in workbook v5 section 1.1:
## top = enemy name, HP and statuses; middle = enemy full size with intent;
## bottom-left = hero portrait; bottom-right = familiar portrait;
## bottom-middle = hand, hero HP, statuses, mana and End Turn.
## Drag/swipe a card upward to play it. Tap anything to read it.

const EnemyView = preload("res://scripts/ui/enemy_view.gd")
const CardView = preload("res://scripts/ui/card_view.gd")

var eng: CombatEngine
var kind := "combat"
var enemy_view: EnemyView
var busy := false
var hand_layer: Control
var card_views := {}  # uid -> CardView
var fx_layer: Control
var e_name: Label
var e_bar: Dictionary
var e_status: HBoxContainer
var intent_box: HBoxContainer
var next_box: HBoxContainer
var p_bar: Dictionary
var p_status: HBoxContainer
var mana_label: Label
var end_btn: Button
var hero_rect: Control
var fam_rect: Control
var fam_label: Label
var summon_btn: Button
var draw_label: Label
var discard_label: Label
var log_label: Label
var play_line := 0.0


func build() -> void:
	kind = args.get("kind", "combat")
	add_bg(act_bg(), 0.25)
	eng = CombatEngine.new()
	var seed_value := int(Run.data["seed"]) + int(Run.data["floor"]) * 977 + Run.rng.randi() % 1000
	eng.setup(Run.data, args["enemy"], seed_value)
	eng.chooser = _choose
	eng.pacer = _pace
	eng.changed.connect(refresh)
	eng.fx.connect(_on_fx)
	eng.ended.connect(_on_ended)
	_build_layout()
	add_run_bar(_use_potion)
	refresh()
	var intro: String = eng.edef.get("intro", "")
	if intro != "":
		UI.toast(intro, Color.WHITE)
	await get_tree().process_frame
	busy = true
	await eng.start()
	busy = false
	refresh()


func _build_layout() -> void:
	# Enemy header (top)
	var head := UI.panel(Color(0.1, 0.07, 0.16, 0.85), 3, 14)
	head.set_anchors_preset(Control.PRESET_TOP_WIDE)
	head.offset_top = 78
	head.offset_left = 16
	head.offset_right = -16
	head.offset_bottom = 196
	add_child(head)
	var hv := VBoxContainer.new()
	hv.add_theme_constant_override("separation", 4)
	head.add_child(hv)
	e_name = UI.label(eng.edef["name"], 30, UI.YELLOW if eng.edef["tier"] != "normal" else Color.WHITE, 8)
	var name_btn := Control.new()
	name_btn.custom_minimum_size = Vector2(0, 36)
	UI.full_rect(e_name)
	name_btn.add_child(e_name)
	name_btn.mouse_filter = Control.MOUSE_FILTER_STOP
	var ntip := func(ev):
		if ev is InputEventMouseButton and ev.pressed:
			UI.tip(eng.edef["name"], "%s\n\nHP %d. %s" % [eng.edef.get("look", ""), int(eng.edef["hp"]), eng.edef.get("gimmick", "")], eng.edef["art"])
	name_btn.gui_input.connect(ntip)
	hv.add_child(name_btn)
	e_bar = _make_bar(640, 30, Color("e8343a"))
	hv.add_child(e_bar["root"])
	e_status = HBoxContainer.new()
	e_status.alignment = BoxContainer.ALIGNMENT_CENTER
	e_status.custom_minimum_size = Vector2(0, 40)
	hv.add_child(e_status)
	# Enemy
	enemy_view = EnemyView.new()
	enemy_view.set_anchors_preset(Control.PRESET_FULL_RECT)
	enemy_view.offset_top = 270
	enemy_view.offset_bottom = -470
	enemy_view.offset_left = 40
	enemy_view.offset_right = -40
	add_child(enemy_view)
	enemy_view.setup(eng.edef)
	# Intent (above the enemy)
	var ib := HBoxContainer.new()
	ib.set_anchors_preset(Control.PRESET_TOP_WIDE)
	ib.offset_top = 204
	ib.offset_bottom = 266
	ib.alignment = BoxContainer.ALIGNMENT_CENTER
	ib.add_theme_constant_override("separation", 30)
	add_child(ib)
	var ip := UI.panel(Color(1, 1, 1, 0.92), 4, 30)
	intent_box = HBoxContainer.new()
	intent_box.add_theme_constant_override("separation", 6)
	ip.add_child(intent_box)
	ib.add_child(ip)
	var np := UI.panel(Color(1, 1, 1, 0.55), 3, 24)
	next_box = HBoxContainer.new()
	np.add_child(next_box)
	ib.add_child(np)
	# Floating text layer
	fx_layer = Control.new()
	UI.full_rect(fx_layer)
	fx_layer.mouse_filter = Control.MOUSE_FILTER_IGNORE
	# Log line
	log_label = UI.label("", 20, Color.WHITE, 6)
	log_label.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
	log_label.offset_top = -470
	log_label.offset_bottom = -440
	add_child(log_label)
	# Piles
	var piles := Control.new()
	piles.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
	piles.offset_top = -440
	piles.offset_bottom = -400
	piles.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(piles)
	var dp := UI.click_icon("res://assets/art/icons/draw_pile.svg", 40, func(): _show_pile("draw"))
	dp.position = Vector2(14, 0)
	piles.add_child(dp)
	draw_label = UI.label("0", 22, Color.WHITE, 6)
	draw_label.position = Vector2(58, 4)
	piles.add_child(draw_label)
	var dc := UI.click_icon("res://assets/art/icons/discard_pile.svg", 40, func(): _show_pile("discard"))
	dc.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	dc.position = Vector2(get_viewport_rect().size.x - 60, 0)
	piles.add_child(dc)
	discard_label = UI.label("0", 22, Color.WHITE, 6)
	discard_label.position = Vector2(get_viewport_rect().size.x - 104, 4)
	piles.add_child(discard_label)
	# Hand
	hand_layer = Control.new()
	hand_layer.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
	hand_layer.offset_top = -405
	hand_layer.offset_bottom = -190
	hand_layer.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(hand_layer)
	# Bottom row
	var bottom := Control.new()
	bottom.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
	bottom.offset_top = -186
	bottom.offset_bottom = -6
	add_child(bottom)
	var o: Dictionary = GameData.origins()[Run.data["origin"]]
	hero_rect = _portrait(o["portrait"], UI.BLUE)
	hero_rect.position = Vector2(10, 4)
	var htip := func(ev):
		if ev is InputEventMouseButton and ev.pressed:
			var hn: String = GameData.houses().get(Run.data.get("house", ""), {}).get("name", "not sorted yet")
			UI.tip(Run.data.get("name", "You"), "%s student. House: %s.\n%s\n%s" % [o["name"], hn, o["stat_text"], o["passive_text"]], o["portrait"])
	hero_rect.gui_input.connect(htip)
	bottom.add_child(hero_rect)
	# Middle column
	var mid := VBoxContainer.new()
	mid.position = Vector2(180, 0)
	mid.size = Vector2(360, 180)
	mid.add_theme_constant_override("separation", 4)
	bottom.add_child(mid)
	p_bar = _make_bar(360, 30, Color("3fbf5f"))
	mid.add_child(p_bar["root"])
	p_status = HBoxContainer.new()
	p_status.custom_minimum_size = Vector2(0, 42)
	p_status.alignment = BoxContainer.ALIGNMENT_CENTER
	mid.add_child(p_status)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 10)
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	mid.add_child(row)
	var mana_icon := UI.tap_icon("res://assets/art/icons/mana.svg", 74, "Mana", "Spend mana to play cards. Turn 1 gives 2 mana, then +1 each turn. Unused mana carries over.")
	mana_label = UI.label("0", 36, Color.WHITE, 10)
	UI.full_rect(mana_label)
	mana_icon.add_child(mana_label)
	row.add_child(mana_icon)
	end_btn = UI.button("END TURN", _end_turn, UI.RED, 30)
	end_btn.custom_minimum_size = Vector2(220, 74)
	row.add_child(end_btn)
	# Familiar
	var fam: Dictionary = eng.familiar
	if fam.is_empty():
		fam_rect = _portrait("res://assets/art/icons/familiar_empty.svg", Color("555555"))
		var ftip := func(ev):
			if ev is InputEventMouseButton and ev.pressed:
				UI.tip("No familiar yet", "Familiars come from events and elites. Act 1 always has a familiar event.", "res://assets/art/icons/familiar_empty.svg")
		fam_rect.gui_input.connect(ftip)
	else:
		fam_rect = _portrait(fam["def"]["art"], UI.YELLOW)
		var ftip2 := func(ev):
			if ev is InputEventMouseButton and ev.pressed:
				var fd: Dictionary = fam["def"]
				UI.tip(fd["name"] + (" (evolved)" if fam["evolved"] else ""), "%s\n\nSummon for %d mana: acts at the end of your turn for 1 turn (Bond keeps it longer). Cooldown %d turns.\n\nNow: %s\nEvolved: %s" % [fd["look"], eng.summon_cost(), int(eng.cfg["familiar_cooldown"]), fd["evolved_text"] if fam["evolved"] else fd["text"], fd["evolved_text"]], fd["art"])
		fam_rect.gui_input.connect(ftip2)
	fam_rect.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	fam_rect.position = Vector2(get_viewport_rect().size.x - 170, 4)
	bottom.add_child(fam_rect)
	fam_label = UI.label("", 34, UI.YELLOW, 10)
	UI.full_rect(fam_label)
	fam_rect.add_child(fam_label)
	if not fam.is_empty():
		summon_btn = UI.button("Summon %d" % eng.summon_cost(), _summon, UI.YELLOW, 20)
		summon_btn.custom_minimum_size = Vector2(150, 44)
		summon_btn.position = Vector2(get_viewport_rect().size.x - 165, -44)
		bottom.add_child(summon_btn)
	add_child(fx_layer)
	play_line = get_viewport_rect().size.y - 430


func _portrait(path: String, border: Color) -> Control:
	var c := Panel.new()
	c.size = Vector2(160, 170)
	c.add_theme_stylebox_override("panel", UI.style(Color("2a1f3d"), 5, 16, border))
	c.mouse_filter = Control.MOUSE_FILTER_STOP
	var t := UI.icon_rect(path, 150)
	t.position = Vector2(5, 8)
	t.size = Vector2(150, 156)
	t.mouse_filter = Control.MOUSE_FILTER_IGNORE
	c.add_child(t)
	return c


func _make_bar(w: float, h: float, col: Color) -> Dictionary:
	var root := Panel.new()
	root.custom_minimum_size = Vector2(w, h)
	root.add_theme_stylebox_override("panel", UI.style(Color("2b2b2b"), 3, 8, UI.INK, false))
	var fill := ColorRect.new()
	fill.color = col
	fill.position = Vector2(3, 3)
	fill.size = Vector2(w - 6, h - 6)
	root.add_child(fill)
	var l := UI.label("", int(h * 0.75), Color.WHITE, 6)
	l.size = Vector2(w, h)
	root.add_child(l)
	return {"root": root, "fill": fill, "label": l, "w": w}


func _set_bar(b: Dictionary, v: int, mx: int, extra := "") -> void:
	var k := clampf(float(v) / max(1, mx), 0.0, 1.0)
	b["fill"].size.x = (b["w"] - 6) * k
	b["label"].text = "%d / %d%s" % [v, mx, extra]


func _status_row(box: HBoxContainer, who: Dictionary) -> void:
	for c in box.get_children():
		c.queue_free()
	if int(who["block"]) > 0:
		box.add_child(UI.tap_icon("res://assets/art/icons/st_block.svg", 40, "Block", UI.status_text("block"), str(who["block"])))
	if int(who["armor"]) > 0:
		box.add_child(UI.tap_icon("res://assets/art/icons/st_armor.svg", 40, "Armor", UI.status_text("armor"), str(who["armor"])))
	for s in who["st"].keys():
		var n := int(who["st"][s])
		if n <= 0:
			continue
		box.add_child(UI.tap_icon(UI.status_icon(s), 40, UI.status_name(s), UI.status_text(s), str(n)))


func _intent_icons(box: HBoxContainer, action: Dictionary, small := false) -> void:
	for c in box.get_children():
		c.queue_free()
	if action.is_empty():
		return
	var sz := 34.0 if small else 50.0
	var desc := CombatEngine.intent_text(action, eng)
	if small:
		box.add_child(UI.label("next:", 16, UI.INK, 0))
	for part in CombatEngine.intent_parts(action, eng):
		var path := "res://assets/art/icons/intent_%s.svg" % part["kind"]
		var badge := ""
		if part["kind"] == "attack":
			badge = str(part["value"]) + (("x%d" % part["times"]) if part["times"] > 1 else "")
		elif part["kind"] in ["defend", "heal", "steal"]:
			badge = str(part["value"])
		elif part["kind"] in ["debuff", "buff"]:
			path = UI.status_icon(part["status"])
			badge = str(part["value"])
		box.add_child(UI.tap_icon(path, sz, "%s: %s" % [eng.edef["name"], action["name"]], "Intent: " + desc, badge))
	if action.get("telegraph", false) and not small:
		box.add_child(UI.label("!!", 30, UI.RED, 8))


# ------------------------------------------------------------------ refresh
func refresh() -> void:
	if eng == null:
		return
	_set_bar(e_bar, int(eng.e["hp"]), int(eng.e["max_hp"]))
	_set_bar(p_bar, int(eng.p["hp"]), int(eng.p["max_hp"]))
	_status_row(e_status, eng.e)
	_status_row(p_status, eng.p)
	_intent_icons(intent_box, eng.intents[0] if eng.intents.size() > 0 else {})
	next_box.get_parent().visible = eng.show_next_intent()
	if eng.show_next_intent() and eng.intents.size() > 1:
		_intent_icons(next_box, eng.intents[1], true)
	mana_label.text = str(eng.mana)
	draw_label.text = str(eng.draw_pile.size())
	discard_label.text = str(eng.discard.size())
	var my_turn: bool = eng.tf.get("player_turn", false) and not eng.over
	end_btn.disabled = not my_turn or busy
	if summon_btn:
		summon_btn.disabled = not eng.can_summon() or busy
	if not eng.familiar.is_empty():
		var f: Dictionary = eng.familiar
		if eng.familiar_active():
			fam_label.text = "ON" if eng.m("familiar_permanent") > 0 else "ON x%d" % int(f["turns_left"])
			fam_rect.modulate = Color(1.2, 1.2, 0.8)
		elif int(f["cooldown"]) > 0:
			fam_label.text = str(f["cooldown"])
			fam_rect.modulate = Color(0.6, 0.6, 0.6)
		else:
			fam_label.text = ""
			fam_rect.modulate = Color.WHITE
	_sync_hand()
	refresh_run_bar(_use_potion)


func _sync_hand() -> void:
	var uids := []
	for c in eng.hand:
		uids.append(int(c["uid"]))
	for uid in card_views.keys():
		if not uids.has(uid):
			var cv = card_views[uid]
			card_views.erase(uid)
			if is_instance_valid(cv) and not cv.get_meta("flying", false):
				cv.queue_free()
	var n := eng.hand.size()
	var w := get_viewport_rect().size.x
	var cw := 150.0
	var spacing := minf(cw + 6, (w - 30 - cw) / max(1, n - 1)) if n > 1 else 0.0
	var total := cw + spacing * (n - 1)
	var x0 := (w - total) / 2.0
	for i in n:
		var c: Dictionary = eng.hand[i]
		var uid := int(c["uid"])
		var cv
		if card_views.has(uid):
			cv = card_views[uid]
		else:
			cv = CardView.new()
			cv.setup(c, 1.0)
			cv.drag_enabled = true
			cv.position = Vector2(30, 0)
			hand_layer.add_child(cv)
			card_views[uid] = cv
			cv.tapped.connect(func(): UI.card_tip(c))
			cv.long_pressed.connect(func(): UI.card_tip(c))
			cv.drag_released.connect(func(gp): _on_drop(c, cv, gp))
		var off: float = i - (n - 1) / 2.0
		cv.home_pos = Vector2(x0 + spacing * i, abs(off) * 6.0)
		cv.home_rot = off * 0.05
		cv.z_index = 0
		hand_layer.move_child(cv, -1)
		cv.set_playable(eng.can_play(c) and not busy)
		cv.set_cost_display(eng.card_cost(c))
		if not cv._dragging:
			cv.go_home()


func _on_drop(c: Dictionary, cv, gp: Vector2) -> void:
	if gp.y < play_line and not busy and eng.can_play(c):
		cv.set_meta("flying", true)
		var tw: Tween = cv.create_tween()
		tw.tween_property(cv, "global_position", Vector2(get_viewport_rect().size.x / 2.0 - 75, 420), 0.15)
		tw.parallel().tween_property(cv, "scale", Vector2(0.6, 0.6), 0.15)
		tw.tween_property(cv, "modulate:a", 0.0, 0.12)
		tw.tween_callback(cv.queue_free)
		busy = true
		await eng.play_card(c)
		busy = false
		refresh()
	else:
		if gp.y < play_line and not eng.can_play(c):
			var d := GameData.eff_card(c)
			if d["type"] == "jinx":
				UI.toast("Jinx cards cannot be played!", UI.RED)
			elif eng.card_cost(c) > eng.mana:
				UI.toast("Not enough mana!", UI.RED)
		cv.go_home()


# ------------------------------------------------------------------ actions
func _end_turn() -> void:
	if busy or eng.over:
		return
	busy = true
	refresh()
	await eng.end_turn()
	busy = false
	refresh()


func _summon() -> void:
	if busy:
		return
	busy = true
	await eng.summon()
	busy = false
	refresh()


func _use_potion(i: int) -> void:
	var pots: Array = Run.data["potions"]
	if i >= pots.size():
		return
	var pd: Dictionary = GameData.potions()[pots[i]]
	if busy or eng.over or not eng.tf.get("player_turn", false):
		UI.tip(pd["name"], pd["text"], pd["art"])
		return
	var r := await UI.choose(pd["name"], pd["text"], ["Drink it!", "Throw it away"], "Keep it")
	if r == 0:
		busy = true
		await eng.use_potion(i)
		busy = false
	elif r == 1:
		pots.remove_at(i)
	refresh()


func _show_pile(which: String) -> void:
	var cards: Array = (eng.draw_pile if which == "draw" else eng.discard).duplicate()
	if which == "draw":
		cards.sort_custom(func(a, b): return str(a["id"]) < str(b["id"]))
	await UI.pick_cards(cards, 0, ("Draw pile (shown in random order)" if which == "draw" else "Discard pile"), "view")


func _choose(k: String, cards: Array, count: int, title: String) -> Array:
	if k == "foresight":
		return await UI.pick_cards(cards, count, title, "order")
	return await UI.pick_cards(cards, count, title, "pick")


func _pace(sec: float):
	if not is_inside_tree():
		return
	await get_tree().create_timer(sec * (0.35 if UI.fast else 1.0)).timeout
	refresh()


# ------------------------------------------------------------------ fx
func _float_text(text: String, pos: Vector2, col: Color, size := 44) -> void:
	var l := UI.label(text, size, col, 10)
	l.size = Vector2(240, 60)
	l.position = pos - Vector2(120, 30)
	fx_layer.add_child(l)
	l.pivot_offset = l.size / 2
	l.scale = Vector2(0.4, 0.4)
	var tw := l.create_tween()
	tw.tween_property(l, "scale", Vector2(1.2, 1.2), 0.12).set_trans(Tween.TRANS_BACK)
	tw.tween_property(l, "scale", Vector2.ONE, 0.08)
	tw.tween_property(l, "position:y", l.position.y - 70, 0.6)
	tw.parallel().tween_property(l, "modulate:a", 0.0, 0.6).set_delay(0.2)
	tw.tween_callback(l.queue_free)


func _enemy_pos() -> Vector2:
	return Vector2(get_viewport_rect().size.x / 2.0 + randf_range(-60, 60), 520 + randf_range(-40, 40))


func _hero_pos() -> Vector2:
	return hero_rect.global_position + Vector2(80, 40)


func _shake(c: Control) -> void:
	var p0 := c.position
	var tw := c.create_tween()
	for i in 4:
		tw.tween_property(c, "position", p0 + Vector2(10 if i % 2 == 0 else -10, 0), 0.04)
	tw.tween_property(c, "position", p0, 0.04)


func _on_fx(k: String, d: Dictionary) -> void:
	match k:
		"log":
			log_label.text = d["text"]
		"damage":
			if d["who"] == "enemy":
				if int(d["amount"]) > 0:
					enemy_view.hurt(int(d["amount"]))
					_float_text("-%d" % d["amount"], _enemy_pos(), Color("ff4545"), 56)
				elif int(d.get("blocked", 0)) > 0:
					_float_text("BLOCKED", _enemy_pos(), Color("8fd3ff"), 36)
			else:
				if int(d["amount"]) > 0:
					_shake(hero_rect)
					hero_rect.modulate = Color(1.6, 0.5, 0.5)
					hero_rect.create_tween().tween_property(hero_rect, "modulate", Color.WHITE, 0.3)
					_float_text("-%d" % d["amount"], _hero_pos(), Color("ff4545"), 50)
				elif int(d.get("blocked", 0)) > 0:
					_float_text("BLOCKED!", _hero_pos(), Color("8fd3ff"), 34)
		"block", "armor":
			var pos := _enemy_pos() if d["who"] == "enemy" else _hero_pos()
			_float_text("+%d %s" % [d["amount"], "Block" if k == "block" else "Armor"], pos, Color("8fd3ff"), 32)
		"heal":
			var pos2 := _enemy_pos() if d["who"] == "enemy" else _hero_pos()
			if int(d["amount"]) > 0:
				_float_text("+%d" % d["amount"], pos2, Color("6bff8a"), 46)
			if d["who"] == "enemy":
				enemy_view.flash(Color("6bff8a"))
		"status":
			if d.has("status") and d["who"] == "enemy":
				_float_text("%s %d" % [UI.status_name(d["status"]), d["amount"]], _enemy_pos(), Color(GameData.statuses().get(d["status"], {}).get("color", "#ffffff")), 30)
				enemy_view.flash(Color(GameData.statuses().get(d["status"], {}).get("color", "#ffffff")))
			elif d.has("status"):
				_float_text("%s %d" % [UI.status_name(d["status"]), d["amount"]], _hero_pos() + Vector2(120, -40), Color(GameData.statuses().get(d["status"], {}).get("color", "#ffffff")), 28)
		"enemy_action":
			if CombatEngine.intent_parts(d["action"]).any(func(pp): return pp["kind"] == "attack"):
				enemy_view.lunge()
			UI.toast(d["action"]["name"], Color.WHITE)
		"phase", "skip":
			UI.toast(d["text"], UI.YELLOW)
		"familiar":
			var tw := fam_rect.create_tween()
			tw.tween_property(fam_rect, "scale", Vector2(1.15, 1.15), 0.1)
			tw.tween_property(fam_rect, "scale", Vector2.ONE, 0.15)
		"enemy_dead":
			enemy_view.die()
		"jinx":
			UI.toast("A Jinx card was added to your deck!", UI.RED)
		"mana":
			if int(d["amount"]) < 0:
				_float_text("%d mana" % d["amount"], Vector2(300, get_viewport_rect().size.y - 90), Color("b88cff"), 32)
	refresh()


func _on_ended(won: bool) -> void:
	refresh()
	await get_tree().create_timer(1.0).timeout
	if won:
		var outro: String = eng.edef.get("outro", "")
		if outro != "":
			await UI.choose(eng.edef["name"], outro, ["Continue"])
		UI.main.after_combat(true, kind, args.get("reward", ""))
		return
	if not Run.data["flags"].get("revive_used", false):
		var r := await UI.choose("You fainted!", "Watch an ad to revive with 50% HP and keep fighting? (Once per run. In this prototype no ad is shown.)", ["Revive"], "Give up")
		if r == 0:
			busy = true
			await eng.revive()
			busy = false
			refresh()
			return
	Run.data["hp"] = 0
	UI.main.after_combat(false, kind)
