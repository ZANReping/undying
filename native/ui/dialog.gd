extends ColorRect

const S = preload("res://ui/skin.gd")
const Preview = preload("res://ui/preview.gd")
const Form = preload("res://ui/form.gd")
signal action(event: Dictionary)

var panel: Panel
var title: Label
var badge: Label
var close: Button
var shortcut: Button
var header: Control
var stage: Panel
var view: Preview
var top: Form
var lower: Form
var sample: Panel
var scroll: ScrollContainer
var form: Form
var session := ""
var stamp := -1
var textures := {}
var data := {}
var taps := false
var motion := true

func _ready() -> void:
	color = Color("#020815b0")
	mouse_filter = MOUSE_FILTER_STOP
	S.full(self)
	panel = S.glass(self,23,Color("#0c172bf9"))
	header = Control.new()
	panel.add_child(header)
	title = S.label(header,"",19)
	badge = S.label(header,"",12,S.GOLD)
	badge.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	close = S.button(header,"",_close,17,"close")
	close.name = "close"
	close.tooltip_text = "关闭 · Esc"
	shortcut = S.button(header,"",func(): action.emit({"type":"click","id":shortcut.name}),12)
	stage = S.glass(panel,14,Color("#050f1fbb"))
	view = Preview.new()
	stage.add_child(view)
	view.action.connect(action.emit)
	top = Form.new()
	lower = Form.new()
	for part in [top,lower]:
		stage.add_child(part)
		part.action.connect(action.emit)
	sample = Panel.new()
	stage.add_child(sample)
	sample.mouse_filter = MOUSE_FILTER_IGNORE
	sample.add_theme_stylebox_override("panel",S.box(Color("#ffe0a01f"),8,S.GOLD))
	scroll = S.scroll(panel)
	form = Form.new()
	scroll.add_child(form)
	form.action.connect(action.emit)
	resized.connect(_resize)

func _resize() -> void:
	if visible and data:
		stamp = -1
		sync(data,motion)

func _gui_input(event: InputEvent) -> void:
	if event is InputEventMouseButton and event.button_index==MOUSE_BUTTON_LEFT:
		if event.pressed:
			taps = not panel.get_rect().has_point(event.position)
		elif taps and not panel.get_rect().has_point(event.position):
			_close()

func _close() -> void:
	action.emit({"type":"close"})

func set_view(pass_name: String, texture: Texture2D) -> void:
	textures[pass_name] = texture
	if visible and view and view.visible:
		if pass_name=="studio" or (pass_name=="portrait" and view.view_id=="faceZoom" and not view.texture):
			view.texture = texture

func _header(root: Dictionary, w: float, h: float) -> void:
	S.place(header,14,6,w-28,h-11)
	var heading := ""
	var detail := ""
	var fn := {}
	for node in root.get("children",[]):
		if not S.visible_node(node):
			continue
		if node.get("tag","")=="button":
			if node.get("id","")!="close":
				fn = node
		elif node.get("id","") in ["quickVitals","closetCurrent"]:
			detail = S.plain(node)
		else:
			heading += S.plain(node)
	title.text = heading if heading else S.plain(root)
	title.add_theme_font_size_override("font_size",16 if w<500 else 20)
	badge.text = detail
	badge.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	var close_x := w-66
	S.place(close,close_x,0,38,h-12)
	shortcut.visible = not fn.is_empty()
	var end := close_x-6
	if shortcut.visible:
		shortcut.text = S.plain(fn)
		shortcut.name = fn.id
		var extent := mini(110,shortcut.text.length()*13+16)
		end -= extent+6
		S.place(shortcut,end,0,extent,h-12)
	var title_w := minf(end-2,title.text.length()*(16 if w<500 else 20)+6)
	S.place(title,0,0,title_w,h-12)
	S.place(badge,title_w+3,0,end-title_w-6,h-12)

func _preview_parts(nodes: Array, canvas: Dictionary, start: Array, finish: Array, body: Array) -> void:
	for node in nodes:
		if not S.visible_node(node) or node.get("tag","")=="h2":
			continue
		if node.get("id","") in ["closet","organPanel"]:
			_preview_parts(node.get("children",[]),canvas,start,finish,body)
		elif node.get("tag","")=="canvas":
			continue
		elif canvas and S.find(node,"id",canvas.id):
			var row := []
			for extra in node.get("children",[]):
				if not S.visible_node(extra) or extra.get("tag","")=="canvas":
					continue
				var cls: String = extra.get("cls","")
				var id: String = extra.get("id","")
				if cls in ["headCaption","organStageTop"] or id=="inventoryNo":
					start.append(extra)
				elif id in ["samplePin"] or cls=="dressCompass":
					continue
				elif cls=="angles" or cls=="headGesture" or id in ["organCaption","sampleState"]:
					finish.append(extra)
				else:
					row.append(extra)
			if row:
				var target := start if canvas.id=="dressView" else finish
				target.append({"tag":"div","cls":"angles","children":row})
		else:
			body.append(node)

func sync(root: Dictionary, animate: bool) -> void:
	if not root:
		visible = false
		data = {}
		session = ""
		stamp = -1
		return
	var next := hash(root)
	if stamp==next:
		return
	data = root
	stamp = next
	motion = animate
	visible = true
	var heading := S.find(root,"tag","h2")
	var canvas := {}
	for id in ["dressView","organView","neuroView","faceZoom","instrumentView","modelView"]:
		canvas = S.find(root,"id",id)
		if canvas:
			break
	var id := str(canvas.get("id",""))
	var preview := not id.is_empty()
	var face := id=="faceZoom"
	var start := []
	var finish := []
	var body := []
	_preview_parts(root.get("children",[]),canvas,start,finish,body)
	var horizontal := preview and not face and size.x>size.y*1.07 and size.x>=570
	var margin := 7 if minf(size.x,size.y)<520 else 22
	var w := minf(size.x-margin*2,1080 if horizontal else (780 if preview else 680))
	var h := minf(size.y-margin*2,890 if preview else 810)
	var pad := 10 if w<520 or h<470 else 17
	var head := 49 if pad==10 else 59
	if face:
		w = minf(w,h-head+pad)
		h = w+head-pad
	elif not preview and body.size()<5 and S.plain(root).length()<220:
		h = minf(h,head+clampf(116+body.size()*59,260,480))
		w = minf(w,506)
	S.place(panel,(size.x-w)*.5,(size.y-h)*.5,w,h)
	_header(heading,w,head)
	var available := Vector2(w-pad*2,h-head-pad)
	var body_pos := Vector2(pad,head)
	var next_session := id if preview else title.text
	var opening := session != next_session
	if opening:
		session = next_session
		scroll.scroll_vertical = 0
		# faceZoom renders at full resolution in the same studio pass as
		# the wardrobe. The HUD portrait is only a loading fallback.
		view.texture = textures.get("studio",textures.get("portrait") if face else null)
		if animate:
			panel.modulate.a = .4
			create_tween().tween_property(panel,"modulate:a",1.0,.15)
	stage.visible = preview
	view.visible = preview
	if preview:
		var stage_size := available
		if horizontal:
			stage_size.x = minf(available.x*.47,available.x-274)
			body_pos.x += stage_size.x+10
			available.x -= stage_size.x+10
		elif not face:
			stage_size.y = minf(available.y*.51,432)
			body_pos.y += stage_size.y+8
			available.y -= stage_size.y+8
		S.place(stage,pad,head,stage_size.x,stage_size.y)
		view.view_id = id
		view.name = id
		S.full(view,2)
		if opening and id=="dressView":
			view.grab_focus()
		for form_part in [top,lower]:
			var extras: Array = start if form_part==top else finish
			form_part.visible = not extras.is_empty()
			if extras:
				var extent := minf(stage_size.x-14,310)
				form_part.sync(extras,extent,12)
				form_part.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP if form_part==top else Control.PRESET_CENTER_BOTTOM)
				form_part.grow_vertical = Control.GROW_DIRECTION_END if form_part==top else Control.GROW_DIRECTION_BEGIN
				form_part.offset_left = -extent*.5
				form_part.offset_right = extent*.5
				form_part.offset_top = 6 if form_part==top else -6
				form_part.offset_bottom = form_part.offset_top
		var marker := S.find(root,"id","samplePin")
		sample.visible = S.visible_node(marker)
		if sample.visible:
			var marker_style: Dictionary = marker.get("style",{})
			var x := float(str(marker_style.get("left","0")).trim_suffix("px"))
			var y := float(str(marker_style.get("top","0")).trim_suffix("px"))
			S.place(sample,x-7,y-7,14,14)
	scroll.visible = not face
	if scroll.visible:
		S.place(scroll,body_pos.x,body_pos.y,available.x,available.y)
		form.sync(body,available.x-10,13 if available.x<470 else 14)

