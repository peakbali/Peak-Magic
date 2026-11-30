extends "res://scripts/screens/base_screen.gd"
## Run over: victory or defeat, with stats and COIN earned (the meta shop
## that spends COIN is not in the prototype).


func build() -> void:
	var won: bool = args.get("won", false)
	add_bg("res://assets/art/bg/act4.svg" if won else "res://assets/art/bg/act3.svg", 0.6)
	var d := Run.data
	var v := column(160, 40, 60)
	v.add_child(UI.label("GRADUATED!" if won else "Knocked out...", 64, UI.YELLOW if won else UI.RED, 14))
	var story := "Cleverdore's exam plan is ruined. The whole school throws a feast for you!" if won else "You wake up in the hospital wing. Maybe next year..."
	var sl := UI.label(story, 26, Color.WHITE, 6)
	sl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	v.add_child(sl)
	if not d.is_empty():
		var stats: Dictionary = d["stats"]
		var coin := int(d["floor"]) * 2 + int(stats["elites"]) * 5 + int(stats["bosses"]) * 15 + (50 if won else 0)
		var p := UI.panel(UI.PAPER)
		p.add_child(UI.text_block("Name: %s\nOrigin: %s   House: %s\nReached: %s, floor %d\nFights won: %d   Elites: %d   Bosses: %d\nDeck size: %d   Relics: %d\n\nCOIN earned: %d (meta shop coming later)" % [
			d.get("name", ""), GameData.origins()[d["origin"]]["name"], GameData.houses().get(d.get("house", ""), {}).get("name", "-"),
			Run.act_info()["name"], int(d["floor"]), int(stats["fights"]), int(stats["elites"]), int(stats["bosses"]),
			d["deck"].size(), d["relics"].size(), coin], 24))
		v.add_child(p)
	Run.end_run()
	var spacer := Control.new()
	spacer.size_flags_vertical = Control.SIZE_EXPAND_FILL
	v.add_child(spacer)
	v.add_child(UI.button("Back to title", func(): UI.goto("title"), UI.YELLOW, 32))
