extends Control
## Root of the game. Swaps screens and holds the run flow:
## title -> new run -> map -> node (combat/event/shop/rest/lesson) -> rewards
## -> ... -> sorting quiz before the Act 1 boss -> boss -> boss reward -> next act
## -> Graduation (shop + final boss) -> victory.

const SCREENS := {
	"title": "res://scripts/screens/title_screen.gd",
	"new_run": "res://scripts/screens/new_run_screen.gd",
	"map": "res://scripts/screens/map_screen.gd",
	"combat": "res://scripts/screens/combat_screen.gd",
	"reward": "res://scripts/screens/reward_screen.gd",
	"boss_reward": "res://scripts/screens/boss_reward_screen.gd",
	"event": "res://scripts/screens/event_screen.gd",
	"shop": "res://scripts/screens/shop_screen.gd",
	"rest": "res://scripts/screens/rest_screen.gd",
	"lesson": "res://scripts/screens/lesson_screen.gd",
	"quiz": "res://scripts/screens/quiz_screen.gd",
	"end": "res://scripts/screens/end_screen.gd",
	"collection": "res://scripts/screens/collection_screen.gd",
}

var current: Control


func _ready() -> void:
	UI.main = self
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var bg := ColorRect.new()
	bg.color = Color("1a1028")
	UI.full_rect(bg)
	add_child(bg)
	goto("title")


func goto(screen: String, args := {}) -> void:
	if current:
		current.queue_free()
	var script = load(SCREENS[screen])
	current = script.new()
	add_child(current)
	current.setup(args)
	current.modulate.a = 0.0
	create_tween().tween_property(current, "modulate:a", 1.0, 0.18)


# ------------------------------------------------------------------ flow
func enter_node(node: Dictionary) -> void:
	Run.visit(node["id"])
	Run.save()
	match node["type"]:
		"combat":
			goto("combat", {"enemy": Run.enemy_for("combat"), "kind": "combat"})
		"elite":
			goto("combat", {"enemy": Run.enemy_for("elite"), "kind": "elite"})
		"boss":
			if int(Run.data["act"]) == 1 and Run.data.get("house", "") == "":
				goto("quiz", {})
			else:
				goto("combat", {"enemy": Run.enemy_for("boss"), "kind": "boss"})
		"event", "forbidden":
			var ev := Run.pick_event(node["type"])
			if ev.is_empty():
				goto("map")
			else:
				goto("event", {"event": ev})
		"shop":
			goto("shop", {})
		"rest":
			goto("rest", {})
		"lesson":
			goto("lesson", {})
		_:
			goto("map")


func after_quiz() -> void:
	goto("combat", {"enemy": Run.enemy_for("boss"), "kind": "boss"})


func after_combat(won: bool, kind: String, reward := "") -> void:
	if not won:
		goto("end", {"won": false})
		return
	Run.data["stats"]["fights"] = int(Run.data["stats"]["fights"]) + 1
	if kind == "elite":
		Run.data["stats"]["elites"] = int(Run.data["stats"]["elites"]) + 1
	if kind == "boss" and int(Run.data["act"]) == 4:
		goto("end", {"won": true})
		return
	Run.save()
	goto("reward", {"kind": kind, "reward": reward})


func after_reward(kind: String) -> void:
	if kind == "boss":
		goto("boss_reward", {})
	else:
		Run.save()
		goto("map")


func next_act() -> void:
	var act := int(Run.data["act"]) + 1
	Run.data["hp"] = Run.data["max_hp"]  # heal 100% after each act
	Run.start_act(act)
	Run.save()
	goto("map")
