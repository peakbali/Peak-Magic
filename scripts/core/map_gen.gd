class_name MapGen
extends RefCounted
## Seeded branching map for one act (workbook v5 section 2).
## Rows go bottom (0) to top. Several paths start at the bottom, wander up,
## and all end at a rest site row, then the boss.
## Node mix: combats, 2 elites, events, 1+ shop, lessons, forbidden magic in
## Acts 2 and 3, a guaranteed familiar event row in Act 1, rest before boss.

const COLS := 5


static func generate(act: int, seed_value: int, rows: int) -> Dictionary:
	var rng := RandomNumberGenerator.new()
	rng.seed = seed_value * 31 + act * 7919
	var nodes := {}
	if act == 4:
		nodes["r0c2"] = {"id": "r0c2", "row": 0, "col": 2, "type": "shop", "next": ["boss"]}
		nodes["boss"] = {"id": "boss", "row": 1, "col": 2, "type": "boss", "next": []}
		return {"act": act, "rows": 2, "nodes": nodes}
	# Walk 4 paths upward
	var starts := []
	while starts.size() < 4:
		starts.append(rng.randi_range(0, COLS - 1))
	# make sure at least 2 different starting columns
	if starts.count(starts[0]) == starts.size():
		starts[1] = (starts[0] + 2) % COLS
	for s in starts:
		var col: int = s
		for r in rows:
			var id := "r%dc%d" % [r, col]
			if not nodes.has(id):
				nodes[id] = {"id": id, "row": r, "col": col, "type": "", "next": []}
			if r == rows - 1:
				if not nodes[id]["next"].has("boss"):
					nodes[id]["next"].append("boss")
				break
			var ncol: int = clamp(col + rng.randi_range(-1, 1), 0, COLS - 1)
			var nid := "r%dc%d" % [r + 1, ncol]
			if not nodes[id]["next"].has(nid):
				nodes[id]["next"].append(nid)
			col = ncol
	nodes["boss"] = {"id": "boss", "row": rows, "col": 2, "type": "boss", "next": []}
	# Assign types
	var by_row := {}
	for n in nodes.values():
		if n["id"] == "boss":
			continue
		if not by_row.has(n["row"]):
			by_row[n["row"]] = []
		by_row[n["row"]].append(n)
	for n in by_row[0]:
		n["type"] = "combat"
	for n in by_row[rows - 1]:
		n["type"] = "rest"
	if act == 1 and by_row.has(2):
		for n in by_row[2]:
			n["type"] = "event"
	var free := func(lo: int, hi: int) -> Array:
		var out := []
		for r in range(lo, hi + 1):
			if by_row.has(r):
				for n in by_row[r]:
					if n["type"] == "":
						out.append(n)
		return out
	var place := func(kind: String, count: int, lo: int, hi: int) -> void:
		for i in count:
			var cands: Array = free.call(lo, hi)
			if cands.is_empty():
				return
			cands[rng.randi_range(0, cands.size() - 1)]["type"] = kind
	place.call("elite", 2, 4, rows - 2)
	place.call("shop", 1, 3, rows - 3)
	place.call("lesson", 2, 1, rows - 3)
	if act >= 2:
		place.call("forbidden", 1, 3, rows - 2)
	if rng.randi_range(0, 1) == 1:
		place.call("shop", 1, 2, rows - 2)
	for n in free.call(1, rows - 2):
		var roll := rng.randi_range(1, 100)
		n["type"] = "combat" if roll <= 58 else "event"
	return {"act": act, "rows": rows + 1, "nodes": nodes}
