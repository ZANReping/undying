extends SceneTree
var vm
var view = TextureRect.new()
var done := false
var i := -1
func _initialize():
	root.add_child(view)
	view.mouse_filter = Control.MOUSE_FILTER_IGNORE
	view.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	view.flip_v = true
	view.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	print("Runtime binding ",ClassDB.class_exists("UndyingRuntime"))
	if ClassDB.class_exists("UndyingRuntime"):
		vm=ClassDB.instantiate("UndyingRuntime")
	else:
		quit(1)

func _process(_delta):
	if done or not vm: return false
	var ok: bool = true
	match i:
		-1: ok=vm.prepare()
		0,1,2: ok=vm.load_stage(i)
		3: ok=vm.boot(root.size.x,root.size.y,false,"")
		_:
			ok=vm.step("",true)
	if not ok:
		print("FAILED",vm.failure())
		done = true
		vm.shutdown()
		quit(1)
		return false
	print("Stage ",i," ",Time.get_ticks_msec()," ms ",vm.heap_bytes())
	if i>=3:
		view.texture=vm.image("world")
		print("world ",view.texture," portrait ",vm.image("portrait"))
	if i==9:
		done = true
		check.call_deferred()
	i+=1
	return false
func check():
	await RenderingServer.frame_post_draw
	print("Ready ",vm.state().length(), " ",vm.save_json().length())
	root.get_texture().get_image().save_png(OS.get_environment("X")+"/screen.png")
	view.texture=null
	vm.shutdown()
	quit(0)

