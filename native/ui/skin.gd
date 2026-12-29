extends RefCounted

const Glyphs = preload("res://ui/glyphs.gd")
const INK = Color("#101827")
const GOLD = Color("#ffe0a0")
const TEXT = Color("#f5f8ff")
const MUTED = Color("#b2bfd2")
const ICE = Color("#bfd9fc")
const CORAL = Color("#ff908a")
const EDGE = Color("#ffffff2a")
const PANEL = Color("#0a172bd0")
const CLEAR = Color(0,0,0,0)
const FILL = Control.SIZE_EXPAND_FILL

static var textures := {}
static var boxes := {}
static var sheen: ShaderMaterial

static func glass_material() -> ShaderMaterial:
	if not sheen:
		sheen = ShaderMaterial.new()
		var shader := Shader.new()
		shader.code = """
shader_type canvas_item;
render_mode unshaded;
void fragment() {
	float t = dot(UV, vec2(0.26, 0.74));
	float glow = 0.018 + 0.11 * pow(max(0.0, 1.0 - t), 3.0) + 0.032 * smoothstep(0.58, 1.0, t);
	COLOR.rgb += vec3(0.84, 0.92, 1.0) * glow * smoothstep(0.30, 0.7, COLOR.a);
}"""
		sheen.shader = shader
	return sheen

static func salon_tile(col: int, row: int) -> Texture2D:
	var key := "salon-%d-%d" % [col,row]
	if not textures.has(key):
		var tile := AtlasTexture.new()
		tile.atlas = image_asset("salon.webp")
		tile.region = Rect2(col*128,row*128,128,128)
		tile.filter_clip = true
		textures[key] = tile
	return textures[key]

static func image_asset(src: String) -> Texture2D:
	var path := "res://ui/art/" + src.get_file().get_slice("?",0)
	if not textures.has(path) and ResourceLoader.exists(path):
		textures[path] = load(path)
	return textures.get(path)

static func sprite(index: int) -> Texture2D:
	if index < 0 or index >= 25:
		return null
	if not textures.has(index):
		var slot := index - 13 if index > 12 else index
		var cols := 3 if index > 12 else 4
		var sheet := AtlasTexture.new()
		sheet.atlas = image_asset("extra.webp" if index > 12 else "instruments.webp")
		sheet.region = Rect2(slot % cols * 164, floori(slot / float(cols)) * 164,164,164)
		sheet.filter_clip = true
		textures[index] = image_asset("tweezers.webp") if index == 12 else sheet
	return textures[index]

static var vector_cache: Dictionary = {}

static func svg(source: String) -> Texture2D:
	if source.is_empty():
		return null
	if not vector_cache.has(source):
		var img := Image.new()
		if img.load_svg_from_string(source,2.5) != OK:
			return null
		if img.get_width() > 2 and img.get_height() > 2:
			img.generate_mipmaps()
		if vector_cache.size() >= 256:
			vector_cache.erase(vector_cache.keys()[0])
		vector_cache[source] = ImageTexture.create_from_image(img)
	return vector_cache[source]

static func icon(key: String) -> Texture2D:
	if not Glyphs.SHAPES.has(key):
		return null
	if not textures.has(key):
		textures[key] = svg('<svg width="24" height="24" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">' + Glyphs.SHAPES[key] + '</svg>')
	return textures[key]

static func box(fill: Color, radius := 12, border := CLEAR, pad := 0, shadow := 0) -> StyleBoxFlat:
	var key := [fill,radius,border,pad,shadow]
	if not boxes.has(key):
		var b := StyleBoxFlat.new()
		b.bg_color = fill
		b.set_corner_radius_all(radius)
		b.corner_detail = 10
		if border.a:
			b.set_border_width_all(1)
			b.border_color = border
		b.set_content_margin_all(pad)
		if shadow:
			b.shadow_color = Color("#03071243")
			b.shadow_size = shadow
			b.shadow_offset.y = shadow * .3
		boxes[key] = b
	return boxes[key]

static func glass(parent: Control, radius := 18, color := PANEL) -> Panel:
	var panel := Panel.new()
	parent.add_child(panel)
	panel.material = glass_material()
	panel.add_theme_stylebox_override("panel",box(color,radius,Color("#e5f1ff44"),0,10))
	return panel

static func place(node: Control, x: float, y: float, w: float, h: float) -> void:
	node.position = Vector2(roundf(x),roundf(y))
	node.size = Vector2(maxf(1,roundf(w)),maxf(1,roundf(h)))

static func remove_all(parent: Node) -> void:
	for child in parent.get_children():
		parent.remove_child(child)
		child.queue_free()

static func full(node: Control, gap := 0) -> void:
	node.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	node.offset_left = gap
	node.offset_top = gap
	node.offset_right = -gap
	node.offset_bottom = -gap

static func strip(parent: Control, horizontal := true, gap := 6) -> BoxContainer:
	var node: BoxContainer = HBoxContainer.new() if horizontal else VBoxContainer.new()
	parent.add_child(node)
	node.add_theme_constant_override("separation",gap)
	node.size_flags_horizontal = FILL
	return node

static func scroll(parent: Control) -> ScrollContainer:
	var node := ScrollContainer.new()
	parent.add_child(node)
	node.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	node.size_flags_horizontal = FILL
	node.size_flags_vertical = FILL
	node.follow_focus = true
	node.scroll_deadzone = 6
	var bar := node.get_v_scroll_bar()
	bar.add_theme_stylebox_override("scroll",box(CLEAR,2,CLEAR,2))
	bar.add_theme_stylebox_override("grabber",box(Color("#cfddf15a"),2,CLEAR,2))
	return node

static func label(parent: Control, value: String, px := 14, tint := TEXT, wrap := false) -> Label:
	var node := Label.new()
	parent.add_child(node)
	node.text = value
	node.add_theme_font_size_override("font_size",px)
	node.add_theme_color_override("font_color",tint)
	node.add_theme_constant_override("line_spacing",1)
	node.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	node.mouse_filter = Control.MOUSE_FILTER_IGNORE
	if wrap:
		node.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		node.size_flags_horizontal = FILL
	else:
		node.clip_text = true
	return node

static func picture(parent: Control, texture: Texture2D, tint := Color.WHITE) -> TextureRect:
	var node := TextureRect.new()
	parent.add_child(node)
	node.mouse_filter = Control.MOUSE_FILTER_IGNORE
	node.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	node.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	node.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	node.texture = texture
	node.self_modulate = tint
	return node

static func tint_button(node: Button, active := false, bare := false, tint := TEXT, solid := false) -> void:
	var normal := CLEAR if bare else Color("#dbeaff13")
	var border := CLEAR if bare else Color("#ebf3ff24")
	if active:
		normal = Color("#efbc5e2e")
		border = Color("#f5c87e8c")
		tint = GOLD
	if solid:
		normal = Color("#efc778")
		border = Color("#ffe8b2")
		tint = INK
	for mode in ["normal","disabled","hover","pressed","hover_pressed","focus"]:
		var style: StyleBoxFlat
		match mode:
			"normal","disabled":
				style = box(normal,11,border)
			"pressed","hover_pressed":
				style = box(Color("#cba663") if solid else Color("#ffcf764d"),11,GOLD)
			"focus":
				style = box(CLEAR,11,GOLD)
			_:
				style = box(Color("#ffe1ac") if solid else normal.blend(Color("#ffffff1c")),11,border)
		node.add_theme_stylebox_override(mode,style)
		var prefix: String = "" if mode == "normal" else mode+"_"
		node.add_theme_color_override("font_"+prefix+"color",tint)
		node.add_theme_color_override("icon_"+prefix+"color",tint)

static func button(parent: Control, value: String, fn: Callable, px := 14, glyph := "", active := false, bare := false) -> Button:
	var b := Button.new()
	parent.add_child(b)
	b.text = value
	b.clip_text = true
	b.mouse_filter = Control.MOUSE_FILTER_PASS
	b.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	b.focus_mode = Control.FOCUS_ALL
	b.add_theme_font_size_override("font_size",px)
	b.add_theme_constant_override("h_separation",4)
	b.add_theme_constant_override("icon_max_width",px+5)
	if glyph:
		b.icon = icon(glyph)
		if value.is_empty():
			b.icon_alignment = HORIZONTAL_ALIGNMENT_CENTER
	tint_button(b,active,bare)
	b.pressed.connect(b.release_focus)
	if fn.is_valid():
		b.pressed.connect(fn)
	return b

static func visible_node(item: Dictionary) -> bool:
	return not item.is_empty() and not item.get("hidden",false) and item.get("style",{}).get("display","") != "none"

static func plain(item: Dictionary) -> String:
	if not visible_node(item):
		return ""
	var tag: String = item.get("tag","")
	if tag == "br":
		return "\n"
	if tag == "svg":
		return ""
	var s: String = str(item.get("text","")).strip_edges()
	if tag == "output" and item.get("value","") != "":
		s = str(item.value)
	for sub in item.get("children",[]):
		s += plain(sub)
	return s

static func find(item: Dictionary, key: String, val: String) -> Dictionary:
	if item.get(key,"") == val:
		return item
	for sub in item.get("children",[]):
		var result := find(sub,key,val)
		if result:
			return result
	return {}

static func target(item: Dictionary, kind := "click") -> Dictionary:
	var e := {"type":kind}
	if item.get("id","") != "":
		e.id = item.id
	else:
		e.uid = int(item.get("uid",0))
	return e

