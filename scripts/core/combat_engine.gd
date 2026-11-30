class_name CombatEngine
extends RefCounted
## All combat rules, with no visuals. The combat screen listens to the
## signals to animate; the headless tests drive it directly.
##
## Rules follow workbook v5 section 1: 2 mana on turn 1 then +1 per turn with
## carry-over, draw 1 if hand >= 2 else draw up to 3, full hand skips the draw,
## Block clears at the start of your turn, armor stays, 1 enemy per fight.

signal changed
signal fx(kind: String, data: Dictionary)
signal ended(won: bool)

const NEG_STATUSES := ["burn", "poison", "bleed", "cursed", "weak", "exposed", "frail", "stun", "paralyze", "web"]
const TURN_TEMP := ["next_attack", "double_damage"]

var cfg: Dictionary
var run: Dictionary
var rng := RandomNumberGenerator.new()

var p := {"hp": 10, "max_hp": 10, "block": 0, "armor": 0, "st": {}}
var e := {"hp": 1, "max_hp": 1, "block": 0, "armor": 0, "st": {}}
var enemy_id := ""
var edef: Dictionary = {}
var phase := -1
var pattern_i := 0
var intents: Array = []  # queue: [current, next]
var enemy_turn := 0
var enemy_lost := 0

var draw_pile: Array = []
var hand: Array = []
var discard: Array = []
var vanished: Array = []
var mana := 0
var turn := 0
var mods := {}
var powers: Array = []
var tf := {}  # per-turn flags
var ff := {}  # per-fight flags
var familiar := {}
var last_played: Dictionary = {}
var over := false
var won := false
var log_lines: Array = []
var _uid := 100000

## chooser(kind: String, cards: Array, count: int, title: String) -> Array of indices
var chooser: Callable = func(_k, _c, count, _t): return range(count)
## pacer(seconds) -> awaited between enemy steps so animations can play
var pacer: Callable = func(_s): return null


func setup(run_state: Dictionary, enemy: String, seed_value: int) -> void:
	cfg = GameData.cfg()
	run = run_state
	rng.seed = seed_value
	enemy_id = enemy
	edef = GameData.enemies()[enemy]
	e = {"hp": int(edef["hp"]), "max_hp": int(edef["hp"]), "block": 0, "armor": int(edef.get("start_armor", 0)), "st": {}}
	p = {"hp": int(run["hp"]), "max_hp": int(run["max_hp"]), "block": 0, "armor": 0, "st": {}}
	mods = {}
	powers = []
	ff = {"hp_paid": 0, "cursed_lost": 0}
	# Relics, wand and origin: register their combat effects
	for src in _run_sources():
		for op in src:
			if op.get("op") in ["power", "mod"]:
				_exec_static(op)
	# Familiar
	familiar = {}
	if run.get("familiar", {}).has("id"):
		var fdef = GameData.familiars().get(run["familiar"]["id"], {})
		if not fdef.is_empty():
			familiar = {"id": fdef["id"], "def": fdef, "evolved": run["familiar"].get("evolved", false), "turns_left": 0, "cooldown": 0}
	# Deck
	draw_pile = []
	for c in run["deck"]:
		var inst: Dictionary = c.duplicate()
		inst["free"] = false
		inst["channel"] = false
		draw_pile.append(inst)
	_shuffle(draw_pile)
	# Ready cards go on top so they are in the first hand
	var ready: Array = draw_pile.filter(func(c): return GameData.eff_card(c).get("keywords", []).has("ready"))
	for c in ready:
		draw_pile.erase(c)
		draw_pile.push_front(c)
	hand = []
	discard = []
	vanished = []
	mana = 0
	turn = 0
	intents = []
	_roll_intents()


func _run_sources() -> Array:
	var out := []
	for rid in run.get("relics", []):
		var r = GameData.relics().get(rid)
		if r:
			out.append(r["effects"])
	var w = GameData.wands().get(run.get("wand", ""))
	if w:
		out.append(w["effects"])
	var o = GameData.origins().get(run.get("origin", ""))
	if o:
		out.append(o.get("effects", []))
	return out


func start() -> void:
	_log("A wild %s appears!" % edef["name"])
	await _player_turn_start()


# ------------------------------------------------------------------ helpers
func m(key: String) -> int:
	return int(mods.get(key, 0))


func st(who: Dictionary, s: String) -> int:
	return int(who["st"].get(s, 0))


func _set_st(who: Dictionary, s: String, v: int) -> void:
	if v <= 0:
		who["st"].erase(s)
	else:
		who["st"][s] = v


func _log(t: String) -> void:
	log_lines.append(t)
	fx.emit("log", {"text": t})


func _shuffle(a: Array) -> void:
	for i in range(a.size() - 1, 0, -1):
		var j := rng.randi_range(0, i)
		var tmp = a[i]
		a[i] = a[j]
		a[j] = tmp


func rnd(a: int, b: int) -> int:
	return rng.randi_range(a, b)


func max_hand() -> int:
	var bonus := int(run.get("bonus", {}).get("hand", 0))
	return max(1, int(cfg["max_hand"]) + bonus + m("max_hand") - st(p, "web"))


func is_brave() -> bool:
	return p["hp"] * 2 <= p["max_hp"]


func familiar_active() -> bool:
	return not familiar.is_empty() and int(familiar["turns_left"]) > 0


func card_cost(inst: Dictionary) -> int:
	var d := GameData.eff_card(inst)
	var c := int(d.get("cost", 0))
	if c < 0:
		return 0
	if d.get("x_cost", false):
		return 0
	if inst.get("free", false) or m("free_cards") > 0:
		return 0
	var cm = d.get("cost_mod")
	if cm is Dictionary and cm.get("if") == "brave" and is_brave():
		c += int(cm["amount"])
	if m("first_card_free") > 0 and not ff.get("first_card_done", false):
		return 0
	if d["type"] == "spell" and m("first_spell_discount") > 0 and not ff.get("first_spell_done", false):
		c -= m("first_spell_discount")
	if d["type"] == "growth":
		c -= m("growth_discount")
	if d.get("keywords", []).has("echo") and m("first_echo_free") > 0 and not ff.get("first_echo_done", false):
		return 0
	c -= m("cost_minus")
	return max(0, c)


func card_hp_cost(inst: Dictionary) -> int:
	var d := GameData.eff_card(inst)
	var h := int(d.get("hp_cost", 0))
	if h <= 0:
		return 0
	if m("first_ritual_free") > 0 and not ff.get("first_ritual_done", false):
		return 0
	return max(0, h - m("ritual_discount"))


func can_play(inst: Dictionary) -> bool:
	if over or not tf.get("player_turn", false):
		return false
	var d := GameData.eff_card(inst)
	if d["type"] == "jinx" or int(d.get("cost", 0)) < 0 and not d.get("x_cost", false):
		return false
	if card_cost(inst) > mana:
		return false
	var h := card_hp_cost(inst)
	if h > 0 and p["hp"] <= h:
		return false
	return true


func new_uid() -> int:
	_uid += 1
	return _uid


# ------------------------------------------------------------------ expressions & conditions
func _vars(ctx: Dictionary) -> Dictionary:
	var debuffs := 0
	for s in NEG_STATUSES:
		if st(e, s) > 0:
			debuffs += 1
	return {
		"block": p["block"], "armor": p["armor"], "fury": st(p, "fury"), "power": st(p, "power"),
		"enemy_burn": st(e, "burn"), "enemy_poison": st(e, "poison"), "enemy_bleed": st(e, "bleed"),
		"enemy_debuffs": debuffs, "mana": mana, "played": int(ctx.get("played", 0)),
		"hp_paid": int(ff["hp_paid"]), "x": int(ctx.get("x", 0)), "missing_hp": p["max_hp"] - p["hp"],
	}


func num(v, ctx: Dictionary) -> int:
	if v is int or v is float:
		return int(v)
	var ex := Expression.new()
	var vars := _vars(ctx)
	if ex.parse(str(v), PackedStringArray(vars.keys())) != OK:
		push_error("Bad expression: %s" % v)
		return 0
	var r = ex.execute(vars.values(), self)
	if ex.has_execute_failed():
		push_error("Expression failed: %s" % v)
		return 0
	return int(r)


func cond(c: String, ctx: Dictionary) -> bool:
	if c == "":
		return true
	if c == "first_cast":
		return ctx.get("first_cast", false)
	if c == "channeled":
		return ctx.get("channeled", false)
	if c == "brave":
		return is_brave()
	if c == "together":
		return familiar_active()
	if c == "attacked":
		return tf.get("attacked", false)
	if c.begins_with("overflow:"):
		return mana + m("overflow_bonus") >= int(c.split(":")[1])
	if c.begins_with("enemy:"):
		return st(e, c.split(":")[1]) > 0
	push_warning("Unknown condition " + c)
	return false


# ------------------------------------------------------------------ effects
func _exec_static(op: Dictionary) -> void:
	match op["op"]:
		"mod":
			mods[op["key"]] = m(op["key"]) + int(op["value"])
		"power":
			var pw: Dictionary = op.duplicate(true)
			pw["fired"] = 0
			powers.append(pw)


func run_ops(ops: Array, ctx: Dictionary) -> void:
	for op in ops:
		if over:
			return
		await run_op(op, ctx)


func run_op(op: Dictionary, ctx: Dictionary) -> void:
	var c: String = str(op.get("if", ""))
	var ok := cond(c, ctx)
	if c != "" and not ok and not op.has("alt"):
		return
	var amount := num(op.get("amount", 0), ctx)
	if c != "" and ok and op.has("alt"):
		amount = num(op["alt"], ctx)
	amount += int(ctx.get("bonus", 0)) if op.get("op") in ["damage", "hit", "block", "armor", "apply", "gain", "heal"] and amount > 0 else 0
	if ctx.has("mult") and amount > 0:
		amount = int(round(amount * float(ctx["mult"])))
	match op["op"]:
		"damage":
			var times := num(op.get("times", 1), ctx)
			for i in times:
				if over:
					return
				await attack_enemy(amount, ctx)
		"hit":
			await damage_enemy(amount, false)
		"block":
			gain_block(amount, ctx)
		"armor":
			gain_armor(amount)
		"apply":
			await apply_status(e, op["status"], amount)
		"gain":
			await apply_status(p, op["status"], amount)
		"draw":
			await draw_cards(amount, op.get("free", false))
		"mana":
			mana = max(0, mana + amount)
			fx.emit("mana", {"amount": amount})
		"heal":
			heal_player(amount)
		"lose_hp":
			await lose_hp(amount, "self")
		"foresight":
			await foresight(amount)
		"bond":
			await bond(amount)
		"familiar_act":
			await familiar_act()
		"familiar_cooldown":
			if not familiar.is_empty():
				familiar["cooldown"] = max(0, int(familiar["cooldown"]) - amount)
		"repeat":
			for i in num(op.get("times", 1), ctx):
				await run_ops(op["ops"], ctx)
		"power", "mod":
			_exec_static(op)
			fx.emit("power", {"text": ctx.get("name", "")})
		"discard_choose":
			if hand.size() > 0:
				var pick: Array = await chooser.call("discard", hand.duplicate(), min(amount, hand.size()), "Discard a card")
				var chosen := []
				for i in pick:
					chosen.append(hand[i])
				for cdi in chosen:
					hand.erase(cdi)
					discard.append(cdi)
		"recall_hand", "recall_top":
			if discard.size() > 0:
				var pick: Array = await chooser.call("recall", discard.duplicate(), 1, "Choose a card from your discard pile")
				if pick.size() > 0:
					var ci = discard[pick[0]]
					discard.remove_at(pick[0])
					if op["op"] == "recall_hand" and hand.size() < max_hand():
						hand.append(ci)
					else:
						draw_pile.push_front(ci)
		"replay_last":
			if not last_played.is_empty():
				var d := GameData.eff_card(last_played)
				_log("Copycat replays %s" % d["name"])
				await run_ops(d.get("effects", []), {"card": last_played, "name": d["name"], "played": tf.get("played", 0)})
		"clear_enemy":
			_set_st(e, op["status"], 0)
		"cleanse":
			for s in op.get("statuses", []):
				if s == "all_negative":
					for n in NEG_STATUSES:
						_set_st(p, n, 0)
				else:
					_set_st(p, s, 0)
			fx.emit("status", {"who": "player"})
		"transform_hand":
			var pool := []
			for cd in GameData.cards().values():
				if cd["house"] == op.get("house", "neutral") and cd["type"] != "jinx" and cd["rarity"] != "mythic":
					pool.append(cd["id"])
			var others: Array = hand.filter(func(x): return x != ctx.get("card"))
			_shuffle(others)
			for i in min(amount, others.size()):
				var idx := hand.find(others[i])
				var newc := {"uid": new_uid(), "id": pool[rng.randi_range(0, pool.size() - 1)], "up": false, "free": true, "channel": false, "temp": true}
				hand[idx] = newc
			fx.emit("hand", {})
		_:
			push_warning("Unknown op " + str(op["op"]))
	changed.emit()


func gain_block(n: int, ctx: Dictionary) -> void:
	var d = ctx.get("def", {})
	if ctx.get("source", "") == "card":
		if d.get("type", "") == "ward":
			n += st(p, "focus")
			if m("first_ward_double") > 0 and not ff.get("first_ward_done", false):
				n *= 2
		n -= st(p, "frail")
	n = max(0, n)
	p["block"] += n
	if n > 0:
		fx.emit("block", {"who": "player", "amount": n})


func gain_armor(n: int) -> void:
	n += m("extra_armor")
	p["armor"] += n
	fx.emit("armor", {"who": "player", "amount": n})


func heal_player(n: int) -> void:
	var before: int = p["hp"]
	p["hp"] = min(p["max_hp"], p["hp"] + n)
	if p["hp"] > before:
		fx.emit("heal", {"who": "player", "amount": p["hp"] - before})


func apply_status(who: Dictionary, s: String, n: int) -> void:
	if n <= 0:
		return
	var on_enemy := is_same(who, e)
	if on_enemy:
		if s == "burn":
			n += m("extra_burn")
		elif s == "poison":
			n += m("extra_poison")
		elif s == "bleed":
			n += m("extra_bleed")
	var cur := st(who, s)
	var nv := cur + n
	if s == "stun":
		nv = 1
	elif s == "paralyze":
		nv = min(2, nv)
	if s == "cursed":
		who["max_hp"] = max(1, int(who["max_hp"]) - n)
		who["hp"] = min(who["hp"], who["max_hp"])
		if not on_enemy:
			ff["cursed_lost"] = int(ff["cursed_lost"]) + n
	_set_st(who, s, nv)
	fx.emit("status", {"who": "enemy" if on_enemy else "player", "status": s, "amount": n})
	if on_enemy and s == "exposed":
		await _trigger("apply_exposed", {})
	if not on_enemy and s == "fury" and m("fury_block") > 0:
		p["block"] += m("fury_block") * n
	if on_enemy and s == "cursed" and e["hp"] <= 0:
		await _enemy_died()


# ------------------------------------------------------------------ damage
func attack_enemy(base: int, ctx: Dictionary) -> void:
	var dmg := base + st(p, "power") + st(p, "fury")
	if st(p, "next_attack") > 0:
		dmg += st(p, "next_attack")
		_set_st(p, "next_attack", 0)
	if is_brave():
		dmg += m("brave_attack")
	if not tf.get("first_attack_done", false):
		dmg += m("first_attack_turn_bonus")
		dmg += int(tf.get("first_attack_bonus", 0))
	if not ff.get("first_attack_done", false):
		dmg += m("first_attack_fight_bonus")
	if ctx.get("first_spell", false) and not ctx.get("spell_bonus_used", false):
		dmg += m("first_spell_bonus")
		ctx["spell_bonus_used"] = true
	tf["first_attack_done"] = true
	ff["first_attack_done"] = true
	dmg -= st(p, "weak")
	if st(p, "double_damage") > 0:
		dmg *= 2
	dmg += st(e, "exposed")
	tf["attacked"] = true
	await damage_enemy(max(0, dmg), true)


func damage_enemy(dmg: int, is_attack: bool) -> void:
	if over:
		return
	if is_attack:
		dmg -= int(edef.get("hit_reduction", 0))
	if edef.get("half_damage_alternate", false) and enemy_turn % 2 == 1:
		dmg = dmg / 2
	dmg = max(0, dmg)
	var absorbed: int = min(e["block"], dmg)
	e["block"] -= absorbed
	var rest := dmg - absorbed
	var a: int = min(e["armor"], rest)
	e["armor"] -= a
	rest -= a
	e["hp"] -= rest
	enemy_lost += rest
	fx.emit("damage", {"who": "enemy", "amount": rest, "blocked": absorbed + a})
	changed.emit()
	await _after_enemy_hp_change()


func _after_enemy_hp_change() -> void:
	if e["hp"] <= 0:
		await _enemy_died()
		return
	# Cake of Many Tiers: hits harder each 6 HP lost
	var step := int(edef.get("power_per_hp_lost", 0))
	if step > 0:
		var tiers := enemy_lost / step
		if tiers > int(ff.get("tiers", 0)):
			_set_st(e, "power", st(e, "power") + tiers - int(ff.get("tiers", 0)))
			ff["tiers"] = tiers
			fx.emit("phase", {"text": "A tier falls off! It hits harder."})
	# Moonstone wand
	if m("moonstone") > 0 and not ff.get("moonstone_done", false) and e["hp"] * 2 < e["max_hp"]:
		ff["moonstone_done"] = true
		await apply_status(e, "stun", 1)
	_check_phase()


func _check_phase() -> void:
	var phases: Array = edef.get("phases", [])
	for i in range(phases.size() - 1, -1, -1):
		if i > phase and float(e["hp"]) < float(e["max_hp"]) * float(phases[i]["below"]):
			phase = i
			pattern_i = 0
			var ph: Dictionary = phases[i]
			_log(ph.get("enter_text", "%s changes!" % ph.get("name", "")))
			fx.emit("phase", {"text": ph.get("enter_text", ph.get("name", "")), "name": ph.get("name", "")})
			if ph.has("pattern"):
				intents = [intents[0]] if intents.size() > 0 else []
				intents.append(_next_action())
			break


func _enemy_died() -> void:
	if over:
		return
	e["hp"] = 0
	_log("%s is defeated!" % edef["name"])
	fx.emit("enemy_dead", {})
	_finish(true)


func lose_hp(n: int, source: String) -> void:
	if n <= 0 or over:
		return
	p["hp"] -= n
	fx.emit("damage", {"who": "player", "amount": n, "blocked": 0, "source": source})
	if not ff.get("lost_hp_once", false):
		ff["lost_hp_once"] = true
		await _trigger("lose_hp", {})
	await _check_player_dead()


func damage_player(dmg: int) -> int:
	var absorbed: int = min(p["block"], dmg)
	p["block"] -= absorbed
	var rest := dmg - absorbed
	var a: int = min(p["armor"], rest)
	p["armor"] -= a
	rest -= a
	if rest > 0:
		await lose_hp(rest, "enemy")
	else:
		fx.emit("damage", {"who": "player", "amount": 0, "blocked": absorbed + a})
	return rest


func _check_player_dead() -> void:
	if p["hp"] > 0 or over:
		return
	if st(p, "phoenix") > 0:
		p["hp"] = min(p["max_hp"], st(p, "phoenix"))
		_set_st(p, "phoenix", 0)
		_log("The Phoenix Feather Charm saves you!")
		fx.emit("heal", {"who": "player", "amount": p["hp"]})
		return
	if m("phoenix_egg") > 0 and not run.get("flags", {}).get("phoenix_egg_used", false):
		run["flags"]["phoenix_egg_used"] = true
		p["hp"] = max(1, p["max_hp"] / 2)
		_log("The Phoenix Egg hatches and saves you!")
		fx.emit("heal", {"who": "player", "amount": p["hp"]})
		return
	_log("You are defeated...")
	_finish(false)


func _finish(w: bool) -> void:
	over = true
	won = w
	tf["player_turn"] = false
	# Write HP back to the run. Cursed max HP comes back after the fight.
	run["hp"] = clamp(p["hp"], 0, int(run["max_hp"]))
	if w and m("heal_after_fight") > 0:
		run["hp"] = min(int(run["max_hp"]), int(run["hp"]) + m("heal_after_fight"))
	changed.emit()
	ended.emit(w)


## Ad-revive (placeholder for a rewarded ad): continue the fight with 50% max HP.
func revive() -> void:
	over = false
	won = false
	p["hp"] = max(1, int(p["max_hp"] * int(cfg.get("revive_hp_pct", 50)) / 100))
	run["flags"]["revive_used"] = true
	fx.emit("heal", {"who": "player", "amount": p["hp"]})
	await _player_turn_start(true)


# ------------------------------------------------------------------ triggers
func _trigger(trigger: String, info: Dictionary) -> void:
	for pw in powers.duplicate():
		if over:
			return
		if pw["trigger"] != trigger:
			continue
		if pw.has("every") and (turn % int(pw["every"])) != 0:
			continue
		if pw.has("turn") and turn != int(pw["turn"]):
			continue
		if pw.has("count") and int(info.get("count", -1)) != int(pw["count"]):
			continue
		if pw.get("once", false) and int(pw["fired"]) > 0:
			continue
		pw["fired"] = int(pw["fired"]) + 1
		await run_ops(pw["ops"], {"source": "power"})


# ------------------------------------------------------------------ cards
func draw_cards(n: int, free := false) -> void:
	for i in n:
		if hand.size() >= max_hand():
			return
		if draw_pile.is_empty():
			if discard.is_empty():
				return
			draw_pile = discard
			discard = []
			_shuffle(draw_pile)
			fx.emit("reshuffle", {})
			if m("reshuffle_draw") > 0 and not ff.get("reshuffled", false):
				ff["reshuffled"] = true
				n += 1
		var c: Dictionary = draw_pile.pop_front()
		var d := GameData.eff_card(c)
		if d["type"] == "jinx" and m("first_jinx_vanish") > 0 and not ff.get("jinx_vanished", false):
			ff["jinx_vanished"] = true
			vanished.append(c)
			_log("Sealing Wax makes %s vanish." % d["name"])
			continue
		if free:
			c["free"] = true
		hand.append(c)
		fx.emit("draw", {"card": c})
		if d.has("on_draw"):
			await run_ops(d["on_draw"], {"source": "card"})
	changed.emit()


func foresight(n: int) -> void:
	if draw_pile.is_empty() and not discard.is_empty():
		draw_pile = discard
		discard = []
		_shuffle(draw_pile)
	var k: int = min(n, draw_pile.size())
	if k > 0:
		var top := draw_pile.slice(0, k)
		var order: Array = await chooser.call("foresight", top, k, "Foresight %d: tap cards in the order you want to draw them" % n)
		var newtop := []
		for i in order:
			newtop.append(top[i])
		for c in top:
			if not newtop.has(c):
				newtop.append(c)
		for i in k:
			draw_pile[i] = newtop[i]
	await _trigger("foresight", {})


func play_card(inst: Dictionary) -> bool:
	if not can_play(inst) or not hand.has(inst):
		return false
	var d := GameData.eff_card(inst)
	var cost := card_cost(inst)
	var x := 0
	if d.get("x_cost", false):
		x = mana
		cost = mana
	var hpc := card_hp_cost(inst)
	mana -= cost
	hand.erase(inst)
	var played_before := int(tf.get("played", 0))
	tf["played"] = played_before + 1
	var first_spell: bool = d["type"] == "spell" and not ff.get("first_spell_done", false)
	ff["first_card_done"] = true
	if d["type"] == "spell":
		ff["first_spell_done"] = true
	if d.get("keywords", []).has("echo"):
		ff["first_echo_done"] = true
	fx.emit("card_played", {"card": inst, "def": d})
	_log("You play %s." % d["name"])
	if hpc > 0:
		await pay_hp(hpc)
		if over:
			return true
	if int(d.get("hp_cost", 0)) > 0:
		ff["first_ritual_done"] = true
	var ctx := {"source": "card", "card": inst, "def": d, "name": d["name"], "first_cast": played_before == 0,
		"channeled": inst.get("channel", false), "x": x, "played": played_before, "first_spell": first_spell}
	var times := 1
	if d.get("keywords", []).has("echo"):
		times += 1
	if m("first_card_twice") > 0 and played_before == 0:
		times += 1
	for i in times:
		if over:
			break
		await run_ops(d.get("effects", []), ctx)
	if d["type"] == "ward":
		ff["first_ward_done"] = true
	if d.get("keywords", []).has("fury"):
		await apply_status(p, "fury", 1)
	if m("ritual_bleed") > 0 and int(d.get("hp_cost", 0)) > 0:
		await apply_status(e, "bleed", m("ritual_bleed"))
	if d.get("keywords", []).has("unstable"):
		discard.append({"uid": new_uid(), "id": "014", "up": false, "free": false, "channel": false, "temp": true})
	inst["free"] = false
	inst["channel"] = false
	if d.get("keywords", []).has("vanish") or d["type"] == "growth":
		vanished.append(inst)
	else:
		discard.append(inst)
	if d["id"] != "033":
		last_played = inst
	if m("first_zero_draw") > 0 and int(d.get("cost", 0)) == 0 and not ff.get("zero_draw_done", false):
		ff["zero_draw_done"] = true
		await draw_cards(1)
	if not over:
		await _trigger("card_played", {"count": tf["played"]})
	changed.emit()
	return true


func pay_hp(n: int) -> void:
	ff["hp_paid"] = int(ff["hp_paid"]) + n
	await lose_hp(n, "ritual")
	if not over:
		await _trigger("pay_hp", {})


func use_potion(index: int) -> void:
	if over or not tf.get("player_turn", false):
		return
	var pots: Array = run.get("potions", [])
	if index < 0 or index >= pots.size():
		return
	var pd = GameData.potions().get(pots[index])
	pots.remove_at(index)
	if pd == null:
		return
	_log("You drink %s." % pd["name"])
	fx.emit("potion", {"def": pd})
	var mult := 1.0 + m("potion_mult") / 100.0
	await run_ops(pd["effects"], {"source": "potion", "mult": mult})
	await _trigger("potion", {})
	changed.emit()


# ------------------------------------------------------------------ familiar
func summon_cost() -> int:
	return max(0, int(cfg["familiar_summon_cost"]) + m("familiar_cost"))


func can_summon() -> bool:
	return not familiar.is_empty() and tf.get("player_turn", false) and not over \
		and int(familiar["cooldown"]) <= 0 and not familiar_active() and mana >= summon_cost()


func summon() -> void:
	if not can_summon():
		return
	mana -= summon_cost()
	familiar["turns_left"] = 1
	familiar["cooldown"] = int(cfg["familiar_cooldown"]) + m("familiar_cooldown")
	_log("You summon %s!" % familiar["def"]["name"])
	fx.emit("familiar", {"state": "summon"})
	await _trigger("familiar_summon", {})
	changed.emit()


func bond(n: int) -> void:
	if familiar.is_empty():
		return
	var was := familiar_active()
	familiar["turns_left"] = int(familiar["turns_left"]) + n
	fx.emit("familiar", {"state": "summon"})
	if not was:
		await _trigger("familiar_summon", {})


func familiar_act() -> void:
	if familiar.is_empty() or over:
		return
	var ops: Array = familiar["def"]["evolved_effects"] if familiar["evolved"] else familiar["def"]["effects"]
	fx.emit("familiar", {"state": "act"})
	_log("%s helps!" % familiar["def"]["name"])
	await run_ops(ops, {"source": "familiar", "bonus": m("familiar_bonus")})
	await _trigger("familiar_act", {})


# ------------------------------------------------------------------ turns
func _player_turn_start(revived := false) -> void:
	if over:
		return
	turn += 1
	tf = {"player_turn": false, "played": 0, "attacked": false, "first_attack_done": false}
	# Block disappears at the start of your turn (Unbreakable Will keeps up to 3)
	p["block"] = min(p["block"], m("block_keep"))
	_set_st(p, "thorns", 0)
	if st(p, "next_turn_attack") > 0:
		tf["first_attack_bonus"] = st(p, "next_turn_attack")
		_set_st(p, "next_turn_attack", 0)
	if not revived:
		# Start-of-turn statuses
		if st(p, "poison") > 0:
			_log("Poison deals %d to you." % st(p, "poison"))
			await lose_hp(st(p, "poison"), "poison")
			if over:
				return
		if st(p, "mend") > 0:
			heal_player(st(p, "mend"))
			_set_st(p, "mend", st(p, "mend") - 1)
	# Mana: 2 on turn 1, then +1 per turn, carried over
	var bonus_mana := int(run.get("bonus", {}).get("mana", 0))
	if turn == 1:
		mana += int(cfg["start_mana"]) + bonus_mana + m("extra_mana")
	elif not revived:
		mana += int(cfg["mana_per_turn"]) + bonus_mana + m("extra_mana")
	if turn == 1:
		await _trigger("fight_start", {})
		if over:
			return
	if not revived:
		await _trigger("turn_start", {})
		if over:
			return
	if not familiar.is_empty() and int(familiar["cooldown"]) > 0 and turn > 1:
		familiar["cooldown"] = int(familiar["cooldown"]) - 1
	for c in hand:
		c["channel"] = true
	# Paralyze on you: 25% per stack to skip this turn's draw (you are too stiff to reach your deck)
	var skip_draw := false
	if turn > 1 and not revived and st(p, "paralyze") > 0:
		var chance := 25 * st(p, "paralyze")
		_set_st(p, "paralyze", st(p, "paralyze") - 1)
		if rng.randi_range(1, 100) <= chance:
			skip_draw = true
			_log("You are paralyzed: no draw this turn!")
			fx.emit("skip", {"text": "PARALYZED!", "who": "player"})
	# Draw
	if turn == 1:
		await draw_cards(int(cfg["start_hand"]) + m("extra_start_card"))
	elif not revived and not skip_draw:
		var bonus_draw := int(run.get("bonus", {}).get("draw", 0)) + m("extra_draw")
		if hand.size() >= max_hand():
			_log("Your hand is full: no draw.")
		elif hand.size() >= int(cfg["low_hand_threshold"]):
			await draw_cards(int(cfg["draw_per_turn"]) + bonus_draw)
		else:
			var target := int(cfg["draw_when_low"]) + m("low_hand_draw") + bonus_draw
			await draw_cards(max(0, target - hand.size()))
	tf["player_turn"] = true
	fx.emit("turn", {"who": "player", "turn": turn})
	changed.emit()


func end_turn() -> void:
	if over or not tf.get("player_turn", false):
		return
	tf["player_turn"] = false
	if m("unspent_mana_block") > 0 and mana > 0:
		p["block"] += mana * m("unspent_mana_block")
		fx.emit("block", {"who": "player", "amount": mana})
	# Familiar acts at the end of your turn while on the field
	if familiar_active():
		var times := 2 if m("familiar_twice") > 0 else 1
		for i in times:
			await familiar_act()
			await pacer.call(0.35)
			if over:
				return
		if m("familiar_permanent") <= 0:
			familiar["turns_left"] = int(familiar["turns_left"]) - 1
	await _trigger("turn_end", {})
	if over:
		return
	# Hand: Jinx cards discarded, Fleeting cards vanish, others stay
	for c in hand.duplicate():
		var d := GameData.eff_card(c)
		if d["type"] == "jinx":
			hand.erase(c)
			discard.append(c)
		elif d.get("keywords", []).has("fleeting"):
			hand.erase(c)
			vanished.append(c)
		c["free"] = false
	if m("fury_no_reset") <= 0:
		_set_st(p, "fury", 0)
	for s in TURN_TEMP:
		_set_st(p, s, 0)
	# End-of-turn statuses on you
	await _end_of_turn_dots(p)
	if over:
		return
	_decay(p)
	_set_st(p, "web", st(p, "web") - 1)
	changed.emit()
	await pacer.call(0.25)
	await _enemy_turn()


func _end_of_turn_dots(who: Dictionary) -> void:
	var is_enemy := is_same(who, e)
	var burn := st(who, "burn")
	if burn > 0:
		var bd := burn + (m("burn_bonus") if is_enemy else 0)
		_log("Burn deals %d." % bd)
		if is_enemy:
			await damage_enemy(bd, false)
		else:
			await lose_hp(bd, "burn")
		if over:
			return
		if not (is_enemy and m("burn_no_decay") > 0):
			_set_st(who, "burn", burn - 1)
	var bleed := st(who, "bleed")
	if bleed > 0:
		_log("Bleed deals %d." % (bleed * 2))
		if is_enemy:
			await damage_enemy(bleed * 2, false)
			if not over:
				await _trigger("bleed_damage", {})
		else:
			await lose_hp(bleed * 2, "bleed")
		if over:
			return
		_set_st(who, "bleed", bleed - 1)


func _decay(who: Dictionary) -> void:
	for s in ["weak", "exposed", "frail"]:
		_set_st(who, s, st(who, s) - 1)


func _enemy_turn() -> void:
	if over:
		return
	enemy_turn += 1
	tf["player_turn"] = false
	fx.emit("turn", {"who": "enemy", "turn": enemy_turn})
	e["block"] = 0
	if st(e, "poison") > 0:
		_log("Poison deals %d to %s." % [st(e, "poison"), edef["name"]])
		await damage_enemy(st(e, "poison"), false)
		if over:
			return
	if st(e, "mend") > 0:
		e["hp"] = min(e["max_hp"], e["hp"] + st(e, "mend"))
		_set_st(e, "mend", st(e, "mend") - 1)
	for ps in _enemy_passives():
		if ps.get("trigger") == "turn_start":
			if ps.has("every") and enemy_turn % int(ps["every"]) != 0:
				continue
			await _enemy_ops(ps["ops"], true)
			if over:
				return
	await pacer.call(0.3)
	var action: Dictionary = intents[0] if intents.size() > 0 else {}
	var skip := false
	if st(e, "stun") > 0:
		_set_st(e, "stun", 0)
		skip = true
		_log("%s is stunned!" % edef["name"])
		fx.emit("skip", {"text": "STUNNED!"})
	elif st(e, "paralyze") > 0:
		var chance := 25 * st(e, "paralyze")
		_set_st(e, "paralyze", st(e, "paralyze") - 1)
		if rng.randi_range(1, 100) <= chance:
			skip = true
			_log("%s is paralyzed!" % edef["name"])
			fx.emit("skip", {"text": "PARALYZED!"})
	if not skip and not action.is_empty():
		_log("%s uses %s." % [edef["name"], action["name"]])
		fx.emit("enemy_action", {"action": action})
		await pacer.call(0.25)
		await _enemy_ops(action["ops"], false)
		if over:
			return
	await _end_of_turn_dots(e)
	if over:
		return
	_decay(e)
	intents.pop_front()
	_roll_intents()
	changed.emit()
	await pacer.call(0.3)
	await _player_turn_start()


func _enemy_passives() -> Array:
	var out: Array = edef.get("passives", []).duplicate()
	var phases: Array = edef.get("phases", [])
	for i in range(0, phase + 1):
		if i < phases.size():
			out.append_array(phases[i].get("passives", []))
	return out


func _enemy_ops(ops: Array, _passive: bool) -> void:
	for op in ops:
		if over:
			return
		var amount := int(op.get("amount", 0))
		match op["op"]:
			"attack":
				var times := int(op.get("times", 1))
				var dh := int(edef.get("double_attack_if_hand", 0))
				if dh > 0 and hand.size() >= dh:
					times *= 2
				for i in times:
					if over:
						return
					var dmg := amount + st(e, "power") - st(e, "weak") + st(p, "exposed")
					dmg = max(0, dmg)
					fx.emit("enemy_attack", {"amount": dmg})
					await damage_player(dmg)
					if over:
						return
					if st(p, "thorns") > 0:
						var t := st(p, "thorns")
						_set_st(p, "thorns", 0)
						await damage_enemy(t, false)
						if over:
							return
					await _trigger("enemy_attack", {})
					await pacer.call(0.2)
			"block":
				e["block"] += max(0, amount - st(e, "frail"))
				fx.emit("block", {"who": "enemy", "amount": amount})
			"armor":
				e["armor"] += amount
				fx.emit("armor", {"who": "enemy", "amount": amount})
			"apply":
				await apply_status(p, op["status"], amount)
			"gain":
				_set_st(e, op["status"], st(e, op["status"]) + amount)
				fx.emit("status", {"who": "enemy", "status": op["status"], "amount": amount})
			"heal":
				var before: int = e["hp"]
				e["hp"] = min(e["max_hp"], e["hp"] + amount)
				fx.emit("heal", {"who": "enemy", "amount": e["hp"] - before})
			"add_card":
				for i in int(op.get("count", 1)):
					var c := {"uid": new_uid(), "id": op["card"], "up": false, "free": false, "channel": false, "temp": true}
					if op.get("where", "deck") == "deck":
						draw_pile.insert(rng.randi_range(0, draw_pile.size()), c)
					else:
						discard.append(c)
				_log("%s adds %s to your deck." % [edef["name"], GameData.card(op["card"]).get("name", "a Jinx")])
				fx.emit("jinx", {"card": op["card"]})
			"steal_mana":
				var s: int = min(mana, amount)
				mana -= s
				fx.emit("mana", {"amount": -s})
			"house_spell":
				await _enemy_ops(_house_spell(), false)
		changed.emit()


func _house_spell() -> Array:
	match run.get("house", ""):
		"griffindale":
			return [{"op": "attack", "amount": 3}, {"op": "apply", "status": "exposed", "amount": 1}]
		"ravencrest":
			return [{"op": "apply", "status": "burn", "amount": 3}]
		"huffleball":
			return [{"op": "armor", "amount": 4}, {"op": "apply", "status": "poison", "amount": 2}]
		"slytherwyn":
			return [{"op": "apply", "status": "bleed", "amount": 2}, {"op": "heal", "amount": 3}]
	return [{"op": "attack", "amount": 3}]


# ------------------------------------------------------------------ intents
func _pattern() -> Array:
	var phases: Array = edef.get("phases", [])
	for i in range(phase, -1, -1):
		if i < phases.size() and phases[i].has("pattern"):
			return phases[i]["pattern"]
	return edef["pattern"]


func _next_action() -> Dictionary:
	var pat := _pattern()
	if edef.get("pattern_mode", "") == "random":
		return pat[rng.randi_range(0, pat.size() - 1)]
	var a: Dictionary = pat[pattern_i % pat.size()]
	pattern_i += 1
	return a


func _roll_intents() -> void:
	while intents.size() < 2:
		intents.append(_next_action())


func show_next_intent() -> bool:
	return m("intent_preview") > 0 or (intents.size() > 1 and intents[1].get("telegraph", false))


## Summary of an action for the intent icon: [{kind, value, times}]
static func intent_parts(action: Dictionary, eng: CombatEngine = null) -> Array:
	var out := []
	for op in action.get("ops", []):
		match op["op"]:
			"attack":
				var dmg := int(op.get("amount", 0))
				var times := int(op.get("times", 1))
				if eng:
					dmg = max(0, dmg + eng.st(eng.e, "power") - eng.st(eng.e, "weak") + eng.st(eng.p, "exposed"))
					var dh := int(eng.edef.get("double_attack_if_hand", 0))
					if dh > 0 and eng.hand.size() >= dh:
						times *= 2
				out.append({"kind": "attack", "value": dmg, "times": times})
			"block", "armor":
				out.append({"kind": "defend", "value": int(op.get("amount", 0))})
			"apply":
				out.append({"kind": "debuff", "status": op["status"], "value": int(op.get("amount", 0))})
			"gain":
				out.append({"kind": "buff", "status": op["status"], "value": int(op.get("amount", 0))})
			"heal":
				out.append({"kind": "heal", "value": int(op.get("amount", 0))})
			"add_card":
				out.append({"kind": "jinx", "value": int(op.get("count", 1))})
			"steal_mana":
				out.append({"kind": "steal", "value": int(op.get("amount", 0))})
			"house_spell":
				out.append({"kind": "magic", "value": 0})
	return out


static func intent_text(action: Dictionary, eng: CombatEngine = null) -> String:
	var lines := []
	for part in intent_parts(action, eng):
		match part["kind"]:
			"attack":
				lines.append("Attack for %d%s." % [part["value"], (" x%d" % part["times"]) if part["times"] > 1 else ""])
			"defend":
				lines.append("Defend (%d Block/armor)." % part["value"])
			"debuff":
				lines.append("Apply %d %s to you." % [part["value"], GameData.statuses().get(part["status"], {}).get("name", part["status"])])
			"buff":
				lines.append("Gain %d %s." % [part["value"], GameData.statuses().get(part["status"], {}).get("name", part["status"])])
			"heal":
				lines.append("Heal %d HP." % part["value"])
			"jinx":
				lines.append("Shuffle a Jinx card into your deck.")
			"steal":
				lines.append("Steal %d of your mana." % part["value"])
			"magic":
				lines.append("Cast a spell from your own house against you!")
	return " ".join(lines)
