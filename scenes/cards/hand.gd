class_name Hand
extends Control
## Lays out cards in a fanned arc and animates them into place.
##
## Every time something changes (card added, removed, hovered) we work out where
## each card *should* be and tell the card to tween there. That "describe the
## target, let it animate" pattern is similar to how state drives a UI in Preact.

signal card_played(card: Card)

@export var card_spacing := 140.0 ## Gap between cards when there's room.
@export var max_width := 1100.0 ## Hand never gets wider than this.
@export var arc_height := 36.0 ## How far the outer cards drop.
@export var max_rotation_deg := 10.0 ## Tilt of the outermost cards.
@export var hover_push := 45.0 ## How far neighbours slide away from a hovered card.

var cards: Array[Card] = []
var hovered_card: Card = null


func _ready() -> void:
	resized.connect(update_layout)


## Add a card that starts at `from_global` (e.g. the deck) and slides into the hand.
func add_card(card: Card, from_global: Vector2) -> void:
	add_child(card)
	card.global_position = from_global
	card.scale = Vector2.ONE * 0.5
	card.hovered.connect(_on_card_hovered)
	card.unhovered.connect(_on_card_unhovered)
	card.clicked.connect(_on_card_clicked)
	cards.append(card)
	update_layout()


func remove_card(card: Card) -> void:
	cards.erase(card)
	if hovered_card == card:
		hovered_card = null
	update_layout()


func update_layout() -> void:
	var count := cards.size()
	if count == 0:
		return
	var spacing := card_spacing
	if count > 1:
		spacing = minf(card_spacing, max_width / float(count - 1))
	var hovered_index := cards.find(hovered_card)
	var half := (count - 1) / 2.0

	for i in count:
		var card := cards[i]
		var offset := i - half
		# t runs from -1 (far left) to 1 (far right).
		var t := 0.0 if half == 0.0 else offset / half

		var x := offset * spacing
		if hovered_index != -1 and i != hovered_index:
			x += signi(i - hovered_index) * hover_push

		var y := arc_height * t * t
		var rot := deg_to_rad(max_rotation_deg) * t
		if i == hovered_index:
			rot = 0.0

		var target := Vector2(size.x / 2.0 + x - card.size.x / 2.0, y)
		card.move_to(target, rot)


func _on_card_hovered(card: Card) -> void:
	hovered_card = card
	update_layout()


func _on_card_unhovered(card: Card) -> void:
	if hovered_card == card:
		hovered_card = null
		update_layout()


func _on_card_clicked(card: Card) -> void:
	card_played.emit(card)
