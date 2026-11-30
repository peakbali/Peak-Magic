extends Control
## The enemy in the middle of the combat screen, with its own idle animation.
## Every enemy names an "anim" in data/enemies.json; each one below is unique
## (built from tweens, sine curves, particles and a flash shader, no sprite
## sheets needed). Swap the SVG art and the animation still works.

const FLASH_SHADER := """
shader_type canvas_item;
uniform float flash : hint_range(0.0, 1.0) = 0.0;
uniform vec4 tint : source_color = vec4(1.0, 1.0, 1.0, 1.0);
void fragment() {
	vec4 c = COLOR;
	COLOR.rgb = mix(c.rgb, tint.rgb, flash);
}
"""

var def: Dictionary = {}
var anim := "hop"
var rig: Node2D  # moved by idle animation
var fx_root: Node2D  # moved by hurt/attack tweens
var sprite: Sprite2D
var mat: ShaderMaterial
var t := 0.0
var base_scale := 1.0
var extras: Array = []  # extra sprites (moths, magic ring...)
var state := {}
var dead := false
var rng := RandomNumberGenerator.new()


func setup(enemy_def: Dictionary) -> void:
	def = enemy_def
	anim = def.get("anim", "hop")
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	rng.randomize()
	fx_root = Node2D.new()
	add_child(fx_root)
	rig = Node2D.new()
	fx_root.add_child(rig)
	sprite = Sprite2D.new()
	sprite.texture = GameData.tex(def.get("art", ""))
	sprite.centered = false
	mat = ShaderMaterial.new()
	var sh := Shader.new()
	sh.code = FLASH_SHADER
	mat.shader = sh
	sprite.material = mat
	rig.add_child(sprite)
	_layout()
	resized.connect(_layout)
	_setup_extras()


func _layout() -> void:
	if sprite == null or sprite.texture == null:
		return
	var ts: Vector2 = sprite.texture.get_size()
	base_scale = min(size.x * 0.92 / ts.x, size.y * 0.95 / ts.y)
	if def.get("tier", "") == "boss":
		base_scale *= 1.0
	elif def.get("tier", "") == "normal":
		base_scale *= 0.85
	sprite.offset = Vector2(-ts.x / 2.0, -ts.y)
	sprite.scale = Vector2(base_scale, base_scale)
	fx_root.position = Vector2(size.x / 2.0, size.y * 0.97)


func _particles(color: Color, amount: int, pos: Vector2, dir: Vector2, spread: float, vel: float, grav: Vector2, life := 1.2, size_px := 8.0) -> CPUParticles2D:
	var p := CPUParticles2D.new()
	p.amount = amount
	p.lifetime = life
	p.position = pos
	p.direction = dir
	p.spread = spread
	p.initial_velocity_min = vel * 0.6
	p.initial_velocity_max = vel
	p.gravity = grav
	p.scale_amount_min = size_px * 0.5
	p.scale_amount_max = size_px
	p.color = color
	var grad := Gradient.new()
	grad.set_color(0, color)
	grad.set_color(1, Color(color.r, color.g, color.b, 0.0))
	p.color_ramp = grad
	rig.add_child(p)
	return p


func _h() -> float:
	return sprite.texture.get_size().y * base_scale if sprite.texture else 300.0


func _setup_extras() -> void:
	var h := _h()
	match anim:
		"float_weep":
			_particles(Color("8fd8ff"), 10, Vector2(-30, -h * 0.55), Vector2(0, 1), 20, 40, Vector2(0, 220), 1.0, 7)
		"bob_spill":
			_particles(Color("1b1030"), 14, Vector2(10, -h * 0.75), Vector2(0, 1), 30, 30, Vector2(0, 300), 1.2, 10)
		"stomp":
			state["dust"] = _particles(Color("c9a46a"), 18, Vector2(0, -6), Vector2(0, -1), 80, 120, Vector2(0, 80), 0.7, 14)
			state["dust"].emitting = false
			state["dust"].one_shot = true
		"swarm":
			var mt = GameData.tex("res://assets/art/enemies/moth_small.svg")
			for i in 7:
				var s := Sprite2D.new()
				s.texture = mt
				s.scale = Vector2(0.35, 0.35) * (0.7 + 0.1 * i)
				rig.add_child(s)
				extras.append(s)
		"creak":
			_particles(Color("5fae3c"), 6, Vector2(0, -h * 0.9), Vector2(0, 1), 60, 30, Vector2(20, 60), 2.5, 10)
		"clank_stir":
			_particles(Color(1, 1, 1, 0.7), 12, Vector2(-20, -h * 0.98), Vector2(0, -1), 15, 70, Vector2(0, -20), 1.6, 18)
		"tier_wobble":
			for c in [Color("ff5fa2"), Color("5fd0ff"), Color("ffe14d")]:
				_particles(c, 6, Vector2(0, -h * 0.9), Vector2(0, -1), 70, 90, Vector2(0, 260), 1.1, 6)
		"levitate":
			var ring := Sprite2D.new()
			ring.texture = GameData.tex("res://assets/art/enemies/magic_ring.svg")
			ring.position = Vector2(0, -h * 0.55)
			ring.modulate = Color(1, 1, 1, 0.75)
			ring.z_index = -1
			var rs: float = h * 1.05 / max(1.0, ring.texture.get_size().y if ring.texture else 1.0)
			ring.scale = Vector2(rs, rs)
			rig.add_child(ring)
			extras.append(ring)
			_particles(Color("ffd84d"), 16, Vector2(0, -h * 0.5), Vector2(0, -1), 180, 60, Vector2(0, -30), 1.8, 7)
		"skitter", "crawl":
			state["target_x"] = 0.0
		"nervous_hop":
			_particles(Color("bfe9ff"), 4, Vector2(40, -h * 0.85), Vector2(1, 0), 30, 50, Vector2(0, 200), 0.6, 6)
		"gallop":
			state["dust"] = _particles(Color("8a7a6a"), 10, Vector2(0, -4), Vector2(-1, -0.3), 30, 90, Vector2(0, 60), 0.8, 12)


func _process(delta: float) -> void:
	if dead or sprite == null:
		return
	t += delta
	var pos := Vector2.ZERO
	var rot := 0.0
	var sc := Vector2.ONE
	var skew := 0.0
	var alpha := 1.0
	match anim:
		"hop":  # Grumpy Muffin: angry little hops, squash on landing
			var ph := fmod(t, 1.1)
			if ph < 0.45:
				pos.y = -sin(ph / 0.45 * PI) * 45.0
				sc = Vector2(0.92, 1.1)
			elif ph < 0.6:
				var k := (ph - 0.45) / 0.15
				sc = Vector2(1.0 + 0.18 * sin(k * PI), 1.0 - 0.16 * sin(k * PI))
			rot = sin(t * 9.0) * 0.04
		"pucker":  # Sour Lemon Tart: sour wobble, squeezes its face every 2s
			rot = sin(t * 3.0) * 0.12
			var ph2 := fmod(t, 2.0)
			if ph2 > 1.6:
				var k2 := sin((ph2 - 1.6) / 0.4 * PI)
				sc = Vector2(1.0 - 0.15 * k2, 1.0 + 0.12 * k2)
		"waddle":  # Runaway Roast: side-to-side waddle across the table
			rot = sin(t * 7.0) * 0.14
			pos.x = sin(t * 1.6) * 60.0
			pos.y = -abs(sin(t * 7.0)) * 10.0
		"jiggle":  # Jelly Wobbler: constant jelly jiggle with skew
			sc = Vector2(1.0 + 0.09 * sin(t * 8.0), 1.0 - 0.09 * sin(t * 8.0))
			skew = sin(t * 4.0) * 0.18
		"float_weep":  # Weeping Book Ghost: floats and fades, crying tears
			pos.y = -30.0 + sin(t * 1.6) * 20.0
			alpha = 0.8 + 0.15 * sin(t * 2.2)
			rot = sin(t * 0.9) * 0.05
		"bob_spill":  # Floating Inkpot: tilting bob, ink drips
			pos.y = -20.0 + sin(t * 2.1) * 16.0
			rot = sin(t * 1.3) * 0.22
		"flicker":  # Prankster Poltergeist: vanishes and pops up somewhere else
			var cyc := fmod(t, 1.8)
			if cyc < 0.15:
				alpha = 1.0 - cyc / 0.15
			elif cyc < 0.3:
				if not state.get("moved", false):
					state["x"] = rng.randf_range(-120, 120)
					state["moved"] = true
				alpha = (cyc - 0.15) / 0.15
			else:
				state["moved"] = false
			pos.x = state.get("x", 0.0)
			pos.y = -20 + sin(t * 3.0) * 10.0
			rot = sin(t * 2.0) * 0.1
		"stomp":  # Thornback Boar: paws the ground, slams down with dust
			var cyc2 := fmod(t, 1.5)
			sc = Vector2(1.0, 1.0 + 0.03 * sin(t * 3.0))
			if cyc2 < 0.4:
				rot = -0.1 * sin(cyc2 / 0.4 * PI)
				pos.y = -12.0 * sin(cyc2 / 0.4 * PI)
			elif cyc2 < 0.5:
				pos.x = sin(t * 80.0) * 5.0
				if not state.get("puffed", false) and state.has("dust"):
					state["dust"].restart()
					state["puffed"] = true
			else:
				state["puffed"] = false
		"swarm":  # Whisper Moth Swarm: the cloud drifts, little moths orbit it
			pos = Vector2(sin(t * 0.7) * 30.0, -20.0 + sin(t * 1.3) * 15.0)
			sc = Vector2.ONE * (1.0 + 0.04 * sin(t * 5.0))
			var h := _h()
			for i in extras.size():
				var a := t * (1.2 + i * 0.17) + i * 1.3
				extras[i].position = Vector2(cos(a) * (140 + i * 12), -h * 0.55 + sin(a * 1.7) * (80 + i * 6))
				extras[i].rotation = sin(t * 12.0 + i) * 0.4
				extras[i].scale.x = abs(extras[i].scale.y) * (1.0 if cos(a) > 0 else -1.0)
		"creak":  # Mossy Grumblestump: slow creaking lean, grumpy shudder
			rot = sin(t * 0.8) * 0.07
			var cyc3 := fmod(t, 3.0)
			if cyc3 > 2.6:
				pos.x = sin(t * 60.0) * 4.0
				sc = Vector2(1.04, 0.96)
		"clank_stir":  # Head Chef Golem: mechanical stepped stirring, steam
			var step := floorf(t * 4.0)
			rot = (0.05 if int(step) % 2 == 0 else -0.05)
			pos.y = -abs(sin(t * 4.0 * PI / 2.0)) * 6.0
		"tier_wobble":  # Cake of Many Tiers: wobbly skewing cake, sprinkles
			skew = sin(t * 2.6) * 0.16
			sc = Vector2(1.0, 1.0 + 0.05 * sin(t * 5.2))
		"phase_fade":  # Grey Lady: drifts and fades in and out
			alpha = 0.55 + 0.35 * sin(t * 1.4)
			pos = Vector2(sin(t * 0.6) * 50.0, -35.0 + sin(t * 1.2) * 18.0)
		"clank":  # Animated Armor: stiff jolting steps
			var st2 := int(floorf(t * 2.0))
			rot = 0.04 if st2 % 2 == 0 else -0.04
			pos.y = -8.0 if fmod(t * 2.0, 1.0) < 0.15 else 0.0
		"prowl":  # Moonhowl Wolf: paces back and forth, turning around, breathing
			pos.x = sin(t * 0.6) * 70.0
			var facing := 1.0 if cos(t * 0.6) >= 0 else -1.0
			sc = Vector2(facing, 1.0 + 0.03 * sin(t * 3.0))
		"skitter":  # Thornqueen Spider: sudden jerky dashes
			if fmod(t, 0.8) < delta * 1.5:
				state["target_x"] = rng.randf_range(-110, 110)
			state["x"] = lerpf(state.get("x", 0.0), state["target_x"], 0.25)
			pos.x = state["x"]
			rot = sin(t * 30.0) * 0.015
		"nervous_hop":  # Bobby: nervous small hops and shivering
			pos.x = sin(t * 40.0) * 2.5
			var ph3 := fmod(t, 0.8)
			if ph3 < 0.3:
				pos.y = -sin(ph3 / 0.3 * PI) * 25.0
			rot = sin(t * 5.0) * 0.06
		"gallop":  # Nearly Headless Rick: rocking gallop
			rot = sin(t * 5.0) * 0.08
			pos.y = -abs(sin(t * 5.0)) * 22.0
			pos.x = sin(t * 0.8) * 30.0
		"crawl":  # Acro: legs ripple, slow creep, rears up sometimes
			sc = Vector2(1.0 + 0.03 * sin(t * 14.0), 1.0 - 0.03 * sin(t * 14.0))
			pos.x = sin(t * 0.5) * 40.0
			var cyc4 := fmod(t, 4.0)
			if cyc4 > 3.3:
				rot = -0.18 * sin((cyc4 - 3.3) / 0.7 * PI)
		"levitate":  # Cleverdore: floats, magic circle turns behind him
			pos.y = -40.0 + sin(t * 1.2) * 20.0
			for x in extras:
				x.rotation = t * 0.4
				x.modulate.a = 0.55 + 0.25 * sin(t * 2.0)
	rig.position = pos
	rig.rotation = rot
	rig.scale = sc
	rig.skew = skew
	sprite.modulate.a = alpha


# ------------------------------------------------------------------ reactions
func hurt(amount: int) -> void:
	if dead:
		return
	var tw := create_tween()
	mat.set_shader_parameter("tint", Color.WHITE)
	tw.tween_method(func(v): mat.set_shader_parameter("flash", v), 1.0, 0.0, 0.25)
	var tw2 := create_tween()
	var strength := clampf(6.0 + amount * 3.0, 6.0, 30.0)
	for i in 4:
		tw2.tween_property(fx_root, "position:x", size.x / 2.0 + (strength if i % 2 == 0 else -strength), 0.04)
	tw2.tween_property(fx_root, "position:x", size.x / 2.0, 0.05)


func flash(c: Color) -> void:
	mat.set_shader_parameter("tint", c)
	var tw := create_tween()
	tw.tween_method(func(v): mat.set_shader_parameter("flash", v), 0.7, 0.0, 0.4)


func lunge() -> void:
	if dead:
		return
	var tw := create_tween().set_trans(Tween.TRANS_BACK)
	var home := Vector2(size.x / 2.0, size.y * 0.97)
	tw.tween_property(fx_root, "position", home + Vector2(0, 50), 0.12)
	tw.parallel().tween_property(fx_root, "scale", Vector2(1.18, 1.18), 0.12)
	tw.tween_property(fx_root, "position", home, 0.18)
	tw.parallel().tween_property(fx_root, "scale", Vector2.ONE, 0.18)


func die() -> void:
	dead = true
	var tw := create_tween()
	mat.set_shader_parameter("tint", Color.WHITE)
	tw.tween_method(func(v): mat.set_shader_parameter("flash", v), 1.0, 0.3, 0.2)
	tw.tween_property(fx_root, "rotation", 0.5, 0.5)
	tw.parallel().tween_property(fx_root, "scale", Vector2(0.2, 0.2), 0.5)
	tw.parallel().tween_property(fx_root, "modulate:a", 0.0, 0.5)
