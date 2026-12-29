extends SceneTree
# Start from a new isolated profile, drive the real transfer overlay, then
# reload the entire native runtime twice, including the GL and V8 resources.
const Main=preload("res://main.gd")
const SaveCheck=preload("res://ui/save_check.gd")
var prefix: String
var game
var generations:=0
var failed:=false

func _initialize() -> void:
	prefix="user://live-import-%s-%s" % [OS.get_process_id(),Time.get_ticks_usec()]
	node_added.connect(_adopt)
	run.call_deferred()

func _adopt(node: Node) -> void:
	if node.get_script()!=Main: return
	node.storage.base=prefix
	game=node
	generations+=1

func _check(ok: bool, label: String) -> bool:
	print("IMPORT ",label," ","PASS" if ok else "FAIL")
	if not ok:
		failed=true
		finish()
	return ok

func _loaded(n: int) -> bool:
	var limit:=Time.get_ticks_msec()+180000
	while Time.get_ticks_msec()<limit:
		if generations==n and is_instance_valid(game) and game.live:
			await RenderingServer.frame_post_draw
			await RenderingServer.frame_post_draw
			return _check(game.vm and game.vm.failure().is_empty() and game.world.texture!=null and game.storage.base==prefix,"runtime %d"%n)
		await process_frame
	return _check(false,"timeout on load %d"%n)

func run() -> void:
	var args:=OS.get_cmdline_user_args()
	if not _check(args.size()==1,"fixture path"): return
	var path:=args[0]
	var checked:=SaveCheck.validate(FileAccess.get_file_as_string(path))
	if not _check(not checked.has("error"),"valid web profile"): return
	var expected:Dictionary=JSON.parse_string(checked.text)
	if not _check(not expected.get("nativeArchive",{}).is_empty() and not expected.get("remnants",[]).is_empty(),"web archive present"): return
	root.size=Vector2i(420,820)
	if not _check(change_scene_to_file("res://main.tscn")==OK,"start game"): return
	if not await _loaded(1): return
	var initial:String=game.vm.save_json()
	if not _check(game.storage.store(initial),"save before import"): return
	game.overlay.open_import()
	game.overlay._selected(path,game.overlay._generation)
	if not _check(game.overlay._confirm.visible and game.overlay._pending==checked.text,"confirmation"): return
	game.overlay._approve()
	if not await _loaded(2): return
	var active:String=game.vm.save_json()
	var after=JSON.parse_string(active)
	if not _check(after is Dictionary and after.get("remnants",[]).size()==expected.remnants.size(),"retained meshes"): return
	var records:Dictionary=after.get("nativeArchive",{})
	for key in expected.nativeArchive:
		if not _check(records.has(key) and JSON.parse_string(records[key])==JSON.parse_string(expected.nativeArchive[key]),"mesh arrays"): return
	if not _check(not SaveCheck.validate(active).has("error"),"re-export"): return
	for key in ["coins","outfit","selected","visage"]:
		if expected.has(key) and not _check(expected[key]==after.get(key),"loaded "+key): return
	if not _check(FileAccess.file_exists(prefix+".before-import"),"rollback checkpoint"): return
	game._restart(true)
	if not await _loaded(3): return
	var restored=JSON.parse_string(game.vm.save_json())
	if not _check(restored is Dictionary and restored.get("remnants",[]).is_empty() and restored.get("nativeArchive",{}).is_empty(),"restore before import"): return
	finish()

func finish() -> void:
	if is_instance_valid(game): game._shutdown(false)
	for suffix in [".pending",".json",".bak",".before-import"]:
		var file:String=prefix+suffix
		if FileAccess.file_exists(file): DirAccess.remove_absolute(file)
	print("LIVE IMPORT ", "FAIL" if failed else "PASS")
	quit(1 if failed else 0)
