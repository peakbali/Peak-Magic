extends Control
## Main menu: fades in, gently animates the title, and gives buttons a hover "pop".

const CARD_DEMO_SCENE := "res://scenes/card_demo/card_demo.tscn"

@onready var menu: VBoxContainer = $Menu
@onready var title: Label = $Menu/Title
@onready var play_button: Button = $Menu/PlayButton
@onready var quit_button: Button = $Menu/QuitButton


func _ready() -> void:
	play_button.pressed.connect(_on_play_pressed)
	quit_button.pressed.connect(_on_quit_pressed)

	for button in [play_button, quit_button]:
		_add_hover_pop(button)

	_play_intro()
	play_button.grab_focus() # lets you use keyboard/gamepad right away


func _play_intro() -> void:
	# Fade + slide the whole menu in. A Tween animates any property over time,
	# a bit like a CSS transition you start from code.
	menu.modulate.a = 0.0
	# Wait one frame so the layout has placed the menu before we read its position.
	await get_tree().process_frame
	var start_y := menu.position.y
	menu.position.y = start_y + 40.0
	var tween := create_tween().set_parallel()
	tween.tween_property(menu, "modulate:a", 1.0, 0.6)
	tween.tween_property(menu, "position:y", start_y, 0.6) \
		.set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)

	# Slow, looping "breathing" glow on the title.
	var glow := create_tween().set_loops()
	glow.tween_property(title, "modulate", Color(1.15, 1.1, 1.3), 1.6).set_trans(Tween.TRANS_SINE)
	glow.tween_property(title, "modulate", Color.WHITE, 1.6).set_trans(Tween.TRANS_SINE)


func _add_hover_pop(button: Button) -> void:
	# Scale from the button's centre, and keep that true if the button resizes.
	button.resized.connect(func(): button.pivot_offset = button.size / 2.0)
	button.mouse_entered.connect(_tween_scale.bind(button, 1.06))
	button.mouse_exited.connect(_tween_scale.bind(button, 1.0))
	button.focus_entered.connect(_tween_scale.bind(button, 1.06))
	button.focus_exited.connect(_tween_scale.bind(button, 1.0))


func _tween_scale(node: Control, target: float) -> void:
	var tween := node.create_tween()
	tween.tween_property(node, "scale", Vector2.ONE * target, 0.15) \
		.set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)


func _on_play_pressed() -> void:
	SceneTransition.change_scene(CARD_DEMO_SCENE)


func _on_quit_pressed() -> void:
	get_tree().quit()
