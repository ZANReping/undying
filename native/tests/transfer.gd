extends SceneTree
# Test the iOS fallback chooser and the same FileAccess callbacks used by a
# platform file picker. Supply a real web export as the first user argument.
const Transfer = preload("res://ui/transfer.gd")
var bad := false

func _initialize() -> void:
	_run.call_deferred()

func _check(value: bool, name: String) -> void:
	print("CHECK ",name," ", "PASS" if value else "FAIL")
	bad = bad or not value

func _run() -> void:
	var args := OS.get_cmdline_user_args()
	if args.size()!=1:
		quit(2)
		return
	var raw := FileAccess.get_file_as_string(args[0])
	var widget := Transfer.new()
	widget._shared_files=true
	root.add_child(widget)
	await process_frame
	_check(not raw.is_empty(),"source save")
	widget.open_export(raw)
	widget._choose_file()
	await process_frame
	var picker: FileDialog = widget._dialog
	_check(picker.access==FileDialog.ACCESS_USERDATA,"documents sandbox")
	_check(picker.current_dir.simplify_path()==widget.EXCHANGE,"transfer folder")
	var dest := widget.EXCHANGE.path_join("test-%s-%s.json" % [OS.get_process_id(),Time.get_ticks_usec()])
	picker.hide()
	picker.file_selected.emit(dest)
	_check(FileAccess.get_file_as_string(dest)==raw,"file round trip")
	var last:int = widget._generation
	widget.cancel()
	widget.open_import()
	widget._choose_file()
	await process_frame
	widget._selected(dest,last)
	_check(widget._pending.is_empty(),"dismissed picker ignored")
	widget._dialog.hide()
	widget._dialog.file_selected.emit(dest)
	_check(widget._confirm.visible and not widget._pending.is_empty(),"confirm before import")
	widget.cancel()
	DirAccess.remove_absolute(dest)
	widget.queue_free()
	await process_frame
	quit(1 if bad else 0)
