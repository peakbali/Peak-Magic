extends "res://scripts/screens/base_screen.gd"
## Branching, seeded act map. You see the whole act; tap a glowing node to go.

const NODE_INFO := {
	"combat": ["Fight", "Fight 1 enemy. Card reward after."],
	"elite": ["Elite fight", "A harder fight with a special rule. Relic + card reward."],
	"event": ["Event", "A story choice."],
	"forbidden": ["Forbidden magic", "Big reward, real cost (Jinx cards, HP)."],
	"shop": ["Shop", "Buy cards and potions, upgrade or remove a card."],
	"rest": ["Rest site", "Heal 50% max HP and upgrade a card, both free."],
	"lesson": ["Lesson", "Choose a card and get a relic from a teacher."],
	"boss": ["Boss", "The end-of-year boss."],
}
const ROW_H := 150.0

var content: Control
var scroll: ScrollContainer


class MapLines:
	extends Control
	var segs: Array = []
	func _draw() -> void:
		for s in segs:
			var a: Vector2 = s[0]
			var b: Vector2 = s[1]
			var col: Color = s[2]
			var n := int(a.distance_to(b) / 16.0)
			for i in n:
				if i % 2 == 0:
					draw_line(a.lerp(b, float(i) / n), a.lerp(b, float(i + 1) / n), col, 6.0, true)


func build() -> void:
	add_bg(act_bg(), 0.35)
	scroll = ScrollContainer.new()
	UI.full_rect(scroll)
	scroll.offset_top = 70
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	add_child(scroll)
	var map: Dictionary = Run.current_map()
	var rows := int(map["rows"])
	content = Control.new()
	content.custom_minimum_size = Vector2(720, rows * ROW_H + 260)
	scroll.add_child(content)
	var info := Run.act_info()
	var title := UI.label("%s · %s" % [info["name"], info["location"]], 34, UI.YELLOW, 10)
	title.position = Vector2(0, 10)
	title.size = Vector2(720, 50)
	content.add_child(title)
	var lines := MapLines.new()
	lines.size = content.custom_minimum_size
	lines.mouse_filter = Control.MOUSE_FILTER_IGNORE
	content.add_child(lines)
	var nodes: Dictionary = map["nodes"]
	var avail := Run.available_nodes()
	var visited: Array = Run.data["visited"]
	var pos_of := {}
	for n in nodes.values():
		pos_of[n["id"]] = _node_pos(n, rows)
	for n in nodes.values():
		for nx in n["next"]:
			var on_path: bool = visited.has(n["id"]) and visited.has(nx)
			var col := Color(1, 0.85, 0.3, 0.95) if on_path else Color(1, 1, 1, 0.45)
			lines.segs.append([pos_of[n["id"]], pos_of[nx], col])
	lines.queue_redraw()
	for n in nodes.values():
		var is_boss: bool = n["type"] == "boss"
		var sz := 150.0 if is_boss else 84.0
		var nid: String = n["id"]
		var holder := Control.new()
		holder.size = Vector2(sz, sz)
		holder.pivot_offset = holder.size / 2
		holder.position = pos_of[nid] - holder.size / 2
		var ring := Panel.new()
		ring.size = holder.size
		var can_go: bool = avail.has(nid)
		var bgc := Color("fff4d6") if can_go else (Color("7a6a50") if visited.has(nid) else Color("cfc3a8"))
		ring.add_theme_stylebox_override("panel", UI.style(bgc, 5 if can_go else 3, int(sz / 2)))
		ring.mouse_filter = Control.MOUSE_FILTER_IGNORE
		holder.add_child(ring)
		var ic_path := "res://assets/art/icons/node_%s.svg" % n["type"]
		if is_boss:
			ic_path = GameData.enemies()[info["boss"]]["art"]
		var ic := UI.icon_rect(ic_path, sz - 18)
		ic.position = Vector2(9, 9)
		ic.size = Vector2(sz - 18, sz - 18)
		ic.mouse_filter = Control.MOUSE_FILTER_IGNORE
		holder.add_child(ic)
		if visited.has(nid):
			var chk := UI.label("X", int(sz * 0.6), Color("ff4040"), 8)
			chk.size = holder.size
			holder.add_child(chk)
		holder.mouse_filter = Control.MOUSE_FILTER_STOP
		var node_ref: Dictionary = n
		var cb := func(ev):
			if ev is InputEventMouseButton and ev.pressed and ev.button_index == MOUSE_BUTTON_LEFT:
				_tap(node_ref, can_go)
		holder.gui_input.connect(cb)
		content.add_child(holder)
		if can_go:
			var tw := holder.create_tween().set_loops()
			tw.tween_property(holder, "scale", Vector2(1.12, 1.12), 0.5).set_trans(Tween.TRANS_SINE)
			tw.tween_property(holder, "scale", Vector2.ONE, 0.5).set_trans(Tween.TRANS_SINE)
	add_run_bar()
	# scroll to the current position
	await get_tree().process_frame
	var target_row := 0
	if Run.data["pos"] != "":
		target_row = int(nodes[Run.data["pos"]]["row"]) + 1
	var y: float = pos_of.values()[0].y
	for n in nodes.values():
		if int(n["row"]) == target_row:
			y = pos_of[n["id"]].y
	scroll.scroll_vertical = int(max(0.0, y - 700.0))


func _node_pos(n: Dictionary, rows: int) -> Vector2:
	if n["type"] == "boss":
		return Vector2(360, 160)
	var h: int = absi(hash(n["id"] + str(Run.data["seed"])))
	var jx := float(h % 41) - 20.0
	var jy := float((h / 41) % 31) - 15.0
	return Vector2(80 + int(n["col"]) * 140 + jx, 160 + (rows - 1 - int(n["row"])) * ROW_H + jy)


func _tap(node: Dictionary, can_go: bool) -> void:
	var info: Array = NODE_INFO.get(node["type"], ["?", ""])
	if not can_go:
		UI.tip(info[0], info[1], "res://assets/art/icons/node_%s.svg" % node["type"])
		return
	UI.main.enter_node(node)
