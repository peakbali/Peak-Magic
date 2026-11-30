extends "res://scripts/screens/base_screen.gd"
## Rest site: heal 50% max HP and upgrade a card, both free.

var healed := false
var upgraded := false
var heal_btn: Button
var up_btn: Button


func build() -> void:
	add_bg("res://assets/art/bg/rest.svg", 0.3)
	var v := column(120, 40, 40)
	v.add_child(UI.label("Rest Site", 56, UI.YELLOW, 12))
	v.add_child(UI.label("A warm common room. You can do both!", 24, Color.WHITE, 6))
	var spacer := Control.new()
	spacer.size_flags_vertical = Control.SIZE_EXPAND_FILL
	v.add_child(spacer)
	var amt := _heal_amount()
	heal_btn = UI.button("Rest: heal %d HP" % amt, _heal, UI.GREEN, 32)
	heal_btn.custom_minimum_size = Vector2(0, 100)
	v.add_child(heal_btn)
	up_btn = UI.button("Study: upgrade a card", _upgrade, UI.BLUE, 32)
	up_btn.custom_minimum_size = Vector2(0, 100)
	v.add_child(up_btn)
	v.add_child(UI.button("Leave", func(): UI.main.after_reward("rest"), Color("bbbbbb"), 30))
	add_run_bar()


func _heal_amount() -> int:
	return int(ceil(int(Run.data["max_hp"]) * int(GameData.cfg()["rest_heal_pct"]) / 100.0)) + Run.mod("rest_heal")


func _heal() -> void:
	if healed:
		return
	healed = true
	Run.heal(_heal_amount())
	heal_btn.disabled = true
	UI.toast("You feel rested.", UI.GREEN)
	Run.save()
	refresh_run_bar()


func _upgrade() -> void:
	if upgraded:
		return
	var ups := Run.upgradable()
	if ups.is_empty():
		UI.toast("Nothing to upgrade.")
		return
	var pick: Array = await UI.pick_cards(ups, 1, "Upgrade a card", "pick", true)
	if pick.size() > 0:
		Run.upgrade_card(int(ups[pick[0]]["uid"]))
		upgraded = true
		up_btn.disabled = true
		Run.save()
