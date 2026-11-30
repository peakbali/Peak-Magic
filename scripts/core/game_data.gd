class_name GameData
extends RefCounted
## Loads every data/*.json file once and gives easy lookups.
## All game content (cards, relics, wands, potions, familiars, enemies,
## events, quiz, rules) lives in data/ so it can be edited without code.

static var _cache: Dictionary = {}


static func load_json(file: String) -> Variant:
	if _cache.has(file):
		return _cache[file]
	var path := "res://data/%s.json" % file
	var f := FileAccess.open(path, FileAccess.READ)
	if f == null:
		push_error("GameData: cannot open " + path)
		return {}
	var parsed = JSON.parse_string(f.get_as_text())
	if parsed == null:
		push_error("GameData: bad JSON in " + path)
		parsed = {}
	_cache[file] = parsed
	return parsed


static func _indexed(file: String) -> Dictionary:
	var key := file + "#idx"
	if _cache.has(key):
		return _cache[key]
	var out := {}
	var raw = load_json(file)
	if raw is Array:
		for item in raw:
			out[item["id"]] = item
	elif raw is Dictionary:
		for k in raw.keys():
			if str(k).begins_with("_"):
				continue
			var item = raw[k]
			if item is Dictionary:
				item["id"] = k
				out[k] = item
	_cache[key] = out
	return out


static func cfg() -> Dictionary:
	return load_json("config")


static func cards() -> Dictionary:
	return _indexed("cards")


static func relics() -> Dictionary:
	return _indexed("relics")


static func wands() -> Dictionary:
	return _indexed("wands")


static func potions() -> Dictionary:
	return _indexed("potions")


static func familiars() -> Dictionary:
	return _indexed("familiars")


static func enemies() -> Dictionary:
	var e := _indexed("enemies")
	for k in e.keys():
		if not e[k].has("art"):
			e[k]["art"] = "res://assets/art/enemies/%s.svg" % k
	return e


static func statuses() -> Dictionary:
	return load_json("statuses")


static func keywords() -> Dictionary:
	return load_json("keywords")


static func origins() -> Dictionary:
	return _indexed("origins")


static func houses() -> Dictionary:
	return _indexed("houses")


static func events() -> Array:
	return load_json("events").get("events", [])


static func quiz() -> Array:
	return load_json("quiz").get("questions", [])


static func card(id: String) -> Dictionary:
	return cards().get(id, {})


## Returns the card definition with its upgrade applied when inst.up is true.
static func eff_card(inst: Dictionary) -> Dictionary:
	var base: Dictionary = card(str(inst.get("id", "")))
	if base.is_empty():
		return {"id": "?", "name": "Missing card", "type": "jinx", "cost": -1, "hp_cost": 0, "text": "", "keywords": ["jinx"], "effects": [], "rarity": "common", "house": "neutral"}
	if not inst.get("up", false) or base.get("upgrade") == null:
		return base
	var d: Dictionary = base.duplicate(true)
	var u: Dictionary = base["upgrade"]
	d["name"] = base["name"] + "+"
	d["text"] = _upgrade_text(base, u)
	for k in ["effects", "cost", "hp_cost", "cost_mod"]:
		if u.has(k):
			d[k] = u[k]
	var kws: Array = d.get("keywords", []).duplicate()
	for k in u.get("add_kw", []):
		if not kws.has(k):
			kws.append(k)
	for k in u.get("drop_kw", []):
		kws.erase(k)
	d["keywords"] = kws
	d["upgraded"] = true
	return d


static func _upgrade_text(base: Dictionary, u: Dictionary) -> String:
	var t: String = str(u.get("text", ""))
	return base["text"] if t == "" else t


static func is_attack(def: Dictionary) -> bool:
	for op in def.get("effects", []):
		if op.get("op") == "damage":
			return true
		if op.get("op") == "repeat":
			for o in op.get("ops", []):
				if o.get("op") == "damage":
					return true
	return false


static func tex(path: String) -> Texture2D:
	## Loads art; missing files fall back to a placeholder so the game never crashes.
	if path != "" and ResourceLoader.exists(path):
		var t = load(path)
		if t is Texture2D:
			return t
	if ResourceLoader.exists("res://assets/art/ui/missing.svg"):
		return load("res://assets/art/ui/missing.svg")
	return null
