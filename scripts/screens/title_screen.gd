extends "res://scripts/screens/base_screen.gd"
## Title: continue a saved run, start a new one, or browse every card/relic.


func build() -> void:
	add_bg("res://assets/art/bg/title.svg", 0.1)
	var v := column(140, 50, 60)
	var logo := TextureRect.new()
	logo.texture = GameData.tex("res://assets/art/ui/logo.svg")
	logo.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	logo.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	logo.custom_minimum_size = Vector2(0, 360)
	v.add_child(logo)
	v.add_child(UI.label("PEAK MAGIC", 72, UI.YELLOW, 14))
	v.add_child(UI.label("A wizard-school roguelike deckbuilder", 26, Color.WHITE, 8))
	var spacer := Control.new()
	spacer.size_flags_vertical = Control.SIZE_EXPAND_FILL
	v.add_child(spacer)
	if Run.has_save():
		v.add_child(UI.button("Continue run", _continue, UI.GREEN, 34))
	v.add_child(UI.button("New run", func(): UI.goto("new_run"), UI.YELLOW, 34))
	v.add_child(UI.button("Card & art gallery", func(): UI.goto("collection"), Color("8fd3ff"), 28))
	var fast := CheckButton.new()
	fast.text = "Fast animations"
	fast.button_pressed = UI.fast
	fast.add_theme_color_override("font_color", Color.WHITE)
	fast.add_theme_font_size_override("font_size", 24)
	fast.toggled.connect(func(on): UI.fast = on)
	v.add_child(fast)
	v.add_child(UI.label("Prototype build · art is placeholder vector art", 18, Color("cccccc"), 4))


func _continue() -> void:
	if Run.load_save():
		UI.goto("map")
	else:
		UI.toast("Could not load the save.", UI.RED)
