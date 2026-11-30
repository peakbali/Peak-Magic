extends Control
## Demo of the card UI: draw from a deck, fan cards in a hand, hover, and play.
##
## Everything here is throwaway test content for the animations. It is NOT the
## game's rules; those wait for the design document.

const CARD_SCENE := preload("res://scenes/cards/card.tscn")
const MENU_SCENE := "res://scenes/main_menu/main_menu.tscn"
const HAND_LIMIT := 10

# Placeholder cards, just so the demo has something to show.
const DEMO_CARDS := [
	{"name": "Spark", "cost": 1, "text": "Placeholder card.", "color": Color(0.91, 0.45, 0.23)},
	{"name": "Ward", "cost": 1, "text": "Placeholder card.", "color": Color(0.3, 0.6, 0.95)},
	{"name": "Insight", "cost": 0, "text": "Placeholder card.", "color": Color(0.95, 0.8, 0.3)},
	{"name": "Thorn", "cost": 2, "text": "Placeholder card.", "color": Color(0.35, 0.8, 0.45)},
	{"name": "Echo", "cost": 2, "text": "Placeholder card.", "color": Color(0.7, 0.45, 0.95)},
]

var draw_pile: Array = []
var discard_count := 0

@onready var hand: Hand = $Hand
@onready var deck_button: Button = $DeckButton
@onready var draw_five_button: Button = $DrawFiveButton
@onready var back_button: Button = $BackButton
@onready var play_zone: Panel = $PlayZone
@onready var info_label: Label = $InfoLabel


func _ready() -> void:
	_refill_draw_pile()
	hand.card_played.connect(_on_card_played)
	deck_button.pressed.connect(draw_card)
	draw_five_button.pressed.connect(draw_cards.bind(5))
	back_button.pressed.connect(func(): SceneTransition.change_scene(MENU_SCENE))
	play_zone.resized.connect(func(): play_zone.pivot_offset = play_zone.size / 2.0)
	_update_info()

	# Deal an opening hand once the fade-in has mostly finished.
	var intro := create_tween()
	intro.tween_interval(0.4)
	intro.tween_callback(draw_cards.bind(5))


func draw_card() -> void:
	if hand.cards.size() >= HAND_LIMIT:
		_shake(info_label)
		return
	if draw_pile.is_empty():
		_refill_draw_pile()

	var card: Card = CARD_SCENE.instantiate()
	card.setup(draw_pile.pop_back())
	# Start the card on top of the deck so it visibly flies into the hand.
	var deck_center := deck_button.global_position + deck_button.size / 2.0
	hand.add_card(card, deck_center - card.size / 2.0)
	_bump(deck_button)
	_update_info()


## Draw several cards with a short gap between each, for a nice "deal" effect.
## A tween owned by this node stops automatically if we leave the scene mid-deal.
func draw_cards(amount: int) -> void:
	var deal := create_tween()
	for i in amount:
		deal.tween_callback(draw_card)
		deal.tween_interval(0.12)


func _on_card_played(card: Card) -> void:
	hand.remove_card(card)
	card.play_to(play_zone.global_position + play_zone.size / 2.0)
	discard_count += 1
	_update_info()
	_bump(play_zone)


func _refill_draw_pile() -> void:
	for i in 3:
		draw_pile.append_array(DEMO_CARDS)
	draw_pile.shuffle()


func _update_info() -> void:
	info_label.text = "Draw pile: %d    In hand: %d    Played: %d" % [
		draw_pile.size(), hand.cards.size(), discard_count]
	deck_button.text = "Deck\n%d" % draw_pile.size()


## Quick scale "pop" to give feedback.
func _bump(node: Control) -> void:
	node.pivot_offset = node.size / 2.0
	var tween := node.create_tween()
	tween.tween_property(node, "scale", Vector2.ONE * 1.08, 0.08)
	tween.tween_property(node, "scale", Vector2.ONE, 0.2) \
		.set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)


## Little side-to-side shake, used when the hand is full.
func _shake(node: Control) -> void:
	var start_x := node.position.x
	var tween := node.create_tween()
	for offset in [12.0, -10.0, 8.0, -5.0, 0.0]:
		tween.tween_property(node, "position:x", start_x + offset, 0.04)
