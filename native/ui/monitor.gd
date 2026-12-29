extends Control

const S = preload("res://ui/skin.gd")
const KEYS = ["pain","mind","health"]
const CAPS = ["maxPain","maxMind","maxHealth"]
const TONES = [Color("#e8c4c5"),Color("#c3cefd"),Color("#b7e1e7")]
const WAVE = [0,0,0,0,.04,.09,.05,0,0,-.15,1,-.7,.29,0,0,.03,.14,.19,.12,.03,0,0,0,0,0]

var mode := "signals"
var state := {}
var stamp := -1

func _ready() -> void:
	mouse_filter = MOUSE_FILTER_IGNORE

func sync(data: Dictionary) -> void:
	state = data
	var next := 0
	match mode:
		"signals":
			next = hash([data.get("pain"),data.get("health"),data.get("mind"),data.get("maxHealth"),data.get("maxMind"),data.get("maxPain")])
		"scope":
			next = hash([data.get("pulse"),data.get("amplitude")])
		"aim":
			var ui: Dictionary = data.get("ui",{})
			next = hash([data.get("frame"),ui.get("brushGuide"),ui.get("gripLine"),ui.get("reticle"),ui.get("bladePin")])
			for child in ui.get("float",{}).get("children",[]):
				var key := str(child.get("uid",0))
				if not has_node(key):
					var lbl := S.label(self,S.plain(child),20,Color.from_string(str(child.get("style",{}).get("color","")),S.GOLD))
					lbl.name = key
					lbl.add_theme_color_override("font_shadow_color",S.INK)
					lbl.add_theme_constant_override("shadow_offset_y",1)
					lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
					var p := _point(child)
					S.place(lbl,p.x-84,p.y-16,168,32)
					var tween := lbl.create_tween()
					if data.get("motion",true):
						tween.tween_property(lbl,"position:y",lbl.position.y-55,.93).set_trans(Tween.TRANS_QUART).set_ease(Tween.EASE_OUT)
						tween.parallel().tween_property(lbl,"modulate:a",0,.48).set_delay(.45)
					else:
						tween.tween_interval(1.0)
					tween.tween_callback(lbl.hide)
			for lbl in get_children():
				if not lbl.visible:
					var live := false
					for child in ui.get("float",{}).get("children",[]):
						live = live or str(child.get("uid",0))==lbl.name
					if not live:
						lbl.queue_free()
	if next != stamp:
		stamp = next
		queue_redraw()

func _draw() -> void:
	if not state:
		return
	match mode:
		"signals": _signals()
		"scope": _scope()
		"aim": _aim()

func _signals() -> void:
	var font := get_theme_default_font()
	var px := 11 if size.x<198 else (12 if size.x<230 else 13)
	var inset := 8 if size.x<198 else 14
	var step := (size.y-inset*1.5)/3
	var ext := 0.0
	var values := []
	for i in 3:
		var maximum := int(state.get(CAPS[i],100))
		var shown := str(int(state.get(KEYS[i],0)))+("/"+str(maximum) if maximum>100 else "")
		values.append(shown)
		ext = maxf(ext,font.get_string_size(shown,HORIZONTAL_ALIGNMENT_LEFT,-1,px).x)
	for i in 3:
		var tone: Color = TONES[i]
		var y := inset*.75+step*(i+.5)
		var icon := S.icon(["heart","brain","shield"][i])
		draw_texture_rect(icon,Rect2(inset,y-(px+3)*.5,px+3,px+3),false,tone)
		draw_string(font,Vector2(inset+px+8,y+px*.36),["痛觉","理智","生命力"][i],HORIZONTAL_ALIGNMENT_LEFT,-1,px,S.TEXT)
		var x := inset+px*4+13
		var w := maxf(10,size.x-x-inset-ext-7)
		var fill := clampf(float(state.get(KEYS[i],0))/maxf(state.get(CAPS[i],100),1),0,1)
		draw_style_box(S.box(Color("#050c1d88"),4),Rect2(x,y-2.5,w,5))
		if fill:
			draw_style_box(S.box(tone,4),Rect2(x,y-2.5,w*fill,5))
		draw_string(font,Vector2(size.x-inset-ext-1,y+px*.36),values[i],HORIZONTAL_ALIGNMENT_RIGHT,ext+1,px,S.TEXT)

func _scope() -> void:
	var points := PackedVector2Array()
	for i in 18:
		var x := i*size.x/17
		draw_line(Vector2(x,0),Vector2(x,size.y),Color("#c5e2ff18"),.75)
	for i in 7:
		var y := i*size.y/6
		draw_line(Vector2(0,y),Vector2(size.x,y),Color("#c5e2ff18"),.75)
	var phase := float(state.get("pulse",0))
	var amplitude := float(state.get("amplitude",1))
	for i in 101:
		var r := fposmod(i*.02+phase+1.23,1)*24
		var j := floori(r)
		var v := lerpf(WAVE[j],WAVE[j+1],r-j)
		points.append(Vector2(size.x*i*.01,size.y*(.54-v*.44*amplitude)))
	draw_polyline(points,S.ICE,1.25,true)

func _span(style: Dictionary, key: String) -> float:
	var n := str(style.get(key,"0"))
	return float(n.trim_suffix("%"))*.01*float(state.get("frame",{}).get("span",0))

func _point(item: Dictionary) -> Vector2:
	var style: Dictionary = item.get("style",{})
	var frame: Dictionary = state.get("frame",{})
	return Vector2(frame.get("left",0)+_span(style,"left"),frame.get("top",0)+_span(style,"top"))

func _aim() -> void:
	var ui: Dictionary = state.get("ui",{})
	var guide: Dictionary = ui.get("brushGuide",{})
	if S.visible_node(guide):
		var style: Dictionary = guide.get("style",{})
		var tone := Color.from_string(str(style.get("color","")),S.GOLD)
		draw_arc(_point(guide),_span(style,"width")*.5,0,TAU,60,tone,1.6,true)
	var line: Dictionary = ui.get("gripLine",{})
	if S.visible_node(line):
		var bar := S.find(line,"tag","i")
		var style: Dictionary = bar.get("style",{})
		var angle := float(str(style.get("transform","")).get_slice("rotate(",1).trim_suffix("rad)"))
		var d := Vector2.from_angle(angle)*_span(style,"width")*.5
		var p := _point(bar)
		draw_line(p-d,p+d,S.GOLD,1.6,true)
		for point in [p-d,p+d]:
			draw_arc(point,6,0,TAU,20,S.GOLD,1.5,true)
	for key in ["reticle","bladePin"]:
		var item: Dictionary = ui.get(key,{})
		if not S.visible_node(item) or (key=="reticle" and item.get("style",{}).get("display","none")!="block"):
			continue
		var p := _point(item)
		var classes: String = item.get("cls","")
		var tint := S.ICE if "equipment" in classes else S.GOLD
		for j in 4:
			var a := j*PI*.5
			draw_arc(p,13,a+.25,a+1.3,10,tint,2,true)
		var caption := S.plain(item)
		var font := get_theme_default_font()
		var w := font.get_string_size(caption,HORIZONTAL_ALIGNMENT_LEFT,-1,12).x+16
		var x := clampf(p.x-w*.5,3,size.x-w-3)
		var y := p.y-43 if "above" in classes else p.y+18
		draw_style_box(S.box(Color("#071323e8"),9,S.EDGE),Rect2(x,y,w,24))
		draw_string(font,Vector2(x+8,y+16),caption,HORIZONTAL_ALIGNMENT_LEFT,-1,12,tint)

