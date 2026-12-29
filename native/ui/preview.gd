extends TextureRect

signal action(event: Dictionary)
var view_id := "":
	set(value):
		if value!=view_id:
			_cancel_touches()
			view_id = value
			queue_redraw()
var touches := {}

func _ready() -> void:
	expand_mode = EXPAND_IGNORE_SIZE
	flip_v = true
	stretch_mode = STRETCH_KEEP_ASPECT_CENTERED
	focus_mode = FOCUS_ALL
	mouse_default_cursor_shape = CURSOR_DRAG
	mouse_filter = MOUSE_FILTER_STOP
	visibility_changed.connect(func():
		if not is_visible_in_tree():
			_cancel_touches())
	mouse_exited.connect(func():
		if view_id == "faceZoom":
			action.emit({"id":view_id,"type":"pointerleave"})
	)

func _gui_input(e: InputEvent) -> void:
	var event := {"id":view_id,"type":"pointermove","pointerType":"mouse","pointerId":1,"button":0,"buttons":0}
	if e is InputEventMouse:
		if e.device == InputEvent.DEVICE_ID_EMULATION:
			return
		event.buttons = e.button_mask
		event.shiftKey = e.shift_pressed
		event.ctrlKey = e.ctrl_pressed
		if e is InputEventMouseButton:
			if e.button_index in [MOUSE_BUTTON_WHEEL_DOWN,MOUSE_BUTTON_WHEEL_UP]:
				if not e.pressed:
					return
				event.type = "wheel"
				event.deltaY = (100 if e.button_index == MOUSE_BUTTON_WHEEL_DOWN else -100)*e.factor
			else:
				event.type = "pointerdown" if e.pressed else "pointerup"
				event.button = 2 if e.button_index==MOUSE_BUTTON_RIGHT else 0
	elif e is InputEventScreenTouch or e is InputEventScreenDrag:
		event.pointerType = "touch"
		event.pointerId = 100+e.index
		event.buttons = 1
		if e is InputEventScreenTouch:
			event.type = "pointerdown" if e.pressed else "pointerup"
			if e.canceled:
				event.type = "pointercancel"
			if not e.pressed:
				event.buttons = 0
	elif e is InputEventMagnifyGesture:
		event.type = "wheel"
		event.deltaY = (1-e.factor)*700
	elif e is InputEventKey and e.keycode in [KEY_LEFT,KEY_RIGHT,KEY_UP,KEY_DOWN,KEY_SPACE]:
		var code: String = {KEY_LEFT:"ArrowLeft",KEY_RIGHT:"ArrowRight",KEY_UP:"ArrowUp",KEY_DOWN:"ArrowDown",KEY_SPACE:"Space"}[e.keycode]
		event.type = "keydown" if e.pressed else "keyup"
		event.code = code
		event.key = " " if code == "Space" else code
		action.emit(event)
		accept_event()
		return
	else:
		return
	var rect := get_global_rect()
	if texture and texture.get_width()>0 and texture.get_height()>0:
		var scale_fit := rect.size/texture.get_size()
		var extent := texture.get_size()*minf(scale_fit.x,scale_fit.y)
		rect = Rect2(rect.get_center()-extent*.5,extent)
	var point: Vector2 = get_global_transform()*e.position
	event.rect = [rect.position.x,rect.position.y,rect.size.x,rect.size.y]
	event.x = point.x
	event.y = point.y
	if event.type=="pointerdown" or (event.type=="pointermove" and touches.has(event.pointerId)):
		touches[event.pointerId] = event.duplicate()
	elif event.type in ["pointerup","pointercancel"]:
		touches.erase(event.pointerId)
	action.emit(event)
	accept_event()

func _exit_tree() -> void:
	_cancel_touches()

func _cancel_touches() -> void:
	for event in touches.values():
		event.type = "pointercancel"
		event.buttons = 0
		action.emit(event)
	touches.clear()


var guide := {}

func set_guide(data: Dictionary) -> void:
	if guide != data:
		guide = data
		queue_redraw()

func _draw() -> void:
	if view_id!="modelView" or not guide:
		return
	var native_size := Vector2(guide.width,guide.height)
	var fit := minf(size.x/native_size.x,size.y/native_size.y)
	var offset := .5*(size-native_size*fit)
	var outline := Color("#26313e")
	for segment in guide.get("lines",[]):
		var a := offset+Vector2(segment.a[0],segment.a[1])*fit
		var b := offset+Vector2(segment.b[0],segment.b[1])*fit
		draw_line(a,b,outline,7*fit,true)
		draw_line(a,b,Color(segment.ink),3.6*fit,true)
	for joint in guide.get("joints",[]):
		var p := offset+Vector2(joint.p[0],joint.p[1])*fit
		draw_circle(p,joint.r*fit,Color(joint.ink),true,-1,true)
		draw_arc(p,joint.r*fit,0,TAU,24,outline,3*fit,true)

