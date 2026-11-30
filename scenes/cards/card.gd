class_name Card
extends Control
## One card in the hand.
##
## The root node never moves while hovered: only the child "Visual" lifts and grows.
## That keeps the mouse hit-area steady, so the card doesn't flicker between
## hovered and not-hovered as it rises.

signal hovered(card: Card)
signal unhovered(card: Card)
signal clicked(card: Card)

const HOVER_LIFT := 60.0
const HOVER_SCALE := 1.18
const MOVE_TIME := 0.3

## Placeholder data: {"name", "cost", "text", "color"}. Real card data comes later.
var data: Dictionary = {}
var interactive := true

var _hover_tween: Tween
var _move_tween: Tween

@onready var visual: Panel = $Visual
@onready var cost_label: Label = $Visual/Margin/VBox/CostLabel
@onready var name_label: Label = $Visual/Margin/VBox/NameLabel
@onready var art: ColorRect = $Visual/Margin/VBox/Art
@onready var desc_label: Label = $Visual/Margin/VBox/DescLabel


func _ready() -> void:
	mouse_entered.connect(_on_mouse_entered)
	mouse_exited.connect(_on_mouse_exited)
	gui_input.connect(_on_gui_input)
	_refresh()


## Call before or after adding to the tree; both work.
func setup(card_data: Dictionary) -> void:
	data = card_data
	if is_node_ready():
		_refresh()


func _refresh() -> void:
	if data.is_empty():
		return
	var accent: Color = data.get("color", Color(0.6, 0.5, 0.9))
	cost_label.text = str(data.get("cost", 0))
	name_label.text = data.get("name", "Card")
	desc_label.text = data.get("text", "")
	art.color = accent.darkened(0.35)

	var style := StyleBoxFlat.new()
	style.bg_color = Color(0.13, 0.1, 0.22)
	style.border_color = accent
	style.set_border_width_all(4)
	style.set_corner_radius_all(14)
	style.shadow_color = Color(0, 0, 0, 0.45)
	style.shadow_size = 8
	style.shadow_offset = Vector2(0, 4)
	visual.add_theme_stylebox_override("panel", style)


## Slide the card to a spot in the hand. Called by Hand whenever the layout changes.
func move_to(target_position: Vector2, target_rotation: float) -> void:
	if _move_tween:
		_move_tween.kill()
	_move_tween = create_tween().set_parallel() \
		.set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
	_move_tween.tween_property(self, "position", target_position, MOVE_TIME)
	_move_tween.tween_property(self, "rotation", target_rotation, MOVE_TIME)
	_move_tween.tween_property(self, "scale", Vector2.ONE, MOVE_TIME)


## Fly to a point on screen, flash, then disappear. Used when a card is played.
func play_to(target_center: Vector2) -> void:
	interactive = false
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	z_index = 20
	if _move_tween:
		_move_tween.kill()
	if _hover_tween:
		_hover_tween.kill()

	var tween := create_tween()
	# Step 1: fly to the target, straighten out, grow a little.
	tween.set_parallel().set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
	tween.tween_property(self, "global_position", target_center - size / 2.0, 0.35)
	tween.tween_property(self, "rotation", 0.0, 0.35)
	tween.tween_property(visual, "position", Vector2.ZERO, 0.35)
	tween.tween_property(visual, "scale", Vector2.ONE * 1.3, 0.35)
	# Step 2: brighten, then shrink and fade away.
	tween.chain().tween_property(self, "modulate", Color(1.6, 1.5, 1.2), 0.1)
	tween.chain().tween_property(self, "modulate", Color(1, 1, 1, 0), 0.3)
	tween.tween_property(visual, "scale", Vector2.ONE * 0.7, 0.3) \
		.set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_IN)
	# Step 3: remove the node.
	tween.chain().tween_callback(queue_free)


func _on_mouse_entered() -> void:
	if not interactive:
		return
	_animate_hover(true)
	hovered.emit(self)


func _on_mouse_exited() -> void:
	if not interactive:
		return
	_animate_hover(false)
	unhovered.emit(self)


func _on_gui_input(event: InputEvent) -> void:
	if not interactive:
		return
	if event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_LEFT:
		clicked.emit(self)


func _animate_hover(is_on: bool) -> void:
	z_index = 10 if is_on else 0
	if _hover_tween:
		_hover_tween.kill()
	_hover_tween = create_tween().set_parallel() \
		.set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	_hover_tween.tween_property(visual, "position:y", -HOVER_LIFT if is_on else 0.0, 0.18)
	_hover_tween.tween_property(visual, "scale", Vector2.ONE * (HOVER_SCALE if is_on else 1.0), 0.18)
