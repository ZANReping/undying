extends Node
# Opt-in application checks. --verify uses an isolated save, never a player's
# profile. Screenshots live in the app's own data directory.
var game
var failed := false
var out := ""
var captured := 0
var args := OS.get_cmdline_user_args()

func check(value: bool, description: String) -> void:
	print("CHECK ",description," ", "PASS" if value else "FAIL")
	if not value:
		failed=true
		push_error(description)

func frames(n: int) -> void:
	for _i in n:
		await RenderingServer.frame_post_draw

func capture(key: String) -> void:
	await frames(1)
	var shot:=get_viewport().get_texture().get_image()
	if shot:
		check(shot.save_png(out+"/"+key+".png")==OK,key+" screenshot")
		captured+=1
		print("OUTPUT ",out+"/"+key+".png")
	else:
		check(false,key+" screenshot")

func tap(id: String) -> void:
	game._enqueue({"type":"click","id":id})
	await frames(1)

func input_button(b: Control, as_touch: bool) -> void:
	var point:=b.get_global_rect().get_center()
	for down in [true,false]:
		if as_touch:
			var ev:=InputEventScreenTouch.new()
			ev.index=0
			ev.pressed=down
			ev.position=point
			get_viewport().push_input(ev,true)
		else:
			var ev:=InputEventMouseButton.new()
			ev.button_index=MOUSE_BUTTON_LEFT
			ev.button_mask=1 if down else 0
			ev.pressed=down
			ev.position=point
			get_viewport().push_input(ev,true)
		if down:
			check(game.pointer.is_empty(),"no world capture "+b.name)
	await frames(2)

func start(node: Node) -> void:
	game=node
	out=OS.get_user_data_dir()+"/checks"
	DirAccess.make_dir_recursive_absolute(out)
	await frames(2)
	check(game.live and game.world.texture!=null,"world")
	check(game.views.get("portrait")!=null,"portrait")
	check(game.snapshot.get("tools",[]).size()==25,"25 tools")
	check(game.snapshot.get("health")==100 and game.snapshot.get("health")==game.snapshot.get("maxHealth"),"new game")
	check(game.sound.bank.size()>3000000,"audio bank")
	print("DEVICE ",game.vm.device()," heap ",game.vm.heap_bytes()," canvas ",game.size," scale ",game._density()," world ", game.world.texture.get_size())
	if "--device-pixels" in args:
		check(game._density()>=1.5 and absf(minf(game.size.x,game.size.y)-390.0)<2.0,"phone layout scale")
		check(maxf(game.world.texture.get_width(),game.world.texture.get_height())>maxf(game.size.x,game.size.y),"HiDPI 3D target")
	if "--check-scale" in args:
		await _test_density()
	if "--check-idle" in args:
		var until := Time.get_ticks_msec()+45000
		while Engine.max_fps!=30 and Time.get_ticks_msec()<until:
			await frames(1)
		check(game.snapshot.get("quiet",false) and Engine.max_fps==30,"idle compositor")
		var pos:Vector2=game.size*0.5
		_touch(0,pos,true)
		check(Engine.max_fps==60,"touch immediately wakes compositor")
		await frames(1)
		_touch(0,pos,false)
		await frames(2)
		check(not game.snapshot.get("quiet",true),"simulation awake")
		game._visibility(true)
		check(Engine.max_fps==5,"background limit")
		game._visibility(false)
		check(Engine.max_fps==60,"resume after input")
	await capture("home")
	if "--home-only" not in args:
		game.hud.action.connect(_trace_action)
		await input_button(game.hud.local_buttons.settings,false)
		check(game.snapshot.dialog,"mouse settings")
		if not game.snapshot.dialog: await tap("settings")
		await capture("settings")
		if "--check-meter" in args:
			await tap("showMeter")
			game._enqueue({"type":"close"})
			var meter: Label = game.hud.perf
			var until := Time.get_ticks_msec()+20000
			while not meter.text.contains("P95") and Time.get_ticks_msec()<until:
				await frames(1)
			check(meter.visible and meter.text.contains("P95") and meter.text.contains("形变") and meter.text.contains("绘制") and meter.text.contains("步/帧"),"live performance meter")
			check(meter.get_line_count()>=3 and meter.get_visible_line_count()>=meter.get_line_count(),"all performance lines visible")
			await capture("meter")
			await tap("settings")
			await tap("showMeter")
		await tap("notices")
		check(game.overlay.is_open() and game.overlay._files.size()>=18,"third party credits")
		await capture("credits")
		game.overlay.cancel()
		await tap("exportSave")
		check(game.overlay.is_open(),"save transfer")
		game.overlay.cancel()
		game._enqueue({"type":"close"})
		await frames(2)
		await input_button(game.hud.local_buttons.drag,false)
		check(game.snapshot.drag,"drag mode")
		await input_button(game.hud.local_buttons.hideUI,false)
		check(game.hud.restore.visible and not game.hud.chrome.visible,"hide HUD")
		await capture("clean")
		await input_button(game.hud.restore,false)
		print("RESTORE ",game.snapshot.ui.showUI.get("hidden",false)," ",game.hud.restore.visible," ",game.hud.chrome.visible," ",game.pointer.keys())
		check(game.hud.chrome.visible,"restore HUD")
		if "--input-only" in args:
			await _test_gestures()
			_finish()
			return
		game._enqueue({"type":"tool","index":3})
		await frames(2)
		check(game.snapshot.selected==3,"equipped tool")
		await tap("wardrobe")
		await frames(2)
		check(game.snapshot.dialog and game.views.has("studio"),"wardrobe")
		await capture("wardrobe")
		for id in ["useHead","useHair","useFeet","useCoats"]:
			await tap(id)
			await capture(id)
		game._enqueue({"type":"close"})
		await frames(1)
		for id in ["vitals","orbit","portrait","inspectTool","shop"]:
			await tap(id)
			await frames(2)
			check(game.snapshot.dialog,id)
			await capture(id)
			game._enqueue({"type":"close"})
			await frames(1)
		await _test_gestures()
		game._visibility(true)
		check(game.background,"suspend")
		game._visibility(false)
		check(not game.background,"resume")
		game._flush()
		var save_text:String=game.vm.save_json()
		check(not save_text.is_empty() and game.storage.read()==save_text,"persist after input")
		check(not preload("res://ui/save_check.gd").validate(save_text).has("error"),"importable")
	_finish()

func _test_density() -> void:
	# Keep the physical surface and aspect ratio stable. Simulate a
	# temporary reduction of the main viewport, then restore it.
	var base:Vector2i=game.view_size
	var texture:Texture2D=game.views.world
	var initial:float=game._density()
	var down:=initial*.81
	await capture("scale-full")
	game._enqueue({"type":"resize","density":down,"insets":game.hud.view_insets()})
	await frames(7)
	var reduced:Vector2i=game.view_size
	print("SCALE ",base," -> ",reduced," surface ",texture.get_size())
	check(reduced.x<base.x and reduced.y<base.y,"reduced viewport")
	check(game.views.world==texture and game.world.texture is AtlasTexture,"same GPU allocation")
	check(game.world.texture.get_size()==Vector2(reduced),"active region")
	await capture("scale-low")
	var point:Vector2=game.size*0.5
	_touch(0,point,true)
	check(game.pointer.has(2) and Vector2(game.pointer[2].x,game.pointer[2].y).distance_to(point)<.1,"logical touch after scale")
	game._cancel_points()
	await tap("settings")
	await tap("pixelSetting")
	game._enqueue({"type":"close"})
	await frames(3)
	check(game.snapshot.get("pixel",false) and game.world.material==game.world_grain,"pixel effect on scaled target")
	await capture("scale-grain")
	await tap("settings")
	await tap("pixelSetting")
	game._enqueue({"type":"close"})
	await frames(3)
	game._commit_size()
	await frames(7)
	check(game.view_size==base and game.world.texture==texture,"restore full viewport")
	await capture("scale-restored")

func _finish() -> void:
	check(game.vm.failure()=="","no VM exceptions")
	print("VERIFICATION ","FAIL" if failed else "PASS"," shots ",captured)
	game._shutdown(false)
	get_tree().quit(1 if failed else 0)


func _trace_action(e: Dictionary) -> void:
	if e.get("id","") in ["showUI","hideUI","drag","settings","camera"]:
		print("CONTROL ",e)

func _touch(id: int, position: Vector2, down: bool) -> void:
	var t:=InputEventScreenTouch.new()
	t.index=id
	t.pressed=down
	t.position=position
	get_viewport().push_input(t,true)

func _swipe(id: int, position: Vector2) -> void:
	var e:=InputEventScreenDrag.new()
	e.index=id
	e.position=position
	get_viewport().push_input(e,true)

func _test_gestures() -> void:
	if game.hud.restore.visible:
		await tap("showUI")
		await frames(1)
	var c:=get_viewport().get_visible_rect().size*Vector2(0.5,0.39)
	_touch(0,c,true)
	check(game.pointer.size()==1,"touch capture")
	await frames(1)
	_swipe(0,c+Vector2(30,-5))
	_touch(1,c+Vector2(-34,13),true)
	check(game.pointer.size()==2,"second finger")
	_swipe(1,c+Vector2(-42,30))
	_swipe(0,c+Vector2(50,-12))
	await frames(2)
	_touch(1,c+Vector2(-42,30),false)
	_touch(0,c+Vector2(50,-12),false)
	await frames(1)
	check(game.pointer.is_empty(),"release fingers")
	await capture("gesture")

