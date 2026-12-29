extends SceneTree
const SaveCheck:=preload("res://ui/save_check.gd")
const Progress:=preload("res://progress.gd")
func _initialize() -> void:
	var args:=OS.get_cmdline_user_args()
	var source:=FileAccess.get_file_as_string(args[0])
	var checked:=SaveCheck.validate(source)
	if checked.has("error"):
		print("REJECTED ",checked.error)
		quit(1)
		return
	var state:Dictionary=JSON.parse_string(checked.text)
	var before:Dictionary=JSON.parse_string(source)
	var storage=Progress.new()
	storage.base="user://test-save-"+str(OS.get_process_id())
	var initial:='{"marks":[],"version":1}'
	var revised:='{"marks":[],"version":2}'
	var accepted:bool=storage.store(initial) and storage.store(checked.text,true)
	var reloaded=JSON.parse_string(storage.read())
	var exact:bool=reloaded==state and before.keys().size()==state.keys().size()
	var records:bool=state.get("remnants",[]).size()==before.get("remnants",[]).size()
	for id in before.get("nativeArchive",{}):
		records=records and JSON.parse_string(before.nativeArchive[id])==JSON.parse_string(reloaded.nativeArchive.get(id,"{}"))
	var rollback_ok:bool=storage.revert_import() and storage.read()==initial and storage.store(revised)
	var broken:=FileAccess.open(storage.base+".json",FileAccess.WRITE)
	broken.store_string("{")
	broken.close()
	var fallback:bool=storage.read()==initial and storage.restored
	print("Accepted ",accepted," exact ",exact," records ",records," rollback ",rollback_ok," recovery ",fallback)
	print(checked.summary)
	for suffix in [".json",".bak",".pending",".before-import"]:
		if FileAccess.file_exists(storage.base+suffix):
			DirAccess.remove_absolute(storage.base+suffix)
	quit(0 if accepted and exact and records and rollback_ok and fallback else 1)

