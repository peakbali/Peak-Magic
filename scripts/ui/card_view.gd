extends Control
## One card, drawn in a comic frame: rarity-coloured border, house banner,
## cost badge, art, type and short text. Tap = tapped, hold = long_pressed,
## drag (if enabled) = drag_released with the drop position.

signal tapped
signal long_pressed
signal drag_started
signal drag_released(global_pos: Vector2)

const BASE := Vector2(150, 210)

var inst: Dictionary = {}
var def: Dictionary = {}
var s := 1.0
var drag_enabled := false
var playable := true
var body: Control
var _marker: Label
var _cost_label: Label
var _dim: ColorRect
var _press_pos := Vector2.ZERO
var _press_time := 0.0
var _pressed := false
var _dragging := false
var _grab_offset := Vector2.ZERO
var home_pos := Vector2.ZERO
var home_rot := 0.0


func setup(card_inst: Dictionary, scale_factor := 1.0) -> void:
	inst = card_inst
	def = GameData.eff_card(card_inst)
	s = scale_factor
	custom_minimum_size = BASE * s
	size = BASE * s
	pivot_offset = size / 2.0
	mouse_filter = Control.MOUSE_FILTER_STOP
	_build()


func _build() -> void:
	for c in get_children():
		c.queue_free()
	body = Control.new()
	body.size = BASE
	body.scale = Vector2(s, s)
	body.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(body)
	var house: Dictionary = GameData.houses().get(def.get("house", "neutral"), {})
	var hcol := Color(house.get("color", "#6b5a8e"))
	var rcol: Color = UI.RARITY.get(def.get("rarity", "common"), Color.GRAY)
	# Frame
	var frame := Panel.new()
	frame.size = BASE
	var fs := UI.style(rcol, 4, 12)
	fs.shadow_offset = Vector2(4, 5)
	frame.add_theme_stylebox_override("panel", fs)
	frame.mouse_filter = Control.MOUSE_FILTER_IGNORE
	body.add_child(frame)
	if def.get("rarity", "") == "mythic":
		var glow := ColorRect.new()
		glow.color = Color(1, 0.1, 0.1, 0.25)
		glow.position = Vector2(4, 4)
		glow.size = BASE - Vector2(8, 8)
		glow.mouse_filter = Control.MOUSE_FILTER_IGNORE
		body.add_child(glow)
	# Art window
	var art_bg := Panel.new()
	art_bg.position = Vector2(9, 32)
	art_bg.size = Vector2(132, 92)
	art_bg.add_theme_stylebox_override("panel", UI.style(Color("222222"), 3, 4, UI.INK, false))
	art_bg.mouse_filter = Control.MOUSE_FILTER_IGNORE
	body.add_child(art_bg)
	var art := TextureRect.new()
	art.texture = GameData.tex(def.get("art", ""))
	art.position = Vector2(12, 35)
	art.size = Vector2(126, 86)
	art.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	art.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	art.mouse_filter = Control.MOUSE_FILTER_IGNORE
	art.clip_contents = true
	body.add_child(art)
	if def.has("sfx"):
		var sfx := UI.label(def["sfx"], 20, UI.YELLOW, 6)
		sfx.position = Vector2(60, 86)
		sfx.size = Vector2(80, 30)
		sfx.rotation = -0.18
		body.add_child(sfx)
	# Name banner
	var banner := Panel.new()
	banner.position = Vector2(6, 5)
	banner.size = Vector2(138, 28)
	banner.add_theme_stylebox_override("panel", UI.style(hcol, 3, 8, UI.INK, false))
	banner.mouse_filter = Control.MOUSE_FILTER_IGNORE
	body.add_child(banner)
	var nm: String = def.get("name", "?")
	var fsz := 17 if nm.length() <= 12 else (14 if nm.length() <= 17 else 12)
	var name_l := UI.label(nm, fsz, Color("7dff8a") if def.get("upgraded", false) else Color.WHITE, 5)
	name_l.position = Vector2(26, 5)
	name_l.size = Vector2(116, 28)
	name_l.clip_text = true
	body.add_child(name_l)
	# Type strip
	var type_l := UI.label(def.get("type", "").to_upper() + ("  · " + def.get("rarity", "").to_upper()), 11, Color.WHITE, 4)
	type_l.position = Vector2(8, 122)
	type_l.size = Vector2(134, 18)
	body.add_child(type_l)
	# Text box
	var tb := Panel.new()
	tb.position = Vector2(8, 140)
	tb.size = Vector2(134, 63)
	tb.add_theme_stylebox_override("panel", UI.style(UI.PAPER, 3, 6, UI.INK, false))
	tb.mouse_filter = Control.MOUSE_FILTER_IGNORE
	body.add_child(tb)
	var txt := Label.new()
	txt.text = def.get("text", "")
	txt.position = Vector2(12, 142)
	txt.size = Vector2(126, 60)
	txt.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	txt.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	txt.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	txt.clip_text = true
	var ls := LabelSettings.new()
	var tlen: int = txt.text.length()
	ls.font_size = 13 if tlen < 45 else (11 if tlen < 80 else 9)
	ls.font_color = UI.INK
	ls.line_spacing = -2
	txt.label_settings = ls
	txt.mouse_filter = Control.MOUSE_FILTER_IGNORE
	body.add_child(txt)
	# Cost badge
	var hp_cost := int(def.get("hp_cost", 0))
	var cost := int(def.get("cost", 0))
	if def.get("type", "") != "jinx":
		var badge := Panel.new()
		badge.position = Vector2(-8, -8)
		badge.size = Vector2(36, 36)
		badge.add_theme_stylebox_override("panel", UI.style(UI.RED if hp_cost > 0 else UI.BLUE, 3, 18))
		badge.mouse_filter = Control.MOUSE_FILTER_IGNORE
		body.add_child(badge)
		var ctext := "X" if def.get("x_cost", false) else str(cost)
		if hp_cost > 0:
			ctext = "%dHP" % hp_cost
		_cost_label = UI.label(ctext, 18 if ctext.length() <= 2 else 12, Color.WHITE, 5)
		_cost_label.position = Vector2(-8, -8)
		_cost_label.size = Vector2(36, 36)
		body.add_child(_cost_label)
	_dim = ColorRect.new()
	_dim.color = Color(0, 0, 0, 0.45)
	_dim.size = BASE
	_dim.visible = false
	_dim.mouse_filter = Control.MOUSE_FILTER_IGNORE
	body.add_child(_dim)
	_marker = UI.label("", 40, UI.YELLOW, 10)
	_marker.size = BASE
	body.add_child(_marker)


func set_playable(v: bool) -> void:
	playable = v
	if _dim:
		_dim.visible = not v


func set_cost_display(c: int) -> void:
	if _cost_label and int(def.get("hp_cost", 0)) <= 0 and not def.get("x_cost", false):
		_cost_label.text = str(c)


func set_marker(t: String) -> void:
	if _marker:
		_marker.text = t
		_dim.visible = t != ""


func _gui_input(ev: InputEvent) -> void:
	if ev is InputEventMouseButton and ev.button_index == MOUSE_BUTTON_LEFT:
		if ev.pressed:
			_pressed = true
			_dragging = false
			_press_pos = ev.global_position
			_press_time = 0.0
			_grab_offset = global_position - ev.global_position
			accept_event()
		else:
			if _dragging:
				_dragging = false
				z_index = 0
				drag_released.emit(ev.global_position)
			elif _pressed and _press_time < 0.45:
				tapped.emit()
			_pressed = false
			accept_event()
	elif ev is InputEventMouseMotion and _pressed:
		if not _dragging and drag_enabled and ev.global_position.distance_to(_press_pos) > 14:
			_dragging = true
			z_index = 20
			drag_started.emit()
			var tw := create_tween()
			tw.tween_property(self, "rotation", 0.0, 0.08)
			tw.parallel().tween_property(self, "scale", Vector2(1.12, 1.12), 0.08)
		if _dragging:
			global_position = ev.global_position + _grab_offset


func _process(delta: float) -> void:
	if _pressed and not _dragging:
		_press_time += delta
		if _press_time >= 0.45:
			_pressed = false
			long_pressed.emit()


func go_home(t := 0.18) -> void:
	var tw := create_tween().set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	tw.tween_property(self, "position", home_pos, t)
	tw.parallel().tween_property(self, "rotation", home_rot, t)
	tw.parallel().tween_property(self, "scale", Vector2.ONE, t)
