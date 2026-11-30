extends CanvasLayer
## Global helper for smooth scene changes (fade to dark, swap scene, fade back in).
##
## This is an "autoload": Godot creates it once when the game starts and keeps it
## alive across every scene, like a global singleton/store in a web app.
## Use it from anywhere with:
##     SceneTransition.change_scene("res://scenes/main_menu/main_menu.tscn")

const FADE_TIME := 0.35
const FADE_COLOR := Color(0.05, 0.03, 0.1)

var _overlay: ColorRect
var _busy := false


func _ready() -> void:
	layer = 100 # draw above everything else
	_overlay = ColorRect.new()
	_overlay.color = FADE_COLOR
	_overlay.set_anchors_preset(Control.PRESET_FULL_RECT)
	_overlay.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_overlay.modulate.a = 0.0
	add_child(_overlay)


func change_scene(path: String) -> void:
	if _busy:
		return
	_busy = true
	# Block clicks while the screen is fading.
	_overlay.mouse_filter = Control.MOUSE_FILTER_STOP

	var fade_out := create_tween()
	fade_out.tween_property(_overlay, "modulate:a", 1.0, FADE_TIME) \
		.set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_IN_OUT)
	await fade_out.finished

	get_tree().change_scene_to_file(path)
	# The swap happens at the end of the frame, so wait one frame before fading in.
	await get_tree().process_frame

	var fade_in := create_tween()
	fade_in.tween_property(_overlay, "modulate:a", 0.0, FADE_TIME) \
		.set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_IN_OUT)
	await fade_in.finished

	_overlay.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_busy = false
