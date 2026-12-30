extends Control
const HUD := preload("res://ui/hud.gd")
const Transfer := preload("res://ui/transfer.gd")
const Sound := preload("res://sound.gd")
const Progress := preload("res://progress.gd")
const Loader := preload("res://loading.gd")
const GRAIN := preload("res://pixel.gdshader")
const PASS_NAMES := ["world","portrait","studio"]
const MOUSE := 1
var vm
var hud: HUD
var storage := Progress.new()
var sound: Sound
var overlay: Transfer
var loader: Loader
var world: TextureRect
var view_size := Vector2i.ZERO
var world_grain := ShaderMaterial.new()
var face_grain := ShaderMaterial.new()
var safe: Control
var pointer := {}
var queue: Array[Dictionary] = []
var views := {}
var snapshot := {}
var live := false
var leaving := false
var background := false
var mobile := false
var touch := false
var pending_save := false
var save_due := 0
var refresh_due := 0
var resized_pending := false
var toast: Label
var toast_tween: Tween
var stage_name := ""
var launch_time := 0
var test_mode := false

func _ready() -> void:
	get_tree().auto_accept_quit=false
	get_viewport().disable_3d=true
	get_tree().quit_on_go_back=false
	mobile=OS.get_name() in ["Android","iOS"]
	test_mode="--verify" in OS.get_cmdline_user_args()
	touch=mobile or DisplayServer.is_touchscreen_available() or "--touch" in OS.get_cmdline_user_args()
	if test_mode:
		storage.base="user://qa_"+str(OS.get_process_id())
	Engine.max_fps=60
	if not mobile:
		get_window().min_size=Vector2i(350,360)
		# In the 4.7.2 release template an embedded tooltip can disconnect
		# its parent's signals twice. Use desktop windows for tooltips and
		# the fallback file chooser. Keep single-window hosts embedded.
		if DisplayServer.has_feature(DisplayServer.FEATURE_SUBWINDOWS) and not Engine.is_embedded_in_editor() and "--single-window" not in OS.get_cmdline_args():
			get_window().gui_embed_subwindows=false
	get_window().size_changed.connect(_window_changed)
	var font := FontFile.new()
	font.data=FileAccess.get_file_as_bytes("res://runtime/font.ttf.bin")
	font.multichannel_signed_distance_field=false
	font.subpixel_positioning=TextServer.SUBPIXEL_POSITIONING_AUTO
	font.allow_system_fallback=true
	theme=Theme.new()
	theme.default_font=font
	theme.default_font_size=15
	sound=Sound.new()
	add_child(sound)
	world_grain.shader=GRAIN
	face_grain.shader=GRAIN
	face_grain.set_shader_parameter("grid_long",175.0)
	world=TextureRect.new()
	world.texture_filter=CanvasItem.TEXTURE_FILTER_LINEAR
	world.name="World"
	world.expand_mode=TextureRect.EXPAND_IGNORE_SIZE
	world.flip_v=true
	world.mouse_filter=MOUSE_FILTER_IGNORE
	add_child(world)
	world.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	safe=Control.new()
	safe.name="SafeArea"
	safe.mouse_filter=MOUSE_FILTER_IGNORE
	add_child(safe)
	safe.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	hud=HUD.new()
	safe.add_child(hud)
	hud.action.connect(_enqueue)
	hud.hide()
	overlay=Transfer.new()
	safe.add_child(overlay)
	overlay.approved.connect(_import)
	loader=Loader.new()
	add_child(loader)
	loader.restart.connect(_restart)
	_scale_window()
	_start.call_deferred()

func _scale_window() -> void:
	var window:=get_window()
	var pixels:=window.size
	if pixels.x<=0 or pixels.y<=0: return
	var short:=float(mini(pixels.x,pixels.y))
	var dpi:=float(DisplayServer.screen_get_dpi(window.current_screen))
	var factor:=1.0
	if touch:
		var tablet := short*160/maxf(140,dpi)>570
		factor=short/(620.0 if tablet and mobile else 390.0)
		if not mobile and not (test_mode and "--device-pixels" in OS.get_cmdline_user_args()):
			factor=clampf(factor,1.0,1.25)
	else:
		factor=clampf(dpi/110.0,1.0,2.0)
	factor=minf(factor,short/350.0)
	if absf(window.content_scale_factor-factor)>0.005:
		window.content_scale_factor=factor
	var pad:=Vector4.ZERO
	if mobile:
		var rect:=DisplayServer.get_display_safe_area()
		if rect.has_area():
			pad=Vector4(maxi(0,rect.position.x),maxi(0,rect.position.y),maxi(0,pixels.x-rect.end.x),maxi(0,pixels.y-rect.end.y))/factor
	safe.offset_left=pad.x
	safe.offset_top=pad.y
	safe.offset_right=-pad.z
	safe.offset_bottom=-pad.w

# Viewport coordinates and input stay in logical units. The 3D framebuffer
# needs the physical pixel density, including when moving between monitors.
func _density() -> float:
	return clampf(float(get_window().size.x)/maxf(1.0,size.x),0.5,6.0)

func _window_changed() -> void:
	if not safe or resized_pending: return
	resized_pending=true
	_commit_size.call_deferred()

func _commit_size() -> void:
	_scale_window()
	resized_pending=false
	if not live: return
	_cancel_points()
	var insets:Array=hud.view_insets()
	insets[0]+=safe.offset_left
	insets[1]+=safe.offset_top
	insets[2]-=safe.offset_right
	insets[3]-=safe.offset_bottom
	_enqueue({"type":"resize","width":roundi(size.x),"height":roundi(size.y),"insets":insets,"density":_density()})
	_full_state()

func _phase(key: String) -> void:
	stage_name=key
	loader.show_step(key)
	if test_mode or mobile:
		print("PHASE ",key," ",Time.get_ticks_msec()-launch_time)
	await RenderingServer.frame_post_draw
	# On Android the window surface is swapped only after Godot returns
	# to GLSurfaceView. Leave this frame before starting the next heavy
	# task so the phase that just drew is the one visible on the phone.
	await get_tree().process_frame

func _start() -> void:
	launch_time=Time.get_ticks_msec()
	await _phase("device")
	if not ClassDB.class_exists("UndyingRuntime"):
		_fault("找不到本机运行库，请重新安装游戏。")
		return
	vm=ClassDB.instantiate("UndyingRuntime")
	if not vm.prepare():
		_fault(vm.failure())
		return
	for j in 3:
		await _phase(["canvas","solver","data"][j])
		if not vm.load_stage(j):
			_fault(vm.failure())
			return
	await _phase("save")
	var saved := storage.read()
	if not vm.begin_boot(roundi(size.x),roundi(size.y),touch,saved,_density()):
		_fault(vm.failure())
		return
	while true:
		var key: String=vm.next_stage()
		if not vm.failure().is_empty() or key.is_empty():
			_fault(vm.failure())
			return
		await _phase(key)
		if key=="ready":
			break
	live=true
	_commit_size()
	_enqueue({"type":"saveStatus","value":not storage.blocked})
	_update(true)
	if not live: return
	hud.show()
	if not storage.reason.is_empty():
		_notice(storage.reason)
	elif storage.restored:
		_notice("已从本机备份恢复进度。")
	var fade:=create_tween()
	fade.tween_property(loader,"modulate:a",0.0,0.24)
	fade.tween_callback(loader.hide)
	print("[Undying] Ready in ",Time.get_ticks_msec()-launch_time," ms")
	if test_mode:
		var tests=load("res://verification.gd").new()
		add_child(tests)
		tests.start.call_deferred(self)

func _notice(message: String) -> void:
	if not toast:
		toast=Label.new()
		safe.add_child(toast)
		toast.z_index=36
		toast.mouse_filter=MOUSE_FILTER_IGNORE
		toast.horizontal_alignment=HORIZONTAL_ALIGNMENT_CENTER
		toast.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART
		toast.add_theme_stylebox_override("normal",HUD.S.box(Color("#142439f8"),10))
		toast.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP)
	toast.size=Vector2(minf(340,safe.size.x-20),62)
	toast.position=Vector2((safe.size.x-toast.size.x)*0.5,74)
	toast.text=message
	toast.show()
	toast.modulate.a=1.0
	if toast_tween: toast_tween.kill()
	toast_tween=create_tween()
	toast_tween.tween_interval(4.2)
	toast_tween.tween_property(toast,"modulate:a",0.0,0.26)
	toast_tween.tween_callback(toast.hide)

func _fault(why: String) -> void:
	live=false
	sound.silence()
	hud.hide()
	loader.show()
	loader.modulate=Color.WHITE
	loader.error(why,FileAccess.file_exists(storage.base+".before-import"))
	push_error("Startup or update error at ",stage_name," ",why)
	if test_mode:
		get_tree().quit(1)

func _restart(restore: bool) -> void:
	if restore and not storage.revert_import():
		_notice("无法恢复导入前的进度。")
		return
	_shutdown(false)
	get_tree().reload_current_scene.call_deferred()

func _flush() -> void:
	if not live or not pending_save or storage.blocked: return
	pending_save=false
	var ok:=storage.store(vm.save_json())
	_enqueue({"type":"saveStatus","value":ok})
	if not ok:
		_notice(storage.reason)

func _import(data: String) -> void:
	_flush()
	if not storage.store(data,true):
		_notice(storage.reason)
		return
	_restart(false)

func _shutdown(flush: bool) -> void:
	if leaving: return
	leaving=true
	if flush: _flush()
	live=false
	if sound: sound.silence()
	if vm:
		vm.shutdown()
		vm=null
	views.clear()

func _exit_tree() -> void:
	_shutdown(true)

func _quit() -> void:
	_shutdown(true)
	get_tree().quit()

func _enqueue(evt: Dictionary) -> void:
	if not live or leaving: return
	queue.append(evt)
	if not background and Engine.max_fps==30 and not snapshot.get("economy",false):
		Engine.max_fps=60
		refresh_due=0

func _full_state() -> void:
	var full: bool=get_window().mode in [Window.MODE_FULLSCREEN,Window.MODE_EXCLUSIVE_FULLSCREEN]
	_enqueue({"type":"fullscreen","value":full})

func _fullscreen() -> void:
	var win:=get_window()
	win.mode=Window.MODE_WINDOWED if win.mode in [Window.MODE_FULLSCREEN,Window.MODE_EXCLUSIVE_FULLSCREEN] else Window.MODE_FULLSCREEN
	_full_state()

func _platform(now: int) -> void:
	for request in vm.drain():
		match request:
			"save":
				if not pending_save:
					save_due=now+300
					pending_save=true
			"import":
				_flush()
				overlay.open_import()
			"export":
				_flush()
				overlay.open_export(vm.save_json())
			"fullscreen":
				_fullscreen()
			"licenses":
				overlay.open_notices()
			"quit":
				_quit()
				return
			_:
				if request.begins_with("{"):
					var cue=JSON.parse_string(request)
					if cue is Dictionary: sound.cue(cue)

func _set_world(texture: Texture2D) -> void:
	var current:Vector2i=vm.world_size()
	if texture==views.get("world") and current==view_size: return
	views["world"]=texture
	view_size=current
	world_grain.set_shader_parameter("live_uv",Vector2(current)/texture.get_size())
	if texture.get_size()==Vector2(current):
		world.texture=texture
		return
	# Share the resolved texture. The render target can be larger than
	# the live region when the camera is moving. Clip at the last texel
	# so that the previous frame cannot bleed in through linear filtering.
	var region:=AtlasTexture.new()
	region.atlas=texture
	region.region=Rect2(Vector2.ZERO,Vector2(current))
	region.filter_clip=true
	world.texture=region

func _update(force := false) -> void:
	if not vm or leaving: return
	var now:=Time.get_ticks_msec()
	var input_pending:=not queue.is_empty()
	var refresh:=force or now>=refresh_due
	# Pointer moves may arrive at 120/240 Hz. Keep every simulation sample,
	# but only serialize the HUD immediately for buttons and gesture edges.
	for event in queue:
		if event.type!="pointermove":
			refresh=true
			break
	var batch:="" if not input_pending else JSON.stringify(queue,"",false)
	queue.clear()
	if not vm.step(batch,not background):
		_fault(vm.failure())
		return
	_platform(now)
	if leaving: return
	for key in PASS_NAMES:
		var texture: Texture2D=vm.image(key)
		if not texture: continue
		if key=="world":
			_set_world(texture)
		elif texture!=views.get(key):
			views[key]=texture
			hud.set_view(key,texture)
	if refresh:
		var state=JSON.parse_string(vm.hud_patch())
		if not state is Dictionary:
			_fault(vm.failure() if vm.failure() else "界面状态无法读取")
			return
		if snapshot:
			if not state.has("tools"): state.tools=snapshot.tools
			if state.dialog and not state.has("panel"): state.panel=snapshot.panel
			var controls: Dictionary=snapshot.ui
			if not state.ui.is_empty():
				controls=controls.duplicate()
				for id in state.ui:
					if state.ui[id]==null: controls.erase(id)
					else: controls[id]=state.ui[id]
			state.ui=controls
		snapshot=state
		var grain: bool=snapshot.get("pixel",false)
		if (world.material!=null)!=grain:
			world.material=world_grain if grain else null
			hud.portrait.material=face_grain if grain else null
		hud.sync(snapshot)
		# When the simulation coasts at 10–15 Hz there is no need to refresh
		# the compositor and all HUD labels at 60 Hz. Input wakes it above.
		var quiet := touch and not input_pending and bool(snapshot.get("quiet",false))
		refresh_due=now+(110 if snapshot.dialog else (82 if quiet else (66 if snapshot.economy else 42)))
		Engine.max_fps=30 if (quiet or snapshot.economy) and not snapshot.get("fastFrames",false) else 60
	if pending_save and now>=save_due: _flush()

func _process(_delta: float) -> void:
	if not live or leaving or background or overlay.is_open(): return
	_update()


func _cancel_points() -> void:
	for id in pointer.keys():
		var evt: Dictionary=pointer[id].duplicate()
		evt.type="pointercancel"
		evt.buttons=0
		_enqueue(evt)
	pointer.clear()

func _mouse_button(index: int) -> int:
	match index:
		MOUSE_BUTTON_RIGHT: return 2
		MOUSE_BUTTON_MIDDLE: return 1
	return 0

func _point(event: InputEvent, captured: bool) -> void:
	var what: String
	var id:=MOUSE
	var point: Vector2
	var kind:="mouse"
	var button:=0
	var buttons:=0
	var pressure:=0.5
	if event is InputEventScreenTouch or event is InputEventScreenDrag:
		id=event.index+2
		kind="touch"
		point=event.position
		if event is InputEventScreenTouch:
			what="pointercancel" if event.canceled else ("pointerdown" if event.pressed else "pointerup")
		else:
			what="pointermove"
			if event.pressure>0: pressure=event.pressure
		buttons=1 if what in ["pointerdown","pointermove"] else 0
	elif event is InputEventMouseButton or event is InputEventMouseMotion:
		if event.device==InputEvent.DEVICE_ID_EMULATION: return
		point=event.position
		buttons=int(event.button_mask)&7
		if event is InputEventMouseButton:
			if event.button_index in [MOUSE_BUTTON_WHEEL_UP,MOUSE_BUTTON_WHEEL_DOWN]:
				if event.pressed and captured==pointer.has(id):
					var delta := maxf(event.factor,0.01) * (-100 if event.button_index==MOUSE_BUTTON_WHEEL_UP else 100)
					_enqueue({"type":"wheel","x":point.x,"y":point.y,"deltaY":delta,
						"ctrlKey":event.ctrl_pressed,"altKey":event.alt_pressed,"shiftKey":event.shift_pressed})
					get_viewport().set_input_as_handled()
				return
			if event.button_index>MOUSE_BUTTON_MIDDLE: return
			button=_mouse_button(event.button_index)
			what="pointerdown" if event.pressed else "pointerup"
		else:
			what="pointermove"
	else:
		return
	if pointer.has(id)!=captured: return
	if not captured and (what in ["pointerup","pointercancel"] or (what=="pointermove" and kind=="touch")): return
	var info:={"type":what,"pointerId":id,"pointerType":kind,"button":button,"buttons":buttons,
		"x":point.x,"y":point.y,"pressure":pressure}
	if event is InputEventWithModifiers:
		info.merge({"shiftKey":event.shift_pressed,"altKey":event.alt_pressed,"ctrlKey":event.ctrl_pressed,"metaKey":event.meta_pressed})
	if what=="pointerdown" or (captured and what=="pointermove"):
		pointer[id]=info
	elif what!="pointermove":
		pointer.erase(id)
	_enqueue(info)
	get_viewport().set_input_as_handled()

func _key(event: InputEventKey) -> void:
	var code := ""
	var key := ""
	var n:=int(event.keycode)
	if n>=KEY_A and n<=KEY_Z:
		code="Key"+String.chr(n)
		key=String.chr(n).to_upper() if event.shift_pressed else String.chr(n).to_lower()
	elif n>=KEY_0 and n<=KEY_9:
		key=String.chr(n)
		code="Digit"+key
	else:
		var codes:={
			KEY_ESCAPE:["Escape","Escape"],KEY_SPACE:["Space"," "],KEY_ENTER:["Enter","Enter"],
			KEY_KP_ENTER:["NumpadEnter","Enter"],KEY_EQUAL:["Equal","="],KEY_MINUS:["Minus","-"],
			KEY_SHIFT:["ShiftLeft","Shift"],KEY_ALT:["AltLeft","Alt"],KEY_CTRL:["ControlLeft","Control"],
			KEY_LEFT:["ArrowLeft","ArrowLeft"],KEY_RIGHT:["ArrowRight","ArrowRight"],
			KEY_UP:["ArrowUp","ArrowUp"],KEY_DOWN:["ArrowDown","ArrowDown"],
			KEY_BRACKETLEFT:["BracketLeft","["],KEY_BRACKETRIGHT:["BracketRight","]"],
		}
		if not codes.has(n): return
		code=codes[n][0]
		key=codes[n][1]
	_enqueue({"type":"keydown" if event.pressed else "keyup","key":key,"code":code,
		"shiftKey":event.shift_pressed,"altKey":event.alt_pressed,"ctrlKey":event.ctrl_pressed,
		"metaKey":event.meta_pressed,"repeat":event.echo})
	get_viewport().set_input_as_handled()

func _input(event: InputEvent) -> void:
	if not live or leaving or background or overlay.is_open(): return
	if event is InputEventKey and event.keycode==KEY_F11 and event.pressed and not event.echo:
		_fullscreen()
		get_viewport().set_input_as_handled()
		return
	if event is InputEventKey and event.keycode==KEY_ESCAPE:
		_key(event)
		return
	if pointer:
		_point(event,true)

func _unhandled_input(event: InputEvent) -> void:
	if not live or leaving or background or overlay.is_open(): return
	if event is InputEventKey:
		_key(event)
	elif not snapshot.get("dialog",false):
		_point(event,false)

func _visibility(hidden: bool) -> void:
	if not live or leaving or hidden==background: return
	background=hidden
	if hidden:
		_cancel_points()
	_enqueue({"type":"visibility","hidden":hidden})
	_update(true)
	if hidden:
		sound.silence()
		_flush()
		Engine.max_fps=5
	else:
		_commit_size()

func _notification(what: int) -> void:
	if leaving or not is_node_ready(): return
	match what:
		NOTIFICATION_WM_CLOSE_REQUEST:
			_quit()
		NOTIFICATION_WM_GO_BACK_REQUEST:
			if overlay and overlay.is_open():
				overlay.cancel()
			elif not live:
				_quit()
			elif snapshot.get("dialog",false):
				_enqueue({"type":"close"})
			elif pointer:
				_cancel_points()
			else:
				_enqueue({"type":"click","id":"settings"})
		NOTIFICATION_APPLICATION_FOCUS_OUT,NOTIFICATION_APPLICATION_PAUSED:
			_visibility(true)
		NOTIFICATION_APPLICATION_FOCUS_IN,NOTIFICATION_APPLICATION_RESUMED:
			_visibility(false)
		NOTIFICATION_OS_MEMORY_WARNING:
			if live and vm: vm.trim_memory()
		NOTIFICATION_WM_MOUSE_EXIT:
			if not pointer and live:
				_enqueue({"type":"pointerleave","pointerId":MOUSE,"x":-1,"y":-1,"buttons":0})

