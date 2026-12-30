extends Control

# HUD geometry is in logical viewport units. The simulation's projection
# is independent of folding, scrolling and live measurements.
const S = preload("res://ui/skin.gd")
const Dialog = preload("res://ui/dialog.gd")
const Form = preload("res://ui/form.gd")
const Monitor = preload("res://ui/monitor.gd")
const Carousel = preload("res://ui/carousel.gd")
signal action(event: Dictionary)

var state := {}
var ui := {}
var textures := {}
var stamps := {}
var tweens := {}
var chrome: Control
var dialog: Dialog
var restore: Button
var restore_badge: TextureRect
var local_buttons := {}
var touch_ids := {}
var top_modes: Panel
var top_keys: Panel
var rails := {}
var pin_note: Panel
var perf: Label
var aim: Monitor
var charge: Panel
var signals_panel: Panel
var signals_graph: Monitor
var face: Panel
var portrait: TextureRect
var speech: Panel
var scope: Monitor
var line: Label
var line_box: ScrollContainer
var resume: Button
var rack: Panel
var quick: Carousel
var bar: Panel
var tuning: Form
var drawer: Panel
var tools_scroll: ScrollContainer
var layers := {}
var progress: Button
var meter: ProgressBar
var metrics := {}
var animation := true
var active_sheet := ""

func _ready() -> void:
	mouse_filter = MOUSE_FILTER_IGNORE
	S.full(self)
	chrome = Control.new()
	chrome.mouse_filter = MOUSE_FILTER_IGNORE
	add_child(chrome)
	S.full(chrome)
	aim = Monitor.new()
	aim.mode = "aim"
	chrome.add_child(aim)
	S.full(aim)
	top_modes = S.glass(chrome,26)
	top_keys = S.glass(chrome,26)
	for id in ["west","east"]:
		var rail := S.glass(chrome,19)
		rail.name = id
		rails[id] = rail
	pin_note = S.glass(chrome,12)
	S.full(S.label(pin_note,"点选要固定的按钮，再点「完成」",12,S.GOLD,true),6)
	perf = S.label(chrome,"",11,S.ICE,true)
	perf.autowrap_mode = TextServer.AUTOWRAP_WORD
	perf.add_theme_stylebox_override("normal",S.box(Color("#071124d4"),7,S.EDGE,4))
	perf.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	charge = S.glass(chrome)
	signals_panel = S.glass(chrome)
	signals_graph = Monitor.new()
	signals_panel.add_child(signals_graph)
	S.full(signals_graph)
	face = S.glass(chrome)
	var enlarge := _key(face,"portrait","","",false,"查看面部特写")
	S.full(enlarge,3)
	portrait = S.picture(enlarge,textures.get("portrait"))
	portrait.flip_v = true
	S.full(portrait)
	enlarge.clip_children = CanvasItem.CLIP_CHILDREN_AND_DRAW
	enlarge.add_theme_stylebox_override("normal",S.box(Color("#142338"),15))
	_key(face,"foldFace","","minimize",false,"收起角色特写")
	speech = S.glass(chrome)
	_key(speech,"foldSpeech","","minimize",false,"收起弥生对话")
	scope = Monitor.new()
	scope.mode = "scope"
	speech.add_child(scope)
	line_box = S.scroll(speech)
	line = S.label(line_box,"",13,S.TEXT,true)
	resume = _key(speech,"recover","立即恢复","bed",false,"立即恢复生命力、理智和全部部位")
	S.tint_button(resume,false,false,S.INK,true)
	resume.add_theme_constant_override("icon_max_width",16)
	rack = S.glass(chrome)
	quick = Carousel.new()
	rack.add_child(quick)
	quick.choose.connect(func(i): action.emit({"type":"tool","index":i}))
	_key(rack,"toolFold","","down",false,"收起工具栏 · H")
	_key(rack,"allTools","全部","grid",false,"全部工具")
	bar = S.glass(chrome,17)
	tuning = Form.new()
	bar.add_child(tuning)
	tuning.action.connect(action.emit)
	for key in ["tool","sheet","context"]:
		var panel := S.glass(chrome,18,Color("#0c182df5"))
		var scroll := S.scroll(panel)
		var form := Form.new()
		scroll.add_child(form)
		form.action.connect(action.emit)
		form.minimum_size_changed.connect(_invalidate_size)
		layers[key] = {"panel":panel,"scroll":scroll,"form":form}
	progress = _key(chrome,"toolProgress","","",true,"取消当前操作")
	progress.add_theme_stylebox_override("normal",S.box(S.PANEL,16,S.EDGE))
	meter = ProgressBar.new()
	progress.add_child(meter)
	meter.mouse_filter = MOUSE_FILTER_IGNORE
	meter.show_percentage = false
	meter.add_theme_stylebox_override("background",S.box(S.CLEAR,1))
	meter.add_theme_stylebox_override("fill",S.box(S.GOLD,2))
	drawer = S.glass(chrome,20,Color("#0b172bf8"))
	restore = _key(self,"showUI","","view",false,"恢复界面 · 长按切换操作模式")
	# The restore button sits directly on an input-transparent root. Consume
	# the initial press so the scene cannot capture the corresponding release.
	restore.mouse_filter = MOUSE_FILTER_STOP
	restore.add_theme_stylebox_override("normal",S.box(S.PANEL,23,S.EDGE))
	restore_badge = S.picture(restore,S.icon("case"),S.GOLD)
	S.place(restore_badge,31,27,14,14)
	restore.button_down.connect(_restore_pointer.bind("pointerdown"))
	restore.button_up.connect(_restore_pointer.bind("pointerup"))
	dialog = Dialog.new()
	add_child(dialog)
	dialog.action.connect(action.emit)
	for key in textures:
		dialog.set_view(key,textures[key])
	dialog.hide()
	restore.hide()
	chrome.hide()
	resized.connect(_resize)
	_resize()

func set_view(pass_name: String, texture: Texture2D) -> void:
	textures[pass_name] = texture
	if dialog:
		dialog.set_view(pass_name,texture)
	if pass_name=="portrait" and portrait:
		portrait.texture = texture

func _restore_pointer(type: String) -> void:
	var p := restore.get_global_rect().get_center()
	action.emit({"type":type,"id":"showUI","pointerId":-11,"pointerType":"mouse","x":p.x,"y":p.y,"buttons":1 if type=="pointerdown" else 0})

func _press(id: String) -> void:
	action.emit({"type":"click","id":id})

func _key(parent: Control, id: String, value := "", glyph := "", active := false, tip := "") -> Button:
	var b := S.button(parent,value,_press.bind(id),13,glyph,active,true)
	b.name = id
	b.tooltip_text = tip
	b.accessibility_name = tip if tip else value
	local_buttons[id] = b
	return b

func _invalidate_size() -> void:
	# A wrapped label may settle a frame after a tool sheet is populated.
	if stamps.erase("geometry"):
		_settle.call_deferred()

func _settle() -> void:
	if is_inside_tree() and state and not stamps.has("geometry"):
		_render(false)

func _changed(key: String, data) -> bool:
	var stamp := hash(data)
	if stamps.get(key,-1)==stamp:
		return false
	stamps[key] = stamp
	return true

func _motion(node: Control, x: float, y: float, w: float, h: float) -> void:
	var rect := Rect2(roundf(x),roundf(y),roundf(w),roundf(h))
	var old: Rect2 = node.get_meta("destination",Rect2())
	if old == rect:
		return
	node.set_meta("destination",rect)
	if tweens.has(node):
		tweens[node].kill()
	if not animation or not old.has_area():
		S.place(node,x,y,w,h)
		return
	var tween := node.create_tween().set_parallel().set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_QUART)
	tween.tween_property(node,"position",rect.position,.24)
	tween.tween_property(node,"size",rect.size,.24)
	tweens[node] = tween

func _resize() -> void:
	stamps.clear()
	metrics = _measure()
	if state:
		_render(false)

func _measure() -> Dictionary:
	var w := size.x
	var h := size.y
	var stacked := w<=540 or (w<=760 and h>620)
	var landscape := not stacked and h<=620
	var small := stacked and h<=700
	var laptop := w<=1060
	var gap := 5 if small else (6 if landscape else (8 if stacked else (9 if laptop else 12)))
	var edge := 9.0 if landscape else (clampf(w*.025,8,14) if stacked else clampf(w*.0175,14,32))
	var top := 41 if small else (42 if landscape else (46 if stacked else (48 if laptop else 52)))
	var foot := 80.0 if small else (82.0 if landscape else (clampf(w*.234,88,101) if stacked else (101.0 if laptop else 110.0)))
	var face_size := 65.0 if small else (72.0 if landscape else (clampf(w*.2,72,94) if stacked else (95.0 if laptop else 110.0)))
	var dock := 54.0 if small else (57.0 if landscape else (clampf(w*.156,58,70) if stacked else (67.0 if laptop else 76.0)))
	var key_h := 37 if landscape or small else (41 if stacked else 44)
	var rail_top := edge+top+clampf(h*.024,9,36)
	var rail_w := clampf(w*.113,80,99) if landscape else (48.0 if small else (54.0 if stacked else (61.0 if laptop else 68.0)))
	var charge_w := (w-edge*2)*.45-4 if stacked else (clampf(w*.21,147,198) if landscape else (190.0 if laptop else clampf(w*.18,206,265)))
	var status_w := (w-edge*2)*.55-4 if stacked else (clampf(w*.22,154,218) if landscape else (216.0 if laptop else clampf(w*.21,238,304)))
	var rack_base := h-edge-foot-(gap if stacked else (-38 if landscape else -24))
	var rack_max := w-2*edge if stacked else minf(754,w-2*(edge+status_w+8))
	return {"stacked":stacked,"landscape":landscape,"small":small,"gap":gap,"edge":edge,"top":top,"foot":foot,
		"face":face_size,"dock":dock,"key_h":key_h,"rail_top":rail_top,"rail_w":rail_w,"charge_w":charge_w,
		"status_w":status_w,"rack_base":rack_base,"rack_max":rack_max}

func view_insets() -> Array:
	var m := _measure()
	var reserve: float = size.y-m.rack_base+m.dock+m.key_h+m.gap
	if m.stacked:
		reserve += m.face+5
	if size.x<size.y:
		reserve -= 64
	return [0,m.edge+m.top,0,reserve]

func sync(data: Dictionary) -> void:
	if not data:
		return
	state = data
	ui = data.get("ui",{})
	if is_node_ready():
		_render(data.get("motion",true) and not data.get("economy",false))

func _render(animate: bool) -> void:
	if size.x<1 or size.y<1:
		return
	animation = animate
	dialog.sync(state.get("panel",{}) if state.get("dialog",false) else {},animate)
	dialog.view.set_guide(state.get("guide",{}))
	if dialog.visible and stamps.has("geometry"):
		return
	restore.visible = S.visible_node(ui.get("showUI",{}))
	chrome.visible = not restore.visible
	var m := metrics
	if restore.visible:
		S.place(restore,size.x-m.edge-48,m.edge,48,45)
		restore_badge.texture = S.icon("move" if state.drag else ("view" if state.move else "case"))
		return
	aim.sync(state)
	if scope.visible:
		scope.sync(state)
	# Projected guides and pulse phase change continuously. Geometry, button
	# state and labels usually stay unchanged for hundreds of frames.
	if not _changed("geometry",[ui,state.get("tools"),state.get("pinned"),state.get("order"),state.get("selected"),
		state.get("coins"),state.get("power"),state.get("pain"),state.get("mind"),state.get("health"),
		state.get("maxPain"),state.get("maxMind"),state.get("maxHealth"),state.get("line"),state.get("down"),
		state.get("hud"),state.get("move"),state.get("drag"),state.get("folded"),state.get("speechFolded"),
		state.get("faceFolded"),state.get("showPerf"),state.get("motion"),state.get("economy"),state.get("sound")]):
		return
	if _changed("top",[ui.get("topControls"),state.get("move"),state.get("drag"),state.get("sound")]):
		_top()
	if _changed("charge",[state.get("coins"),state.get("power")]):
		_energy()
	S.place(signals_panel,size.x-m.edge-m.status_w,size.y-m.edge-m.foot,m.status_w,m.foot)
	signals_graph.sync(state)
	var ordered: Array = state.get("order",[])
	if not ordered:
		ordered = range(state.get("tools",[]).size())
	if _changed("quick",[state.get("tools"),ordered,state.get("pinned"),state.get("selected"),state.get("motion"),state.get("economy")]):
		quick.sync(state,ordered)
	var folded: bool = state.get("folded",false)
	var rack_h: float = m.key_h if folded else m.dock
	var rack_y: float = m.rack_base-rack_h
	var key_y: float = rack_y-m.gap-m.key_h
	var corner_bottom: float = key_y-m.gap if m.stacked else size.y-m.edge-m.foot-m.gap
	if _changed("rack",[folded,quick.items.size()]):
		_rack(rack_y,rack_h,folded)
	var pop := S.find(ui.get("workbench",{}),"id","workOptions")
	var expanded := S.visible_node(ui.get("toolDetails",{})) or S.visible_node(pop)
	_corners(key_y,corner_bottom,expanded)
	if _changed("tool",[ui.get("turnPad"),ui.get("toolName"),ui.get("workbench"),ui.get("bladeDepth"),ui.get("pinchMode"),
		ui.get("inspectTool"),ui.get("toolDetails"),state.get("drag"),state.get("move"),folded,state.get("faceFolded"),state.get("speechFolded")]):
		_bar(key_y)
	for id in rails:
		if _changed(id,[ui.get(id),state.get("hud",{}).get(id),corner_bottom,state.get("down")]):
			_side(id,corner_bottom-m.face-m.gap)
	pin_note.visible = S.visible_node(ui.get("pinNote",{}))
	var note_w := minf(258,size.x-m.rail_w*2-16)
	S.place(pin_note,(size.x-note_w)*.5,m.rail_top,note_w,44)
	_overlays(key_y,pop)
	_drawer(ordered,rack_y)
	perf.visible = state.get("showPerf",false)
	if perf.visible:
		var lines := PackedStringArray()
		var meter: Dictionary = ui.get("frameMeter",{})
		if S.visible_node(meter):
			for item in meter.get("children",[]):
				var msg := S.plain(item)
				if not msg.is_empty():
					lines.append(msg.replace("　接触峰值","\n接触峰值").replace("　","  "))
		perf.text = "\n".join(lines) if lines.size() else str(Engine.get_frames_per_second())+" FPS"
		var width := minf(320,size.x-m.rail_w*2-10)
		S.place(perf,(size.x-width)*.5,m.rail_top,width,28)
		perf.size.y = maxf(28,perf.get_minimum_size().y)


func _top() -> void:
	S.remove_all(top_modes)
	S.remove_all(top_keys)
	var m := metrics
	var h: float = m.top
	var cell := minf(h-5,(size.x-2*m.edge-13)/8.0)
	var mode_w := minf(h*1.84,cell*2-4)
	for row in [top_modes,top_keys]:
		var modes: bool = row==top_modes
		var ids := ["drag","camera"] if modes else ["hideUI","full","audio","settings"]
		var icons := ["move","view"] if modes else ["hideUI","full","sound" if state.get("sound",true) else "mute","gear"]
		var pitch := mode_w if modes else cell
		var w := pitch*ids.size()+8
		S.place(row,m.edge if modes else size.x-m.edge-w,m.edge,w,h)
		for i in ids.size():
			var item := S.find(ui.get("topControls",{}),"id",ids[i])
			var chosen: bool = item.get("pressed",false) if ids[i]!="audio" else false
			if ids[i]=="full" and chosen:
				icons[i] = "minimize"
			var b := _key(row,ids[i],(["拖动","视角"][i] if modes else ""),icons[i],chosen,item.get("title",""))
			S.place(b,4+i*pitch,4,pitch-1,h-8)

func _side(id: String, limit: float) -> void:
	var rail: Panel = rails[id]
	var m := metrics
	var model: Dictionary = ui.get(id,{})
	var list := S.find(model,"id",id+"List")
	var toggle := S.find(model,"cls","railToggle")
	var fix := S.find(model,"cls","fixKeys")
	var open: bool = toggle.get("expanded",true)
	var buttons := []
	var pins: Array = state.get("hud",{}).get(id,{}).get("pins",[])
	for child in list.get("children",[]):
		if S.visible_node(child) and (open or child.get("id","") in pins):
			buttons.append(child)
	var two: bool = m.landscape and buttons.size()>1
	var w: float = m.rail_w if open or buttons else (46.0 if m.landscape else m.rail_w-10)
	if m.landscape and not two:
		w = 48
	var toggle_h := 26 if m.landscape else 32
	var fix_h := (27 if m.landscape else (38 if m.stacked else 43)) if open else 0
	var pitch := clampf(size.y*.0645,48,62)
	if m.stacked:
		pitch = 42 if m.small else clampf(size.y*.059,45,54)
	var rows := ceili(buttons.size()*.5) if two else buttons.size()
	var available: float = limit-m.rail_top-toggle_h-fix_h-8
	if m.landscape:
		pitch = floorf(clampf(available/3,30,45))
	var count := mini(rows,maxi(1,floori(available/pitch)))
	var height := toggle_h+fix_h+count*pitch+8
	var right := id=="east"
	var old_scroll: ScrollContainer = rail.get_node_or_null("Keys")
	var offset := old_scroll.scroll_vertical if old_scroll and open else 0
	S.remove_all(rail)
	_motion(rail,size.x-w if right else 0,m.rail_top,w,height)
	var style := S.box(S.PANEL,18,S.GOLD if "choosing" in model.get("cls","") else S.EDGE,0,8).duplicate() as StyleBoxFlat
	style.set_corner_radius(CORNER_TOP_RIGHT if right else CORNER_TOP_LEFT,0)
	style.set_corner_radius(CORNER_BOTTOM_RIGHT if right else CORNER_BOTTOM_LEFT,0)
	rail.add_theme_stylebox_override("panel",style)
	var collapse := S.button(rail,"",action.emit.bind(S.target(toggle)),14,"chevron",false,true)
	collapse.name = id+"Toggle"
	collapse.tooltip_text = toggle.get("title","")
	S.place(collapse,3,4,w-6,toggle_h)
	if open==right:
		collapse.pivot_offset = collapse.size*.5
		collapse.rotation = PI
	if buttons:
		var scroll := S.scroll(rail)
		scroll.name = "Keys"
		S.place(scroll,2,toggle_h+4,w-4,count*pitch)
		var grid := GridContainer.new()
		scroll.add_child(grid)
		grid.columns = 2 if two else 1
		grid.size_flags_horizontal = S.FILL
		grid.add_theme_constant_override("v_separation",0)
		grid.add_theme_constant_override("h_separation",0)
		var cell_w := (w-4-(4 if count<rows else 0))/(2 if two else 1)
		for item in buttons:
			var pinned: bool = item.id in pins
			var active: bool = pinned or item.get("expanded",false) or "injured" in item.get("cls","") or "moved" in item.get("cls","") or "holding" in item.get("cls","")
			var tint := S.GOLD if active else S.TEXT
			var b := _key(grid,item.id,"","",pinned and fix.get("pressed",false),item.get("title",item.get("label","")))
			b.custom_minimum_size = Vector2(0,pitch)
			b.size_flags_horizontal = S.FILL
			b.disabled = item.get("disabled",false)
			b.modulate.a = .48 if b.disabled else 1.0
			var symbol := str(S.find(item,"tag","i").get("data",{}).get("i",""))
			var icon := S.picture(b,S.icon(symbol),tint)
			var icon_h := clampf(pitch*.44,15,23)
			S.place(icon,(cell_w-icon_h)*.5,(pitch-icon_h-15)*.42,icon_h,icon_h)
			var name_text := S.plain(item)
			var px := mini(12,floori((cell_w-1)/maxi(1,name_text.length())))
			var label := S.label(b,name_text,mini(px,10 if m.landscape else (11 if m.stacked else 12)),tint)
			label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
			S.place(label,0,pitch*.5+1,cell_w,pitch*.5-2)
			if pinned:
				var dot := Panel.new()
				b.add_child(dot)
				dot.mouse_filter = MOUSE_FILTER_IGNORE
				dot.add_theme_stylebox_override("panel",S.box(S.GOLD,3))
				S.place(dot,cell_w-8,4,5,5)
		if offset:
			scroll.set_deferred("scroll_vertical",offset)
	if open:
		var save := S.button(rail,S.plain(fix),action.emit.bind(S.target(fix)),11,"pin",fix.get("pressed",false),true)
		save.name = id+"Fix"
		save.tooltip_text = fix.get("title","")
		S.place(save,3,height-4-fix_h,w-6,fix_h)

func _money(value) -> String:
	var raw := str(int(value))
	var result := ""
	for i in raw.length():
		if i and (raw.length()-i)%3==0:
			result += ","
		result += raw[i]
	return result

func _energy() -> void:
	S.remove_all(charge)
	var m := metrics
	var w: float = m.charge_w
	var h: float = m.foot
	var pad := 9 if w<190 else 13
	var px := 11 if w<180 else 13
	var coins := _money(state.get("coins",0))
	var amount := _money(state.get("power",0))
	S.place(charge,m.edge,size.y-m.edge-h,w,h)
	var heading := "电量" if w<158 or coins.length()>7 else "储存电量"
	var wallet_w := minf(w-55,coins.length()*px*.63+22)
	S.place(S.picture(charge,S.icon("bolt"),S.GOLD),pad,8,px+3,px+3)
	S.place(S.label(charge,heading,px),pad+px+5,5,w-wallet_w-pad*2-px-5,px+10)
	S.place(S.picture(charge,S.icon("coin"),S.GOLD),w-pad-wallet_w,8,px+3,px+3)
	var wallet := S.label(charge,coins,px if coins.length()<9 else 10,S.GOLD)
	wallet.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	S.place(wallet,w-pad-wallet_w+px+4,5,wallet_w-px-4,px+10)
	var sell_h := 27 if h<92 else 32
	var sell_y := h-pad*.7-sell_h
	var price_px := clampi(int((w-2*pad-30)/maxi(1,amount.length())*1.55),13,23 if h<100 else 28)
	var number := S.label(charge,amount,price_px)
	var extent := minf(number.get_theme_default_font().get_string_size(amount,HORIZONTAL_ALIGNMENT_LEFT,-1,price_px).x+6,w-pad*2-26)
	S.place(number,pad,px+7,extent,sell_y-px-6)
	S.place(S.label(charge,"kWh",11,S.ICE),pad+extent,px+11,32,sell_y-px-13)
	var b := _key(charge,"sell","","",false,ui.get("sell",{}).get("title","出售电量"))
	S.tint_button(b,false,false,S.INK,true)
	S.place(b,pad,sell_y,w-pad*2,sell_h)
	var caption := "出售" if w<167 or amount.length()>7 else "出售电量"
	S.place(S.label(b,caption,px,S.INK),9,0,56,sell_h)
	var income := S.label(b,"+"+amount,px if amount.length()<=8 else 10,S.INK)
	income.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	var coin_w := minf(amount.length()*px*.63+px,b.size.x-caption.length()*px-26)
	S.place(income,b.size.x-coin_w-9,0,coin_w,sell_h)
	if b.size.x-coin_w-28>caption.length()*px+6:
		S.place(S.picture(b,S.icon("coin"),S.INK),b.size.x-coin_w-26,(sell_h-14)*.5,14,14)


func _corners(key_y: float, bottom: float, expanded: bool) -> void:
	var m := metrics
	var mini_face: bool = state.get("faceFolded",false)
	var mini_speech: bool = state.get("speechFolded",false)
	var down: bool = state.get("down",false)
	var face_dim: float = m.key_h if mini_face else m.face
	var speech_w: float = m.key_h if mini_speech else (clampf(size.x*.55,185,255) if m.stacked else m.status_w)
	var speech_h: float = m.key_h if mini_speech else maxf(m.face,76)
	var top_y := bottom-speech_h
	var crowded: bool = m.stacked and mini_face and mini_speech and size.x<385
	var mini_y: float = key_y-(m.key_h+4 if crowded else 0)
	face.visible = mini_face or not (m.stacked and expanded)
	speech.visible = mini_speech or down or not (m.stacked and expanded)
	_motion(face,m.edge,mini_y if mini_face else bottom-face_dim,face_dim,face_dim)
	_motion(speech,size.x-m.edge-speech_w,mini_y if mini_speech else top_y,speech_w,speech_h)
	var button_size := 25 if m.stacked or m.landscape else 30
	for node in [face,speech]:
		var small := mini_face if node==face else mini_speech
		var w: float = face_dim if node==face else speech_w
		var b: Button = local_buttons.foldFace if node==face else local_buttons.foldSpeech
		b.icon = S.icon(("face" if node==face else "chat") if small else "minimize")
		b.tooltip_text = ("展开" if small else "收起")+("角色特写" if node==face else "弥生对话")
		if small:
			S.place(b,1,1,w-2,w-2)
		else:
			S.place(b,w-button_size-4,4,button_size,button_size)
	local_buttons.portrait.visible = not mini_face
	if not speech.has_node("Speaker"):
		var name_label := S.label(speech,"弥生",13,S.GOLD)
		name_label.name = "Speaker"
		var no := S.label(speech,"No. 07",10,S.ICE)
		no.name = "Number"
	var speaker := speech.get_node("Speaker") as Label
	var number := speech.get_node("Number") as Label
	speaker.visible = not mini_speech
	number.visible = not mini_speech
	number.text = "昏迷中" if down else "No. 07"
	S.place(speaker,10,5,30,22)
	S.place(number,42,6,43,20)
	scope.visible = not mini_speech and not down
	S.place(scope,88,8,speech_w-99-button_size,17)
	line_box.visible = not mini_speech
	var msg: String = state.get("line","")
	if line.text != msg:
		line.text = msg
		line_box.scroll_vertical = 0
	line.add_theme_font_size_override("font_size",12 if speech_h<98 else 13)
	S.place(line_box,10,29,speech_w-17,speech_h-35)
	resume.visible = down
	if down:
		S.place(resume,speech_w-121 if mini_speech else 0,-39,121 if mini_speech else speech_w,36)

func _rack(y: float, h: float, folded: bool) -> void:
	var m := metrics
	var key_w := 37.0 if m.stacked or m.landscape else 47.0
	var w := 2*key_w+10 if folded else minf(m.rack_max,(quick.items.size() | 1)*(h-8)+key_w*2+12)
	_motion(rack,(size.x-w)*.5,y,w,h)
	quick.visible = not folded
	S.place(quick,key_w+4,4,w-2*key_w-8,h-8)
	var fold: Button = local_buttons.toolFold
	fold.icon = S.icon("up" if folded else "down")
	fold.tooltip_text = ("展开" if folded else "收起")+"工具栏 · H"
	S.place(fold,3,3,key_w,h-6)
	var all: Button = local_buttons.allTools
	all.text = "" if folded else "全部"
	all.icon_alignment = HORIZONTAL_ALIGNMENT_CENTER
	all.vertical_icon_alignment = VERTICAL_ALIGNMENT_CENTER if folded else VERTICAL_ALIGNMENT_TOP
	all.add_theme_font_size_override("font_size",11)
	S.place(all,w-key_w-3,3,key_w,h-6)

func _bar(y: float) -> void:
	for child in bar.get_children():
		if child != tuning:
			bar.remove_child(child)
			child.queue_free()
	var m := metrics
	var moving: bool = state.get("move",false) or state.get("drag",false)
	var turns := S.visible_node(ui.get("turnPad",{}))
	var model := {}
	if turns:
		model = ui.turnPad
	elif not moving:
		for id in ["bladeDepth","pinchMode","workbench"]:
			if S.visible_node(ui.get(id,{})):
				model = S.find(ui[id],"cls","workRow") if id=="workbench" else ui[id]
				break
	var left: bool = state.get("faceFolded",false)
	var right: bool = state.get("speechFolded",false)
	var margin: float = m.edge
	var reserve: float = m.key_h+4 if m.stacked else 0
	var wrap: bool = m.stacked and left and right and size.x<385
	var low: float = margin+(reserve if left and not wrap else 0)
	var high: float = size.x-margin-(reserve if right and not wrap else 0)
	var caption: String = S.plain(ui.get("toolName",{}))
	if not caption and state.get("tools",[]):
		caption = state.tools[int(state.selected)].name
	var name_w := clampf(caption.length()*13+24,60,115)
	var n: int = model.get("children",[]).size()
	var natural := name_w+42+(n*46 if n else 0)
	var max_w: float = high-low if m.stacked else m.rack_max
	var w := minf(max_w,218 if turns else (180 if moving else natural))
	var x := clampf((size.x-w)*.5,low,high-w)
	var h: float = m.key_h
	_motion(bar,x,y,w,h)
	tuning.visible = not model.is_empty()
	if turns:
		tuning.sync([model],w-8,13)
		S.place(tuning,4,3,w-8,h-6)
		return
	var title := _key(bar,"toolName",caption,"",false,ui.get("toolName",{}).get("title","工具说明"))
	title.add_theme_font_size_override("font_size",12 if w<natural else 13)
	var title_w := minf(name_w,w*.33) if n else name_w
	S.place(title,4,3,title_w,h-6)
	if moving:
		var exit := _key(bar,"resumeTool","退出视角" if state.move else "退出拖动","close")
		S.place(exit,5+title_w,3,w-title_w-9,h-6)
		return
	var inspect := _key(bar,"inspectTool","","cube",false,"查看工具 3D 模型")
	inspect.disabled = ui.get("inspectTool",{}).get("disabled",false)
	S.place(inspect,w-34,3,31,h-6)
	if n:
		var tune_w := w-title_w-41
		tuning.sync([model],tune_w,12)
		S.place(tuning,title_w+5,4,tune_w,h-8)

func _popup(key: String, data: Array, rect: Rect2, below := false) -> void:
	var layer: Dictionary = layers[key]
	var panel: Panel = layer.panel
	if not data:
		layer.form.busy.clear()
		panel.hide()
		return
	var form: Form = layer.form
	form.sync(data,rect.size.x-24,13)
	var max_h := rect.size.y
	var h := minf(max_h,maxf(52,form.get_combined_minimum_size().y+22))
	if not panel.visible:
		layer.scroll.scroll_vertical = 0
		if animation:
			panel.modulate.a = .3
			panel.create_tween().tween_property(panel,"modulate:a",1,.14)
	panel.show()
	S.place(panel,rect.position.x,rect.end.y-h if below else rect.position.y,rect.size.x,h)
	S.place(layer.scroll,10,10,rect.size.x-20,h-20)

func _overlays(key_y: float, options: Dictionary) -> void:
	var m := metrics
	var top: float = m.rail_top
	var width := minf(size.x-m.rail_w*2-12,378)
	var active: Array = []
	for id in ["poseList","whiteLights","binActions","cleanPanel"]:
		if S.visible_node(ui.get(id,{})):
			active = [ui[id]]
			break
	var current_sheet := str(active[0].get("id","")) if active else ""
	if current_sheet!=active_sheet:
		layers.sheet.scroll.scroll_vertical = 0
		active_sheet = current_sheet
	var west: bool = active and active[0].get("id","")=="whiteLights"
	var x: float = m.rail_w+6 if west else size.x-m.rail_w-6-width
	_popup("sheet",active,Rect2(x,top,width,minf(size.y-top-8,420)))
	var context := []
	var below := false
	for id in ["bladeSetup","lidTape"]:
		if S.visible_node(ui.get(id,{})):
			context = [ui[id]]
			below = "below" in ui[id].get("cls","")
			break
	_popup("context",context,Rect2((size.x-width)*.5,top,width,key_y-7-top),below)
	var extra := []
	var moving: bool = state.get("move",false) or state.get("drag",false)
	if S.visible_node(options) and not moving:
		extra.append(options)
	if S.visible_node(ui.get("toolDetails",{})):
		var detail: Dictionary = ui.toolDetails
		var paragraph := S.plain(S.find(detail,"id","desc"))
		if moving:
			paragraph = "拖动转镜，右键平移，滚轮缩放。双指平移或缩放。" if state.move else "旋转两指连线，开合升降。滚轮升降，空格翻面。"
		var title := S.plain(S.find(detail,"id","toolType"))
		extra.append({"tag":"p","text":(title+"\n" if title and not moving else "")+paragraph})
	var extent := minf(371,size.x-m.edge*2)
	_popup("tool",extra,Rect2((size.x-extent)*.5,top,extent,key_y-8-top),true)
	var work: Dictionary = ui.get("toolProgress",{})
	progress.visible = S.visible_node(work)
	if progress.visible:
		progress.text = S.plain(S.find(work,"tag","span"))+"   ×"
		var w := minf(width,progress.text.length()*14+34)
		S.place(progress,(size.x-w)*.5,top,w,42)
		var scale_x := str(S.find(work,"tag","i").get("style",{}).get("transform","scaleX(0)"))
		meter.value = float(scale_x.trim_prefix("scaleX(").trim_suffix(")"))*100
		S.place(meter,9,37,w-18,3)


func _drawer(order: Array, bottom: float) -> void:
	var open := S.visible_node(ui.get("toolBoxPanel",{}))
	var was_open := drawer.visible
	drawer.visible = open
	var filter_only: bool = ui.get("pinFilter",{}).get("pressed",false)
	if not open or not (_changed("drawer",[order,state.get("pinned"),state.get("tools"),state.get("selected"),filter_only,bottom]) or not was_open):
		return
	S.remove_all(drawer)
	var m := metrics
	var w := minf(size.x-2*m.edge,641)
	var h := minf(bottom-m.top-m.edge-16,485)
	var columns := clampi(floori((w-26)/72),4,7)
	var pitch := floorf((w-26)/columns)
	var tile_h := minf(86,pitch+10)
	var pins: Array = state.get("pinned",[])
	var list := pins.duplicate()
	var owned := 0
	for id in order:
		if id not in pins and not filter_only:
			list.append(id)
		if not state.tools[int(id)].get("locked",false):
			owned += 1
	h = minf(h,ceili(float(list.size())/columns)*tile_h+66)
	S.place(drawer,(size.x-w)*.5,bottom-h-7,w,h)
	var title := S.label(drawer,"工具箱　%02d / %d" % [owned,order.size()],13,S.ICE)
	var start := w-(212 if w>395 else 134)
	S.place(title,14,7,start-16,36)
	var filter := _key(drawer,"pinFilter","收藏 "+str(pins.size()),"star",filter_only,"只看收藏")
	S.place(filter,start,7,82,36)
	var close := _key(drawer,"closeTools","","close",false,"关闭工具箱")
	S.place(close,w-45,7,36,36)
	tools_scroll = S.scroll(drawer)
	S.place(tools_scroll,10,49,w-20,h-58)
	if w>395:
		for i in 2:
			var arrow := S.button(drawer,"",_page.bind(-1 if i==0 else 1),14,"up" if i==0 else "down")
			S.place(arrow,start+86+40*i,7,36,36)
	var grid := GridContainer.new()
	grid.columns = columns
	tools_scroll.add_child(grid)
	grid.add_theme_constant_override("h_separation",4)
	grid.add_theme_constant_override("v_separation",4)
	grid.size_flags_horizontal = S.FILL
	var selected_row := 0
	for index in list.size():
		var i := int(list[index])
		var tool: Dictionary = state.tools[i]
		var active := i==int(state.selected)
		if active:
			selected_row = floori(index/float(columns))
		var slot := Control.new()
		grid.add_child(slot)
		slot.size_flags_horizontal = S.FILL
		slot.custom_minimum_size.y = tile_h-4
		var b := S.button(slot,"",action.emit.bind({"type":"tool","index":i}),12,"",active)
		b.name = "tool"+str(i)
		b.tooltip_text = tool.name+" · "+("解锁需要 "+str(int(tool.price))+" 金币" if tool.locked else tool.desc)
		b.accessibility_name = tool.name
		S.full(b)
		var img := S.picture(b,S.sprite(i))
		img.modulate.a = .47 if tool.locked else 1.0
		S.place(img,5,4,pitch-14,tile_h-31)
		var caption := S.label(b,tool.name,11 if pitch<78 else 12,S.GOLD if active else S.TEXT)
		caption.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		S.place(caption,0,tile_h-27,pitch-4,21)
		if tool.locked:
			S.place(S.picture(b,S.icon("lock"),S.GOLD),4,5,14,14)
		var star := S.button(slot,"",action.emit.bind({"type":"pin","index":i}),11,"star",i in pins,true)
		star.name = "pin"+str(i)
		star.tooltip_text = ("取消收藏" if i in pins else "收藏并置顶")+tool.name
		S.place(star,pitch-33,1,29,29)
	if not was_open:
		tools_scroll.set_deferred("scroll_vertical",int(maxf(0,(selected_row+1)*tile_h-h+58)))

func _page(step: int) -> void:
	tools_scroll.scroll_vertical += step*int(tools_scroll.size.y*.86)


# Godot promotes the first finger to a mouse for ordinary native controls.
# Keep subsequent tool adjustments independent of the captured scene drag.
func _button_at(parent: Control, point: Vector2) -> Control:
	if not parent.is_visible_in_tree():
		return null
	var inside := parent.get_global_rect().has_point(point)
	if parent.clip_contents and not inside:
		return null
	if inside and parent is Button and not parent.disabled:
		return parent
	if inside and parent is HSlider and parent.editable:
		return parent
	for i in range(parent.get_child_count()-1,-1,-1):
		var child := parent.get_child(i)
		if child is Control:
			var picked := _button_at(child,point)
			if picked:
				return picked
	return null

func _touch_value(slider: HSlider, point: Vector2) -> void:
	var rect := slider.get_global_rect()
	var u := clampf((point.x-rect.position.x-8)/maxf(rect.size.x-16,1),0,1)
	slider.value = lerpf(slider.min_value,slider.max_value,u)

func _input(event: InputEvent) -> void:
	if not is_node_ready():
		return
	if event is InputEventKey and event.pressed and drawer.visible and chrome.visible and not dialog.visible:
		if event.keycode in [KEY_PAGEUP,KEY_PAGEDOWN]:
			_page(1 if event.keycode==KEY_PAGEDOWN else -1)
			get_viewport().set_input_as_handled()
	if event is InputEventMouseMotion and not dialog.visible and event.button_mask&MOUSE_BUTTON_MASK_LEFT:
		_recede(event.position)
	elif event is InputEventMouseButton and not event.pressed:
		_recede(Vector2(-100,-100))
	if event is not InputEventScreenTouch and event is not InputEventScreenDrag:
		return
	var id: int = event.index
	if event is InputEventScreenTouch and event.pressed:
		var target: Control
		if touch_ids and chrome.visible and not dialog.visible:
			for region in [bar,layers.tool.panel,layers.context.panel,progress,top_modes]:
				target = _button_at(region,event.position)
				if target:
					break
		touch_ids[id] = {"target":target,"origin":event.position}
		if target:
			get_viewport().set_input_as_handled()
			if target is HSlider:
				target.drag_started.emit()
				_touch_value(target,event.position)
		return
	if not touch_ids.has(id):
		return
	var record: Dictionary = touch_ids[id]
	if event is InputEventScreenTouch:
		touch_ids.erase(id)
	if not is_instance_valid(record.target):
		return
	var target: Control = record.target
	get_viewport().set_input_as_handled()
	if target is HSlider:
		_touch_value(target,event.position)
		if event is InputEventScreenTouch:
			target.drag_ended.emit(true)
	elif event is InputEventScreenTouch and not event.canceled and record.origin.distance_to(event.position)<12:
		if target.is_visible_in_tree() and target.get_global_rect().has_point(event.position):
			if target is CheckBox:
				target.button_pressed = not target.button_pressed
			elif target is ColorPickerButton:
				target.get_popup().popup_centered()
			else:
				target.pressed.emit()

func _recede(point: Vector2) -> void:
	for corner in [face,speech]:
		var over: bool = corner.get_global_rect().grow(14).has_point(point)
		corner.modulate.a = .42 if over and not (corner==speech and state.get("down",false)) else 1.0

func _notification(what: int) -> void:
	if what==NOTIFICATION_APPLICATION_FOCUS_OUT:
		touch_ids.clear()
		if is_node_ready():
			_recede(Vector2(-100,-100))

