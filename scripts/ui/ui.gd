extends Node
## Autoload "UI": comic-book styling helpers, tooltips ("tap any icon"),
## card picker and simple choice dialogs. Everything is built in code so the
## whole look can be tuned from this one file.

const INK := Color("111111")
const PAPER := Color("fff4d6")
const YELLOW := Color("ffcf33")
const RED := Color("e8343a")
const BLUE := Color("2f7de1")
const GREEN := Color("3fbf5f")
const PURPLE := Color("6b3fa0")
const RARITY := {
	"common": Color("9aa0a8"), "uncommon": Color("3fbf5f"), "rare": Color("2f7de1"),
	"legendary": Color("f2b01e"), "mythic": Color("a4161a"), "house": Color("c06cf0"), "origin": Color("ff8fb1"),
}
const TYPE_ICON := {"spell": "res://assets/art/icons/type_spell.svg", "ward": "res://assets/art/icons/type_ward.svg",
	"growth": "res://assets/art/icons/type_growth.svg", "jinx": "res://assets/art/icons/type_jinx.svg"}

var overlay: CanvasLayer
var main: Node
var theme: Theme
var fast := false


func _ready() -> void:
	overlay = CanvasLayer.new()
	overlay.layer = 50
	add_child(overlay)
	theme = _make_theme()
	get_tree().root.theme = theme


func _make_theme() -> Theme:
	var t := Theme.new()
	t.default_font_size = 24
	var b := style(YELLOW)
	t.set_stylebox("normal", "Button", b)
	t.set_stylebox("hover", "Button", style(YELLOW.lightened(0.2)))
	t.set_stylebox("pressed", "Button", style(YELLOW.darkened(0.2), 4, 14, INK, false))
	t.set_stylebox("disabled", "Button", style(Color("8d8d8d")))
	t.set_stylebox("focus", "Button", StyleBoxEmpty.new())
	t.set_color("font_color", "Button", INK)
	t.set_color("font_hover_color", "Button", INK)
	t.set_color("font_pressed_color", "Button", INK)
	t.set_color("font_disabled_color", "Button", Color("444444"))
	t.set_font_size("font_size", "Button", 28)
	t.set_stylebox("panel", "PanelContainer", style(PAPER))
	t.set_stylebox("panel", "Panel", style(PAPER))
	t.set_color("font_color", "Label", Color.WHITE)
	t.set_stylebox("normal", "LineEdit", style(Color.WHITE, 4, 10))
	t.set_stylebox("focus", "LineEdit", style(Color.WHITE, 5, 10))
	t.set_color("font_color", "LineEdit", INK)
	t.set_color("font_placeholder_color", "LineEdit", Color("888888"))
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color(0, 0, 0, 0.35)
	sb.set_corner_radius_all(6)
	t.set_stylebox("scroll", "VScrollBar", sb)
	var grab := StyleBoxFlat.new()
	grab.bg_color = YELLOW
	grab.set_corner_radius_all(6)
	t.set_stylebox("grabber", "VScrollBar", grab)
	t.set_stylebox("grabber_highlight", "VScrollBar", grab)
	t.set_stylebox("grabber_pressed", "VScrollBar", grab)
	return t


# ------------------------------------------------------------------ builders
func style(bg: Color, border := 4, radius := 14, border_col := INK, shadow := true) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = bg
	s.border_color = border_col
	s.set_border_width_all(border)
	s.set_corner_radius_all(radius)
	s.content_margin_left = 12
	s.content_margin_right = 12
	s.content_margin_top = 8
	s.content_margin_bottom = 8
	if shadow:
		s.shadow_color = Color(0, 0, 0, 0.85)
		s.shadow_size = 0
		s.shadow_offset = Vector2(5, 6)
	return s


func label(text: String, size := 24, color := Color.WHITE, outline := 8, align := HORIZONTAL_ALIGNMENT_CENTER) -> Label:
	var l := Label.new()
	l.text = text
	var ls := LabelSettings.new()
	ls.font_size = size
	ls.font_color = color
	ls.outline_size = outline
	ls.outline_color = INK
	if outline > 0:
		ls.shadow_color = Color(0, 0, 0, 0.7)
		ls.shadow_offset = Vector2(2, 3)
		ls.shadow_size = 1
	l.label_settings = ls
	l.horizontal_alignment = align
	l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return l


func text_block(text: String, size := 22, color := INK) -> Label:
	var l := Label.new()
	l.text = text
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	var ls := LabelSettings.new()
	ls.font_size = size
	ls.font_color = color
	l.label_settings = ls
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return l


func button(text: String, cb: Callable, bg := YELLOW, font_size := 28) -> Button:
	var b := Button.new()
	b.text = text
	b.add_theme_stylebox_override("normal", style(bg))
	b.add_theme_stylebox_override("hover", style(bg.lightened(0.15)))
	b.add_theme_stylebox_override("pressed", style(bg.darkened(0.2), 4, 14, INK, false))
	b.add_theme_font_size_override("font_size", font_size)
	var fc := INK if bg.get_luminance() > 0.45 else Color.WHITE
	b.add_theme_color_override("font_color", fc)
	b.add_theme_color_override("font_hover_color", fc)
	b.add_theme_color_override("font_pressed_color", fc)
	b.pressed.connect(cb)
	b.custom_minimum_size = Vector2(0, 64)
	return b


func panel(bg := PAPER, border := 4, radius := 16) -> PanelContainer:
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", style(bg, border, radius))
	return p


func icon_rect(path: String, size := 48.0) -> TextureRect:
	var t := TextureRect.new()
	t.texture = GameData.tex(path)
	t.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	t.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	t.custom_minimum_size = Vector2(size, size)
	return t


## An icon that shows a tooltip when tapped (every icon is tappable, doc 0 + 1.1).
func tap_icon(path: String, size: float, title: String, body: String, badge := "") -> Control:
	var holder := Control.new()
	holder.custom_minimum_size = Vector2(size, size)
	holder.mouse_filter = Control.MOUSE_FILTER_STOP
	var t := icon_rect(path, size)
	t.set_anchors_preset(Control.PRESET_FULL_RECT)
	t.mouse_filter = Control.MOUSE_FILTER_IGNORE
	holder.add_child(t)
	if badge != "":
		var l := label(badge, int(size * 0.42), Color.WHITE, 6)
		l.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT)
		l.position = Vector2(size * 0.45, size * 0.45)
		l.size = Vector2(size * 0.6, size * 0.6)
		holder.add_child(l)
	var on_input := func(ev):
		if ev is InputEventMouseButton and ev.pressed and ev.button_index == MOUSE_BUTTON_LEFT:
			tip(title, body, path)
	holder.gui_input.connect(on_input)
	return holder


func click_icon(path: String, size: float, cb: Callable, badge := "") -> Control:
	var holder := tap_icon(path, size, "", "", badge)
	for c in holder.get_signal_connection_list("gui_input"):
		holder.disconnect("gui_input", c["callable"])
	var on_input := func(ev):
		if ev is InputEventMouseButton and ev.pressed and ev.button_index == MOUSE_BUTTON_LEFT:
			cb.call()
	holder.gui_input.connect(on_input)
	return holder


func full_rect(c: Control) -> Control:
	c.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	return c


# ------------------------------------------------------------------ descriptions
func status_name(s: String) -> String:
	return GameData.statuses().get(s, {}).get("name", s.capitalize())


func status_text(s: String) -> String:
	return GameData.statuses().get(s, {}).get("text", "")


func status_icon(s: String) -> String:
	return "res://assets/art/icons/st_%s.svg" % s


func keyword_lines(def: Dictionary) -> String:
	var out := []
	var kws: Dictionary = GameData.keywords()
	for k in def.get("keywords", []):
		if kws.has(k):
			out.append("[%s] %s" % [kws[k]["name"], kws[k]["text"]])
	# statuses mentioned in the text
	for s in GameData.statuses().keys():
		var nm: String = status_name(s)
		if nm.length() > 2 and def.get("text", "").find(nm) >= 0:
			out.append("[%s] %s" % [nm, status_text(s)])
	return "\n".join(out)


func card_description(def: Dictionary) -> String:
	var cost := ""
	if int(def.get("hp_cost", 0)) > 0:
		cost = "Costs %d HP (Ritual)" % int(def["hp_cost"])
	elif def.get("x_cost", false):
		cost = "Costs X (all your mana)"
	elif int(def.get("cost", 0)) >= 0:
		cost = "Costs %d mana" % int(def["cost"])
	else:
		cost = "Cannot be played"
	var house_name: String = GameData.houses().get(def.get("house", "neutral"), {}).get("name", "")
	var s := "%s · %s %s · %s\n\n%s" % [cost, def.get("rarity", "").capitalize(), def.get("type", "").capitalize(), house_name, def.get("text", "")]
	var up = def.get("upgrade")
	if up is Dictionary and not def.get("upgraded", false):
		s += "\n\nUpgraded: " + str(up.get("text", ""))
	var kl := keyword_lines(def)
	if kl != "":
		s += "\n\n" + kl
	return s


# ------------------------------------------------------------------ overlay: tooltip & dialogs
func _dim() -> ColorRect:
	var dim := ColorRect.new()
	dim.color = Color(0, 0, 0, 0.6)
	full_rect(dim)
	dim.mouse_filter = Control.MOUSE_FILTER_STOP
	return dim


func tip(title: String, body: String, icon_path := "") -> void:
	var root := Control.new()
	full_rect(root)
	overlay.add_child(root)
	var dim := _dim()
	root.add_child(dim)
	var p := panel(PAPER)
	p.set_anchors_preset(Control.PRESET_CENTER)
	p.custom_minimum_size = Vector2(600, 0)
	root.add_child(p)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 10)
	p.add_child(v)
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 12)
	v.add_child(h)
	if icon_path != "":
		h.add_child(icon_rect(icon_path, 72))
	var tl := label(title, 34, YELLOW, 10, HORIZONTAL_ALIGNMENT_LEFT)
	tl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	h.add_child(tl)
	var b := text_block(body, 24)
	b.custom_minimum_size = Vector2(560, 0)
	v.add_child(b)
	v.add_child(label("(tap anywhere to close)", 18, Color("666666"), 0))
	await get_tree().process_frame
	p.position = (root.size - p.size) / 2.0
	var close := func(ev):
		if ev is InputEventMouseButton and ev.pressed:
			root.queue_free()
	dim.gui_input.connect(close)
	p.gui_input.connect(close)


func card_tip(inst: Dictionary) -> void:
	var d := GameData.eff_card(inst)
	tip(d["name"], card_description(d), d.get("art", ""))


func toast(text: String, color := YELLOW) -> void:
	var l := label(text, 34, color, 10)
	l.set_anchors_preset(Control.PRESET_CENTER_TOP)
	l.position = Vector2(0, 420)
	l.size = Vector2(get_viewport().get_visible_rect().size.x, 60)
	overlay.add_child(l)
	var tw := l.create_tween()
	tw.tween_property(l, "position:y", 360.0, 1.1)
	tw.parallel().tween_property(l, "modulate:a", 0.0, 1.1).set_delay(0.6)
	tw.tween_callback(l.queue_free)


## Generic choice dialog: returns the index of the chosen option (or -1).
func choose(title: String, body: String, options: Array, cancel_text := "") -> int:
	var root := Control.new()
	full_rect(root)
	overlay.add_child(root)
	root.add_child(_dim())
	var p := panel(PAPER)
	p.custom_minimum_size = Vector2(620, 0)
	root.add_child(p)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 12)
	p.add_child(v)
	v.add_child(label(title, 34, YELLOW, 10))
	if body != "":
		var b := text_block(body, 24)
		b.custom_minimum_size = Vector2(580, 0)
		v.add_child(b)
	var result := [-2]
	for i in options.size():
		var idx: int = i
		var btn := button(str(options[i]), func(): result[0] = idx)
		btn.custom_minimum_size = Vector2(580, 70)
		btn.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		v.add_child(btn)
	if cancel_text != "":
		v.add_child(button(cancel_text, func(): result[0] = -1, Color("bbbbbb")))
	await get_tree().process_frame
	p.position = (root.size - p.size) / 2.0
	while result[0] == -2:
		await get_tree().process_frame
	root.queue_free()
	return result[0]


## Card picker. mode "pick": choose `count` cards (returns indices).
## mode "order": tap cards in the order you want (Foresight); Done keeps the rest.
func pick_cards(cards: Array, count: int, title: String, mode := "pick", cancellable := false) -> Array:
	var root := Control.new()
	full_rect(root)
	overlay.add_child(root)
	root.add_child(_dim())
	var v := VBoxContainer.new()
	full_rect(v)
	v.offset_left = 20
	v.offset_right = -20
	v.offset_top = 40
	v.offset_bottom = -30
	v.add_theme_constant_override("separation", 14)
	root.add_child(v)
	var tl := label(title, 30, YELLOW, 10)
	tl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	v.add_child(tl)
	v.add_child(label("Tap a card to read it." if mode == "view" else "Tap a card to choose it. Hold to read it.", 20, Color.WHITE, 6))
	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	v.add_child(scroll)
	var grid := GridContainer.new()
	grid.columns = 3
	grid.add_theme_constant_override("h_separation", 18)
	grid.add_theme_constant_override("v_separation", 18)
	scroll.add_child(grid)
	var chosen: Array = []
	var done := [false]
	var views := []
	var CardView = load("res://scripts/ui/card_view.gd")
	for i in cards.size():
		var cv = CardView.new()
		cv.setup(cards[i], 1.2)
		var idx: int = i
		var on_tap := func():
			if mode == "view":
				card_tip(cards[idx])
				return
			if chosen.has(idx):
				chosen.erase(idx)
			else:
				chosen.append(idx)
			_refresh_pick(views, chosen, mode)
			if mode == "pick" and chosen.size() >= count:
				done[0] = true
		cv.tapped.connect(on_tap)
		cv.long_pressed.connect(func(): card_tip(cards[idx]))
		grid.add_child(cv)
		views.append(cv)
	var row := HBoxContainer.new()
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_theme_constant_override("separation", 20)
	v.add_child(row)
	if mode == "order" or mode == "view":
		row.add_child(button("Done" if mode == "order" else "Close", func(): done[0] = true))
	if cancellable:
		var on_skip := func():
			chosen.clear()
			done[0] = true
		row.add_child(button("Skip", on_skip, Color("bbbbbb")))
	while not done[0]:
		await get_tree().process_frame
	root.queue_free()
	if mode == "order":
		var order := chosen.duplicate()
		for i in cards.size():
			if not order.has(i):
				order.append(i)
		return order
	return chosen


func _refresh_pick(views: Array, chosen: Array, mode: String) -> void:
	for i in views.size():
		var k := chosen.find(i)
		views[i].set_marker("" if k < 0 else (str(k + 1) if mode == "order" else "OK"))


func goto(screen: String, args := {}) -> void:
	main.goto(screen, args)
