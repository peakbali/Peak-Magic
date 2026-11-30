extends "res://scripts/screens/base_screen.gd"
## Shop: buy cards and potions, upgrade a card, remove a card. No relics
## (relics come from elites and bosses). Upgrade/remove get pricier each use.

const CardView = preload("res://scripts/ui/card_view.gd")

var stock_cards: Array = []
var stock_potions: Array = []
var v: VBoxContainer


func build() -> void:
	add_bg("res://assets/art/bg/shop.svg", 0.35)
	Run.data["shop_uses"] = {"remove": 0, "upgrade": 0}
	for id in Run.card_choices("combat", 4):
		stock_cards.append({"id": id, "sold": false})
	var leg := Run.card_choices("elite", 1, "any", "rare")
	for id in leg:
		stock_cards.append({"id": id, "sold": false})
	for i in 3:
		stock_potions.append({"id": Run.random_potion(), "sold": false})
	var sc := ScrollContainer.new()
	UI.full_rect(sc)
	sc.offset_top = 74
	sc.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	add_child(sc)
	v = VBoxContainer.new()
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	v.add_theme_constant_override("separation", 14)
	sc.add_child(v)
	_rebuild()
	add_run_bar()


func _price_card(id: String) -> int:
	return Run.price(int(GameData.cfg()["prices"]["card"][GameData.card(id)["rarity"]]))


func _price_potion(id: String) -> int:
	return Run.price(int(GameData.cfg()["prices"]["potion"][GameData.potions()[id]["rarity"]]))


func _price_service(k: String) -> int:
	var p: Dictionary = GameData.cfg()["prices"]
	return Run.price(int(p[k]) + int(p[k + "_step"]) * int(Run.data["shop_uses"][k]))


func _rebuild() -> void:
	for c in v.get_children():
		c.queue_free()
	v.add_child(UI.label("The School Shop", 48, UI.YELLOW, 12))
	v.add_child(UI.label("Gold: %d" % int(Run.data["gold"]), 28, UI.YELLOW, 8))
	var grid := GridContainer.new()
	grid.columns = 3
	grid.add_theme_constant_override("h_separation", 16)
	grid.add_theme_constant_override("v_separation", 16)
	var gc := CenterContainer.new()
	gc.add_child(grid)
	v.add_child(gc)
	for item in stock_cards:
		var box := VBoxContainer.new()
		var inst := {"id": item["id"], "up": false, "uid": -1}
		var cv = CardView.new()
		cv.setup(inst, 1.2)
		if item["sold"]:
			cv.set_marker("SOLD")
		var it: Dictionary = item
		cv.tapped.connect(func(): _buy_card(it))
		cv.long_pressed.connect(func(): UI.card_tip(inst))
		box.add_child(cv)
		box.add_child(UI.label("%d g" % _price_card(item["id"]), 24, UI.YELLOW, 6))
		grid.add_child(box)
	v.add_child(UI.label("Potions", 30, Color.WHITE, 8))
	var prow := HBoxContainer.new()
	prow.alignment = BoxContainer.ALIGNMENT_CENTER
	prow.add_theme_constant_override("separation", 30)
	v.add_child(prow)
	for item in stock_potions:
		var pd: Dictionary = GameData.potions()[item["id"]]
		var box2 := VBoxContainer.new()
		var it2: Dictionary = item
		var ic := UI.click_icon(pd["art"], 100, func(): _buy_potion(it2))
		if item["sold"]:
			ic.modulate = Color(0.3, 0.3, 0.3)
		box2.add_child(ic)
		box2.add_child(UI.label(pd["name"], 18, Color.WHITE, 4))
		box2.add_child(UI.label("%d g" % _price_potion(item["id"]), 22, UI.YELLOW, 6))
		prow.add_child(box2)
	var srow := HBoxContainer.new()
	srow.alignment = BoxContainer.ALIGNMENT_CENTER
	srow.add_theme_constant_override("separation", 20)
	v.add_child(srow)
	srow.add_child(UI.button("Upgrade a card\n%d g" % _price_service("upgrade"), _upgrade, UI.BLUE, 24))
	srow.add_child(UI.button("Remove a card\n%d g" % _price_service("remove"), _remove, UI.RED, 24))
	var leave := UI.button("Leave shop", func(): UI.main.after_reward("shop"), UI.GREEN, 32)
	v.add_child(leave)
	var pad := Control.new()
	pad.custom_minimum_size = Vector2(0, 40)
	v.add_child(pad)


func _pay(cost: int) -> bool:
	if int(Run.data["gold"]) < cost:
		UI.toast("Not enough gold!", UI.RED)
		return false
	Run.gain_gold(-cost)
	return true


func _buy_card(item: Dictionary) -> void:
	if item["sold"]:
		return
	var d := GameData.card(item["id"])
	var r := await UI.choose(d["name"], UI.card_description(d), ["Buy for %d gold" % _price_card(item["id"])], "Cancel")
	if r == 0 and _pay(_price_card(item["id"])):
		item["sold"] = true
		Run.add_card(item["id"])
		_after()


func _buy_potion(item: Dictionary) -> void:
	if item["sold"]:
		return
	var pd: Dictionary = GameData.potions()[item["id"]]
	var r := await UI.choose(pd["name"], pd["text"], ["Buy for %d gold" % _price_potion(item["id"])], "Cancel")
	if r != 0:
		return
	if Run.data["potions"].size() >= Run.potion_slots():
		UI.toast("Potion slots full!", UI.RED)
		return
	if _pay(_price_potion(item["id"])):
		item["sold"] = true
		Run.add_potion(item["id"])
		_after()


func _upgrade() -> void:
	var cost := _price_service("upgrade")
	var ups := Run.upgradable()
	if ups.is_empty() or int(Run.data["gold"]) < cost:
		UI.toast("Nothing to upgrade." if ups.is_empty() else "Not enough gold!", UI.RED)
		return
	var pick: Array = await UI.pick_cards(ups, 1, "Upgrade a card (%d gold)" % cost, "pick", true)
	if pick.size() > 0 and _pay(cost):
		Run.upgrade_card(int(ups[pick[0]]["uid"]))
		Run.data["shop_uses"]["upgrade"] = int(Run.data["shop_uses"]["upgrade"]) + 1
		_after()


func _remove() -> void:
	var cost := _price_service("remove")
	var deck: Array = Run.data["deck"].duplicate()
	if deck.size() <= 1 or int(Run.data["gold"]) < cost:
		UI.toast("Not enough gold!", UI.RED)
		return
	var pick: Array = await UI.pick_cards(deck, 1, "Remove a card (%d gold)" % cost, "pick", true)
	if pick.size() > 0 and _pay(cost):
		Run.remove_card(int(deck[pick[0]]["uid"]))
		Run.data["shop_uses"]["remove"] = int(Run.data["shop_uses"]["remove"]) + 1
		_after()


func _after() -> void:
	Run.save()
	_rebuild()
	refresh_run_bar()
