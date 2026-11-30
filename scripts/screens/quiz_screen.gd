extends "res://scripts/screens/base_screen.gd"
## Sorting quiz before the Act 1 boss: 1 question, 4 obvious answers, one per
## house. You get your house starter card.


func build() -> void:
	add_bg("res://assets/art/bg/sorting.svg", 0.3)
	var qs := GameData.quiz()
	var q: Dictionary = Run.pick(qs)
	var v := column(120, 40, 40)
	v.add_child(UI.label("The Sorting", 56, UI.YELLOW, 12))
	var hat := UI.icon_rect("res://assets/art/ui/sorting_hat.svg", 260)
	v.add_child(hat)
	var tw := hat.create_tween().set_loops()
	tw.tween_property(hat, "rotation", 0.06, 0.6)
	tw.tween_property(hat, "rotation", -0.06, 0.6)
	var ql := UI.label(q["q"], 32, Color.WHITE, 8)
	ql.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	v.add_child(ql)
	var houses: Array = q["a"].keys()
	for i in range(houses.size() - 1, 0, -1):
		var j := Run.rng.randi_range(0, i)
		var tmp = houses[i]
		houses[i] = houses[j]
		houses[j] = tmp
	for h in houses:
		var hd: Dictionary = GameData.houses()[h]
		var hid: String = h
		var b := UI.button(q["a"][h], func(): _sorted(hid), Color(hd["color"]).lightened(0.35), 26)
		b.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		b.custom_minimum_size = Vector2(0, 90)
		v.add_child(b)


func _sorted(h: String) -> void:
	Run.data["house"] = h
	var starter: String = GameData.cfg()["house_starters"][h]
	Run.add_card(starter)
	Run.save()
	var hd: Dictionary = GameData.houses()[h]
	await UI.choose("%s!" % hd["name"].to_upper(), "\"%s\"\n\n%s\nHead of house: %s\n\nYou gain %s. More %s cards appear from Act 2." % [hd["motto"], hd["mechanic"], hd["head"], GameData.card(starter)["name"], hd["name"]], ["To the boss!"])
	UI.main.after_quiz()
