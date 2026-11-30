extends Node
## Autoload "Run": the current run (deck, HP, gold, relics, map...) as one
## plain Dictionary so it can be saved to JSON and resumed.

const SAVE_PATH := "user://run_save.json"

var data: Dictionary = {}
var rng := RandomNumberGenerator.new()


func active() -> bool:
	return not data.is_empty()


func new_run(origin: String, wand: String, hero_name: String, seed_text: String) -> void:
	var cfg := GameData.cfg()
	var seed_value: int = seed_text.hash() if seed_text.strip_edges() != "" else int(Time.get_unix_time_from_system() * 1000) % 2147483647
	rng.seed = seed_value
	var o: Dictionary = GameData.origins()[origin]
	var max_hp: int = int(cfg["start_hp"]) + int(o.get("max_hp", 0))
	data = {
		"version": 1, "seed": seed_value, "seed_text": seed_text if seed_text != "" else str(seed_value),
		"name": hero_name, "origin": origin, "wand": wand, "house": "",
		"hp": max_hp, "max_hp": max_hp, "gold": int(cfg["gold"]["start"]),
		"deck": [], "relics": [o["relic"]], "potions": [], "familiar": {},
		"bonus": {"mana": 0, "draw": 0, "hand": 0}, "bonus_taken": {"mana": 0, "draw": 0, "hand": 0},
		"act": 1, "map": {}, "pos": "", "visited": [], "floor": 0,
		"flags": {}, "events_seen": [], "shop_uses": {"remove": 0, "upgrade": 0},
		"uid": 1, "stats": {"fights": 0, "elites": 0, "bosses": 0}, "rewards_this_act": 0,
	}
	for id in cfg["starting_deck"]:
		add_card(id)
	var commons := card_pool("neutral", ["common"], false)
	for i in int(cfg["starting_random_commons"]):
		add_card(pick(commons))
	start_act(1)
	save()


func start_act(act: int) -> void:
	var cfg := GameData.cfg()
	data["act"] = act
	var rows := int(cfg["acts"][act - 1]["rows"])
	data["map"] = MapGen.generate(act, int(data["seed"]), rows)
	data["pos"] = ""
	data["visited"] = []
	data["rewards_this_act"] = 0
	data["shop_uses"] = {"remove": 0, "upgrade": 0}


func act_info() -> Dictionary:
	return GameData.cfg()["acts"][int(data["act"]) - 1]


# ------------------------------------------------------------------ save
func save() -> void:
	if data.is_empty():
		return
	data["rng_state"] = rng.state
	var f := FileAccess.open(SAVE_PATH, FileAccess.WRITE)
	if f:
		f.store_string(JSON.stringify(data))


func has_save() -> bool:
	return FileAccess.file_exists(SAVE_PATH)


func load_save() -> bool:
	var f := FileAccess.open(SAVE_PATH, FileAccess.READ)
	if f == null:
		return false
	var d = JSON.parse_string(f.get_as_text())
	if not d is Dictionary:
		return false
	data = _fix_ints(d)
	rng.seed = int(data["seed"])
	if data.has("rng_state"):
		rng.state = int(data["rng_state"])
	return true


## JSON turns every number into a float; turn whole numbers back into ints.
func _fix_ints(v):
	if v is Dictionary:
		for k in v.keys():
			v[k] = _fix_ints(v[k])
	elif v is Array:
		for i in v.size():
			v[i] = _fix_ints(v[i])
	elif v is float and v == floor(v):
		return int(v)
	return v


func clear_save() -> void:
	if FileAccess.file_exists(SAVE_PATH):
		DirAccess.remove_absolute(ProjectSettings.globalize_path(SAVE_PATH))


func end_run() -> void:
	clear_save()
	data = {}


# ------------------------------------------------------------------ deck
func add_card(id: String, up := false) -> Dictionary:
	data["uid"] = int(data["uid"]) + 1
	var inst := {"uid": int(data["uid"]), "id": id, "up": up}
	data["deck"].append(inst)
	return inst


func remove_card(uid: int) -> void:
	for c in data["deck"]:
		if int(c["uid"]) == uid:
			data["deck"].erase(c)
			return


func upgrade_card(uid: int) -> void:
	for c in data["deck"]:
		if int(c["uid"]) == uid:
			c["up"] = true


func upgradable() -> Array:
	return data["deck"].filter(func(c): return not c["up"] and GameData.card(c["id"]).get("upgrade") != null)


func pick(arr: Array):
	if arr.is_empty():
		return null
	return arr[rng.randi_range(0, arr.size() - 1)]


func card_pool(house: String, rarities: Array, include_house := true) -> Array:
	var out := []
	for c in GameData.cards().values():
		if c["type"] == "jinx" or c["rarity"] == "mythic":
			continue
		if not rarities.has(c["rarity"]):
			continue
		var h: String = c["house"]
		if house == "any":
			if h == "neutral" or (include_house and h == data.get("house", "") and int(data.get("act", 1)) >= 2):
				out.append(c["id"])
		elif h == house:
			out.append(c["id"])
	return out


func roll_rarity(kind: String) -> String:
	var odds: Dictionary = GameData.cfg()["reward_odds"][kind]
	var total := 0
	for k in odds:
		total += int(odds[k])
	var r := rng.randi_range(1, total)
	for k in odds:
		r -= int(odds[k])
		if r <= 0:
			return k
	return "common"


## Card reward choices (ids). kind: combat / elite / boss.
func card_choices(kind: String, count: int, house := "any", force_rarity := "") -> Array:
	var out := []
	var guard := 0
	while out.size() < count and guard < 200:
		guard += 1
		var rar := force_rarity if force_rarity != "" else roll_rarity(kind)
		var pool := card_pool(house, [rar])
		pool = pool.filter(func(id): return not out.has(id))
		if pool.is_empty():
			continue
		out.append(pick(pool))
	return out


func mythic_choices(count: int) -> Array:
	var pool := []
	for c in GameData.cards().values():
		if c["rarity"] == "mythic" and (c["house"] == "neutral" or c["house"] == data.get("house", "")):
			pool.append(c["id"])
	var out := []
	while out.size() < min(count, pool.size()):
		var id = pick(pool)
		if not out.has(id):
			out.append(id)
	return out


# ------------------------------------------------------------------ relics, potions, familiars
func mod(key: String) -> int:
	var total := 0
	var srcs := []
	for rid in data.get("relics", []):
		var r = GameData.relics().get(rid)
		if r:
			srcs.append(r["effects"])
	var w = GameData.wands().get(data.get("wand", ""))
	if w:
		srcs.append(w["effects"])
	var o = GameData.origins().get(data.get("origin", ""))
	if o:
		srcs.append(o.get("effects", []))
	for ops in srcs:
		for op in ops:
			if op.get("op") == "mod" and op.get("key") == key:
				total += int(op["value"])
	return total


func relic_choices(pool_name: String, count: int) -> Array:
	var cands := []
	for r in GameData.relics().values():
		if data["relics"].has(r["id"]):
			continue
		if r["pool"] != pool_name:
			continue
		var link: String = r.get("link", "any")
		if link != "any" and link != data.get("house", "") and not (link in ["griffindale", "ravencrest", "huffleball", "slytherwyn"] and data.get("house", "") == ""):
			continue
		cands.append(r["id"])
	var out := []
	while out.size() < min(count, cands.size()):
		var id = pick(cands)
		if not out.has(id):
			out.append(id)
	return out


func add_relic(id: String) -> void:
	if data["relics"].has(id):
		return
	data["relics"].append(id)
	var r = GameData.relics().get(id)
	if r == null:
		return
	for op in r["effects"]:
		match op.get("op"):
			"max_hp":
				data["max_hp"] = int(data["max_hp"]) + int(op["amount"])
				data["hp"] = int(data["hp"]) + int(op["amount"])
			"upgrade_random":
				var ups := upgradable()
				for i in int(op["amount"]):
					if ups.is_empty():
						break
					var c = pick(ups)
					ups.erase(c)
					c["up"] = true


func potion_slots() -> int:
	return int(GameData.cfg()["potion_slots"]) + mod("potion_slots")


func add_potion(id: String) -> bool:
	if data["potions"].size() >= potion_slots():
		return false
	data["potions"].append(id)
	return true


func random_potion() -> String:
	var r := rng.randi_range(1, 100)
	var rar := "common" if r <= 60 else ("uncommon" if r <= 90 else "rare")
	var pool := []
	for p in GameData.potions().values():
		if p["rarity"] == rar:
			pool.append(p["id"])
	if pool.is_empty():
		pool = GameData.potions().keys()
	return pick(pool)


func familiar_choices(count: int) -> Array:
	var all: Array = GameData.familiars().keys()
	var out := []
	while out.size() < min(count, all.size()):
		var id = pick(all)
		if not out.has(id) and id != data.get("familiar", {}).get("id", ""):
			out.append(id)
	return out


func heal(n: int) -> void:
	data["hp"] = min(int(data["max_hp"]), int(data["hp"]) + n)


func gain_gold(n: int) -> void:
	data["gold"] = max(0, int(data["gold"]) + n)


# ------------------------------------------------------------------ map
func current_map() -> Dictionary:
	return data["map"]


func available_nodes() -> Array:
	var nodes: Dictionary = data["map"]["nodes"]
	if data["pos"] == "":
		return nodes.values().filter(func(n): return int(n["row"]) == 0).map(func(n): return n["id"])
	return nodes[data["pos"]]["next"]


func visit(id: String) -> Dictionary:
	data["pos"] = id
	data["visited"].append(id)
	data["floor"] = int(data["floor"]) + 1
	return data["map"]["nodes"][id]


func enemy_for(kind: String) -> String:
	var act := int(data["act"])
	if kind == "boss":
		return act_info()["boss"]
	var tier := "elite" if kind == "elite" else "normal"
	var cands := []
	for e in GameData.enemies().values():
		if int(e["act"]) == act and e["tier"] == tier:
			cands.append(e["id"])
	# Avoid the same enemy twice in a row
	var last: String = data["flags"].get("last_enemy", "")
	if cands.size() > 1:
		cands.erase(last)
	var id = pick(cands)
	data["flags"]["last_enemy"] = id
	return id


func pick_event(node_type: String) -> Dictionary:
	var act := int(data["act"])
	var evs := GameData.events()
	if node_type == "forbidden":
		var f := evs.filter(func(ev): return ev["pool"] == "forbidden" and ev["acts"].has(act))
		return f[0] if f.size() > 0 else {}
	# Act 1: first event is the guaranteed familiar event
	if act == 1 and not data["flags"].get("familiar_event_done", false):
		data["flags"]["familiar_event_done"] = true
		for ev in evs:
			if ev["pool"] == "familiar":
				return ev
	var cands := []
	for ev in evs:
		if not ev["acts"].has(act) or data["events_seen"].has(ev["id"]):
			continue
		var pool: String = ev["pool"]
		if pool in ["forbidden", "familiar"]:
			continue
		if pool.begins_with("house:") and (act < 2 or pool.substr(6) != data.get("house", "")):
			continue
		if pool.begins_with("origin:") and pool.substr(7) != data["origin"]:
			continue
		cands.append(ev)
	if cands.is_empty():
		# all seen: allow repeats of neutral ones
		cands = evs.filter(func(ev): return ev["pool"] == "neutral" and ev["acts"].has(act))
	var ev = pick(cands)
	if ev:
		data["events_seen"].append(ev["id"])
	return ev if ev else {}


func price(base: int) -> int:
	return int(round(base * (100 - mod("shop_discount")) / 100.0))
