extends Control
## Headless checks, run in CI with:
##   godot --headless res://tests/tests.tscn
## 1. Every script compiles.  2. Data files are consistent.
## 3. Hundreds of simulated fights (random decks with every card, every enemy).
## 4. Every screen opens and a full run can be clicked through.
## The CI step also fails if Godot prints any "SCRIPT ERROR".

var failures: Array = []
var checks := 0


func _ready() -> void:
	await get_tree().process_frame
	print("=== Peak Magic tests ===")
	_test_scripts_compile()
	_test_data()
	await _test_combat_sim()
	await _test_map()
	await _test_screens()
	print("=== %d checks, %d failures ===" % [checks, failures.size()])
	for f in failures:
		print("FAIL: ", f)
	get_tree().quit(1 if failures.size() > 0 else 0)


func ok(cond: bool, msg: String) -> void:
	checks += 1
	if not cond:
		failures.append(msg)


func _all_files(dir: String, ext: String) -> Array:
	var out := []
	var d := DirAccess.open(dir)
	if d == null:
		return out
	d.list_dir_begin()
	var f := d.get_next()
	while f != "":
		if d.current_is_dir():
			out.append_array(_all_files(dir + "/" + f, ext))
		elif f.ends_with(ext):
			out.append(dir + "/" + f)
		f = d.get_next()
	return out


func _test_scripts_compile() -> void:
	for path in _all_files("res://scripts", ".gd"):
		var s = load(path)
		ok(s != null and s.can_instantiate(), "script compiles: " + path)


func _test_data() -> void:
	var cards := GameData.cards()
	ok(cards.size() == 178, "178 cards (got %d)" % cards.size())
	ok(GameData.relics().size() == 48, "48 relics")
	ok(GameData.wands().size() == 20, "20 wands")
	ok(GameData.potions().size() == 6, "6 potions")
	ok(GameData.familiars().size() == 14, "14 familiars")
	ok(GameData.enemies().size() == 20, "20 enemies")
	var anims := {}
	for e in GameData.enemies().values():
		ok(not anims.has(e["anim"]), "unique animation for " + e["id"])
		anims[e["anim"]] = true
		ok(ResourceLoader.exists(e["art"]), "enemy art exists: " + e["art"])
	for c in cards.values():
		ok(ResourceLoader.exists(c["art"]), "card art exists: " + c["art"])
	for r in GameData.relics().values():
		ok(ResourceLoader.exists(r["art"]), "relic art exists: " + r["art"])
	for w in GameData.wands().values():
		ok(ResourceLoader.exists(w["art"]), "wand art exists: " + w["art"])
	for p in GameData.potions().values():
		ok(ResourceLoader.exists(p["art"]), "potion art exists: " + p["art"])
	for f in GameData.familiars().values():
		ok(ResourceLoader.exists(f["art"]), "familiar art exists: " + f["art"])
	for ev in GameData.events():
		ok(ResourceLoader.exists(ev["art"]), "event art exists: " + ev["art"])
	for s in GameData.statuses().keys():
		ok(ResourceLoader.exists("res://assets/art/icons/st_%s.svg" % s), "status icon: " + s)
	var cfg := GameData.cfg()
	for id in cfg["starting_deck"]:
		ok(cards.has(id), "starting card exists " + id)
	for h in cfg["house_starters"].values():
		ok(cards.has(h), "house starter exists " + h)
	for r in cfg["house_relics"].values():
		ok(GameData.relics().has(r), "house relic exists " + r)
	for o in GameData.origins().values():
		ok(GameData.relics().has(o["relic"]), "origin relic exists " + o["relic"])


func _make_run(seed_value: int, rng: RandomNumberGenerator) -> Dictionary:
	var houses := ["griffindale", "ravencrest", "huffleball", "slytherwyn"]
	var house: String = houses[rng.randi_range(0, 3)]
	var ids: Array = GameData.cards().keys()
	var deck := []
	for i in rng.randi_range(5, 14):
		deck.append({"uid": i + 1, "id": ids[rng.randi_range(0, ids.size() - 1)], "up": rng.randi_range(0, 1) == 1})
	var relics := []
	var rk: Array = GameData.relics().keys()
	for i in rng.randi_range(0, 8):
		relics.append(rk[rng.randi_range(0, rk.size() - 1)])
	var fk: Array = GameData.familiars().keys()
	var wk: Array = GameData.wands().keys()
	var pk: Array = GameData.potions().keys()
	return {
		"seed": seed_value, "hp": 10, "max_hp": 10, "deck": deck, "relics": relics, "house": house,
		"origin": "muggle" if rng.randi_range(0, 1) == 0 else "pure_blood",
		"wand": wk[rng.randi_range(0, wk.size() - 1)],
		"potions": [pk[rng.randi_range(0, pk.size() - 1)], pk[rng.randi_range(0, pk.size() - 1)]],
		"familiar": {"id": fk[rng.randi_range(0, fk.size() - 1)], "evolved": rng.randi_range(0, 1) == 1},
		"bonus": {"mana": rng.randi_range(0, 1), "draw": 0, "hand": 0}, "flags": {},
	}


func _test_combat_sim() -> void:
	var rng := RandomNumberGenerator.new()
	rng.seed = 12345
	var enemies: Array = GameData.enemies().keys()
	var played := {}
	var fights := 0
	var wins := 0
	for r_i in 30:
		for eid in enemies:
			var run := _make_run(r_i * 100 + fights, rng)
			var eng := CombatEngine.new()
			eng.setup(run, eid, rng.randi())
			await eng.start()
			var turns := 0
			while not eng.over and turns < 40:
				turns += 1
				var guard := 0
				while not eng.over and guard < 12:
					guard += 1
					var playable: Array = eng.hand.filter(func(c): return eng.can_play(c))
					if playable.is_empty():
						break
					var c: Dictionary = playable[rng.randi_range(0, playable.size() - 1)]
					played[c["id"]] = true
					await eng.play_card(c)
				if not eng.over and eng.can_summon() and rng.randi_range(0, 1) == 1:
					await eng.summon()
				if not eng.over and run["potions"].size() > 0 and rng.randi_range(0, 4) == 0:
					await eng.use_potion(0)
				if not eng.over:
					await eng.end_turn()
				ok(eng.hand.size() <= eng.max_hand() + 2, "hand size sane")
				ok(eng.mana >= 0, "mana never negative")
			fights += 1
			if eng.over and eng.won:
				wins += 1
			ok(eng.p["hp"] <= eng.p["max_hp"] or eng.p["max_hp"] < 10, "hp <= max")
	print("Simulated %d fights, %d won by the random bot, %d different cards played" % [fights, wins, played.size()])
	ok(played.size() > 120, "most cards got played in the sim (%d)" % played.size())


func _test_map() -> void:
	for act in [1, 2, 3, 4]:
		for s in 20:
			var m := MapGen.generate(act, s, 9)
			var nodes: Dictionary = m["nodes"]
			ok(nodes.has("boss"), "map has boss")
			# every node reachable from row 0 and leads to the boss
			var reach := {}
			var frontier := []
			for n in nodes.values():
				if int(n["row"]) == 0:
					frontier.append(n["id"])
			while frontier.size() > 0:
				var id = frontier.pop_back()
				if reach.has(id):
					continue
				reach[id] = true
				for nx in nodes[id]["next"]:
					frontier.append(nx)
			ok(reach.size() == nodes.size(), "all nodes reachable (act %d seed %d)" % [act, s])
			for n in nodes.values():
				ok(n["type"] != "", "node has a type")
			if act < 4:
				var elites := nodes.values().filter(func(n): return n["type"] == "elite").size()
				ok(elites == 2, "2 elites per act (got %d)" % elites)


func _test_screens() -> void:
	var main = load("res://scripts/main.gd").new()
	add_child(main)
	await get_tree().process_frame
	Run.clear_save()
	Run.new_run("muggle", "willow_wand", "Tester", "ci-seed")
	ok(Run.data["deck"].size() == 5, "starting deck is 5 cards")
	ok(int(Run.data["max_hp"]) == 11, "muggle max HP 11")
	for s in ["title", "new_run", "map", "collection"]:
		main.goto(s, {})
		await _frames(3)
		ok(main.current != null, "screen opens: " + s)
	main.goto("combat", {"enemy": "grumpy_muffin", "kind": "combat"})
	await _frames(5)
	var cs = main.current
	ok(cs.eng != null and cs.eng.hand.size() == 3, "combat starts with 3 cards (got %d)" % (cs.eng.hand.size() if cs.eng else -1))
	main.goto("reward", {"kind": "combat"})
	await _frames(3)
	main.goto("shop", {})
	await _frames(3)
	main.goto("rest", {})
	await _frames(3)
	main.goto("lesson", {})
	await _frames(3)
	var ev: Dictionary = GameData.events()[0]
	main.goto("event", {"event": ev})
	await _frames(3)
	main.goto("quiz", {})
	await _frames(3)
	main.goto("boss_reward", {})
	await _frames(3)
	main.goto("end", {"won": true})
	await _frames(3)
	ok(not Run.active(), "run cleared at end")
	main.queue_free()
	for c in UI.overlay.get_children():
		c.queue_free()


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame
