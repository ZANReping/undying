extends Control

const WardStyle = preload("res://ui/skin.gd")
signal choose(index: int)

var items: Array = []
var active := -1
var tools: Array = []
var cursor := 0.0
var destination := 0.0
var motion := true
var drag := {}
var pitch := 50.0
var tween: Tween
var hover := -1

func _ready() -> void:
	clip_contents = true
	focus_mode = FOCUS_ALL
	mouse_default_cursor_shape = CURSOR_POINTING_HAND
	mouse_exited.connect(func(): hover = -1; queue_redraw())
	focus_entered.connect(queue_redraw)
	focus_exited.connect(queue_redraw)
	resized.connect(_measure)
	_measure()

func _measure() -> void:
	if not items:
		return
	var preferred := size.y + 1
	var slots := mini(items.size() | 1, maxi(3,roundi((size.x/preferred-1)/2)*2+1))
	pitch = maxf(1,minf(preferred*1.17,size.x/slots))
	queue_redraw()

func sync(state: Dictionary, order: Array) -> void:
	var ids: Array = state.get("pinned",[]).duplicate()
	var list: Array = state.get("tools",[])
	if not ids:
		for i in order:
			if not list[int(i)].get("locked",false):
				ids.append(int(i))
	var selected := int(state.get("selected",0))
	if selected >= 0 and selected < list.size() and selected not in ids:
		ids.append(selected)
	var changed := ids != items
	var recenter := changed or active != selected
	items = ids
	active = selected
	tools = list
	motion = state.get("motion",true) and not state.get("economy",false)
	if changed:
		drag.clear()
		_measure()
	if recenter:
		_slide(items.find(active),not changed)
	queue_redraw()

func _stop() -> void:
	if tween and tween.is_valid():
		tween.kill()

func _slide(index: float, animate := true) -> void:
	_stop()
	var n := float(items.size())
	if not n:
		return
	var distance := wrapf(index-cursor,-n*.5,n*.5)
	if is_equal_approx(absf(distance),n*.5):
		distance = signf(index-cursor)*n*.5
	destination = cursor+distance
	if not motion or not animate or absf(distance) < .005:
		_move(destination)
		return
	tween = create_tween().set_trans(Tween.TRANS_QUART).set_ease(Tween.EASE_OUT)
	tween.tween_method(_move,cursor,destination,.185+minf(.22,absf(distance)*.048))

func _move(index: float) -> void:
	cursor = index
	queue_redraw()

func _at(x: float) -> int:
	return roundi(cursor+(x-size.x*.5)/pitch)

func _gui_input(e: InputEvent) -> void:
	if not items:
		return
	if e is InputEventKey and e.pressed:
		match e.keycode:
			KEY_LEFT: _slide(roundi(destination)-1)
			KEY_RIGHT: _slide(roundi(destination)+1)
			KEY_HOME: _slide(0)
			KEY_END: _slide(items.size()-1)
			KEY_ENTER,KEY_SPACE: choose.emit(items[posmod(roundi(destination),items.size())])
			_: return
		accept_event()
	elif e is InputEventMouseButton:
		if e.button_index == MOUSE_BUTTON_LEFT:
			if e.pressed:
				_stop()
				drag = {"start":e.position,"last":e.position.x,"time":Time.get_ticks_msec(),"speed":0.0,"from":cursor,"moved":false}
			elif drag:
				if not drag.moved and drag.start.distance_to(e.position)<8:
					var index := _at(e.position.x)
					_slide(index)
					choose.emit(items[posmod(index,items.size())])
				else:
					var speed: float = drag.speed if Time.get_ticks_msec()-drag.time < 95 else 0.0
					var limit := minf(4,(items.size()-1)*.49)
					_slide(roundf(cursor-clampf(speed*110/pitch,-limit,limit)))
				drag.clear()
		elif e.pressed and e.button_index in [4,5,6,7]:
			_slide(roundf(destination)+(-1 if e.button_index in [4,6] else 1))
		accept_event()
	elif e is InputEventMouseMotion:
		if drag:
			if not drag.moved and drag.start.distance_to(e.position)<5:
				return
			drag.moved = true
			var t := Time.get_ticks_msec()
			var dt: int = t-drag.time
			drag.speed = (.45*drag.speed if dt<88 else 0.0)+.55*(e.position.x-drag.last)/maxi(8,dt)
			drag.last = e.position.x
			drag.time = t
			if items.size() > 1:
				_move(drag.from-(e.position.x-drag.start.x)/pitch)
		else:
			hover = items[posmod(_at(e.position.x),items.size())]
			tooltip_text = tools[hover].get("name","")
			queue_redraw()

func _draw() -> void:
	if not items:
		return
	for j in range(_at(0)-1,_at(size.x)+2):
		if items.size()==1 and j!=roundi(cursor):
			continue
		var i := int(items[posmod(j,items.size())])
		var center := Vector2(size.x*.5+(j-cursor)*pitch,size.y*.5)
		var dim := minf(pitch-3,size.y-2)
		if dim <= 0:
			continue
		var r := Rect2(center-Vector2.ONE*dim*.5,Vector2.ONE*dim)
		if i==active or i==hover or (has_focus() and j==roundi(cursor)):
			var color := WardStyle.GOLD if i==active else WardStyle.EDGE
			draw_style_box(WardStyle.box(Color(color,.14),12,Color(color,.65)),r)
		var locked: bool = tools[i].get("locked",false)
		draw_texture_rect(WardStyle.sprite(i),r.grow(-2),false,Color(1,1,1,.55 if locked else 1.0))
		if locked:
			draw_texture_rect(WardStyle.icon("lock"),Rect2(r.position,Vector2(14,14)),false,WardStyle.GOLD)

