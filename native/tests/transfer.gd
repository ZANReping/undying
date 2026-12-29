extends SceneTree
# Exercise file picker callbacks with a real web export as the first argument.
const Transfer = preload("res://ui/transfer.gd")
var bad := false

class AndroidProbe:
	extends "res://ui/transfer.gd"
	var written := ""
	var read_path := ""

	func _write_file(path: String) -> void:
		written = path

	func _read_file(path: String) -> void:
		read_path = path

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
	var probe := AndroidProbe.new()
	root.add_child(probe)
	probe.open_export(raw)
	var export_id := probe._generation
	var uri := "content://example.documents/document/302002"
	probe._android_selection(false,PackedStringArray([uri]),0,export_id)
	probe._android_selection(true,PackedStringArray(),0,export_id)
	_check(probe.written.is_empty() and probe._pending==raw,"canceled Android export keeps pending data")
	probe._android_selection(true,PackedStringArray([uri]),0,export_id)
	_check(probe.written==uri,"Android document ID without extension")
	probe.open_import()
	probe._android_selection(true,PackedStringArray([uri]),0,export_id)
	_check(probe.read_path.is_empty(),"stale Android picker callback ignored")
	uri = "content://example.documents/document/primary%3ADownload%2Ftest%20save.json"
	probe._android_selection(true,PackedStringArray([uri]),1,probe._generation)
	_check(probe.read_path==uri,"Android encoded document URI preserved")
	probe.queue_free()
	await process_frame
	quit(1 if bad else 0)
