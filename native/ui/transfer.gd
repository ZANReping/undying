extends Control

# File and clipboard operations only reach the live game through approved.
# The platform owns the actual save, backup and restart.
signal approved(text: String)

const S = preload("res://ui/skin.gd")
const SaveCheck = preload("res://ui/save_check.gd")
var _panel: Panel
var _title: Label
var _description: Label
var _scroll: ScrollContainer
var _summary: Label
var _status: Label
var _file: Button
var _clipboard: Button
var _confirm: Button
var _close_button: Button
var _dialog: FileDialog
var _notices: BoxContainer
var _notice_text: TextEdit
var _files: Dictionary
var _exporting := false
var _pending := ""
var _generation := 0
const EXCHANGE := "user://存档交换"
var _shared_files := OS.has_feature("ios")

func _ready() -> void:
	if _shared_files:
		DirAccess.make_dir_recursive_absolute(EXCHANGE)
	hide()
	S.full(self)
	mouse_filter = MOUSE_FILTER_STOP
	z_index = 20
	var dim := ColorRect.new()
	dim.color = Color("#020713bf")
	dim.mouse_filter = MOUSE_FILTER_IGNORE
	add_child(dim)
	S.full(dim)
	_panel = S.glass(self,22,Color("#0c192bfd"))
	_title = S.label(_panel,"",19)
	_close_button = S.button(_panel,"",cancel,16,"close")
	_close_button.tooltip_text = "返回设置"
	_scroll = S.scroll(_panel)
	var content := S.strip(_scroll,false,12)
	_description = S.label(content,"",14,S.MUTED,true)
	_summary = S.label(content,"",15,S.GOLD,true)
	_summary.add_theme_stylebox_override("normal",S.box(Color("#cddfff0e"),14,S.EDGE,11))
	var actions := S.strip(content,true,10)
	_file = S.button(actions,"",_choose_file,14)
	_clipboard = S.button(actions,"",_use_clipboard,14)
	for button in [_file,_clipboard]:
		button.custom_minimum_size.y = 45
		button.size_flags_horizontal = S.FILL
	S.tint_button(_file,false,false,S.INK,true)
	_status = S.label(content,"",13,S.ICE,true)
	_confirm = S.button(content,"确认覆盖并重新载入",_approve,15)
	_confirm.custom_minimum_size.y = 46
	S.tint_button(_confirm,false,false,S.CORAL)
	_confirm.add_theme_stylebox_override("normal",S.box(Color("#e76e691b"),12,Color("#ee918552")))
	resized.connect(_layout)
	_layout()

func _layout() -> void:
	if not _panel:
		return
	var reading := _notices != null and _notices.visible
	var w := minf(size.x-20,690 if reading else 510)
	var h := minf(size.y-18,645 if reading else (369 if not _exporting else 300))
	if reading:
		S.place(_notices,17,59,w-34,h-77)
	S.place(_panel,(size.x-w)*.5,(size.y-h)*.5,w,h)
	S.place(_title,18,10,w-78,39)
	S.place(_close_button,w-50,10,39,39)
	S.place(_scroll,17,60,w-34,h-75)

func is_open() -> bool:
	return visible and is_node_ready()

func cancel() -> void:
	_generation += 1
	_pending = ""
	if _notices:
		_notices.hide()
	_scroll.show()
	if is_instance_valid(_dialog):
		_dialog.hide()
		_dialog.queue_free()
		_dialog = null
	hide()

func _begin(exporting: bool) -> void:
	cancel()
	_exporting = exporting
	_title.text = "导出存档" if exporting else "导入存档"
	_description.text = "保留当前进度的副本。换设备时，可在新设备的实验设置里导入。" if exporting else "选择本机 JSON 存档，或粘贴已复制的存档内容。文件最大 32 MiB。"
	if _shared_files:
		_description.text = ("保存后，请在「文件」应用的本机游戏目录下找到「存档交换」，从那里复制到其他设备。" if exporting else "先在「文件」应用中把 JSON 放入本机游戏目录的「存档交换」，再选择文件。最大 32 MiB。")
	_file.text = "保存 JSON 文件" if exporting else "选择 JSON 文件"
	_clipboard.text = "复制到剪贴板" if exporting else "从剪贴板粘贴"
	_clipboard.disabled = not DisplayServer.has_feature(DisplayServer.FEATURE_CLIPBOARD)
	_file.disabled = false
	_summary.hide()
	_confirm.hide()
	_note("导出不会更改当前进度。" if exporting else "先检查数据，再确认是否覆盖。")
	_scroll.scroll_vertical = 0
	show()
	_layout()

func open_export(save_string: String) -> void:
	_begin(true)
	if save_string.is_empty():
		_note("未取得当前存档，请返回实验后重试。",true)
		_file.disabled = true
		_clipboard.disabled = true
		return
	_pending = save_string
	var bytes := _pending.to_utf8_buffer().size()
	_summary.text = "不死实验 · R30　"+String.humanize_size(bytes)
	_summary.show()
	if bytes>SaveCheck.LIMIT:
		_clipboard.disabled = true
		_note("该副本超过 32 MiB，可另存为文件，但无法直接导入。",true)
	elif OS.has_feature("android") and bytes>480*1024:
		_clipboard.disabled = true
		_note("存档较大，请使用 JSON 文件转移，以免系统截断剪贴板内容。")

func open_import() -> void:
	_begin(false)

func open_notices() -> void:
	cancel()
	_scroll.hide()
	_title.text = "开源许可与素材"
	if not _notices:
		_files = JSON.parse_string(FileAccess.get_file_as_string("res://runtime/notices.bin"))
		_notices = S.strip(_panel,false,10)
		var choice := OptionButton.new()
		choice.custom_minimum_size.y = 40
		choice.add_theme_font_size_override("font_size",14)
		choice.get_popup().add_theme_font_size_override("font_size",14)
		_notices.add_child(choice)
		S.tint_button(choice,false,false,S.ICE)
		var titles := {"NOTICE":"组件概览","ACTION-SOUNDS":"音效与录音","HUMANOIT-NOTICE":"骨骼参考","THREE-LICENSE":"Three.js"}
		for key in _files:
			choice.add_item(titles.get(key,key))
		_notice_text = TextEdit.new()
		_notice_text.editable = false
		_notice_text.wrap_mode = TextEdit.LINE_WRAPPING_BOUNDARY
		_notice_text.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		_notice_text.size_flags_vertical = S.FILL
		_notice_text.add_theme_font_size_override("font_size",14)
		_notice_text.add_theme_color_override("font_readonly_color",S.TEXT)
		_notice_text.add_theme_stylebox_override("read_only",S.box(Color("#cddfff0c"),13,S.EDGE,12))
		_notices.add_child(_notice_text)
		choice.item_selected.connect(_read_notice)
		_read_notice(0)
	_notices.show()
	show()
	_layout()

func _read_notice(index: int) -> void:
	_notice_text.text = _files[_files.keys()[index]]
	_notice_text.scroll_vertical = 0

func _note(message: String, error := false) -> void:
	_status.text = message
	_status.add_theme_color_override("font_color",S.CORAL if error else S.ICE)

func _clear_import() -> void:
	if not _exporting:
		_pending = ""
		_confirm.hide()
		_summary.hide()

func _check_text(text: String) -> void:
	_clear_import()
	if _exporting or not is_open():
		return
	var result := SaveCheck.validate(text)
	if result.has("error"):
		_note(result.error,true)
		return
	_pending = result.text
	_summary.text = result.summary
	_summary.show()
	_note("数据检查通过。确认后会用这份存档覆盖本机进度并重新载入。")
	_confirm.show()

func _approve() -> void:
	if _exporting or not is_open() or not _confirm.visible or _pending.is_empty():
		return
	var text := _pending
	cancel()
	approved.emit(text)

func _use_clipboard() -> void:
	if not is_open() or _clipboard.disabled:
		return
	if _exporting:
		DisplayServer.clipboard_set(_pending)
		if DisplayServer.clipboard_get()==_pending:
			_note("已复制。请仅粘贴到可信位置。")
		else:
			_note("系统未能复制完整存档，请改用文件。",true)
	else:
		_check_text(DisplayServer.clipboard_get())

func _choose_file() -> void:
	if not is_open() or _file.disabled:
		return
	_clear_import()
	_generation += 1
	if is_instance_valid(_dialog):
		_dialog.queue_free()
		_dialog = null
	var native_picker := DisplayServer.has_feature(DisplayServer.FEATURE_NATIVE_DIALOG_FILE)
	var mime := DisplayServer.has_feature(DisplayServer.FEATURE_NATIVE_DIALOG_FILE_MIME)
	var filters := PackedStringArray(["*.json ; JSON 存档 ; application/json" if mime else "*.json ; JSON 存档"])
	if not _exporting:
		filters.append("* ; 全部文件 ; */*" if mime else "* ; 全部文件")
	var filename := ""
	if _exporting:
		filename = "Undying-"+Time.get_datetime_string_from_system(false,true).replace(" ","-").replace(":","-")+".json"
	if OS.has_feature("android") and native_picker:
		# Android grants access to the exact URI, not the display name. Godot
		# FileDialog appends .json to opaque document IDs in save mode.
		var mode := DisplayServer.FILE_DIALOG_MODE_SAVE_FILE if _exporting else DisplayServer.FILE_DIALOG_MODE_OPEN_FILE
		var err := DisplayServer.file_dialog_show(_title.text,"",filename,false,mode,filters,_android_selection.bind(_generation))
		if err!=OK:
			_note("系统无法打开文件选择器，请重试。",true)
		return
	_dialog = FileDialog.new()
	add_child(_dialog)
	_dialog.access = FileDialog.ACCESS_FILESYSTEM
	_dialog.mode_overrides_title = false
	_dialog.title = _title.text
	_dialog.file_mode = FileDialog.FILE_MODE_SAVE_FILE if _exporting else FileDialog.FILE_MODE_OPEN_FILE
	_dialog.use_native_dialog = native_picker
	_dialog.get_ok_button().text = "保存" if _exporting else "打开"
	_dialog.get_cancel_button().text = "取消"
	_dialog.filters = filters
	if not _dialog.use_native_dialog:
		_fallback_chooser()
	if _shared_files:
		# Godot 4.7 uses a sandboxed fallback chooser on iOS. Do not let
		# that dialog start at the read-only app bundle or device root.
		if DirAccess.make_dir_recursive_absolute(EXCHANGE) != OK:
			_dialog.queue_free()
			_note("无法打开「存档交换」，请检查设备空间。",true)
			return
		_dialog.access = FileDialog.ACCESS_USERDATA
		_dialog.root_subfolder = EXCHANGE
		_dialog.current_dir = EXCHANGE
	elif not OS.has_feature("android"):
		var folder := OS.get_system_dir(OS.SYSTEM_DIR_DOCUMENTS)
		if DirAccess.dir_exists_absolute(folder):
			_dialog.current_dir = folder
	if _exporting:
		_dialog.current_file = filename
	_dialog.file_selected.connect(_selected.bind(_generation))
	_dialog.canceled.connect(_dismiss.bind(_generation))
	_dialog.popup_centered_clamped(Vector2i(820,570),.94)

func _android_selection(accepted: bool, paths: PackedStringArray, _filter: int, generation: int) -> void:
	if not accepted or paths.is_empty():
		_dismiss(generation)
		return
	_selected(paths[0],generation)

func _fallback_chooser() -> void:
	# Some Linux desktops and test displays lack a native file picker.
	# Keep the current directory from pushing the action buttons off screen.
	_dialog.display_mode = FileDialog.DISPLAY_LIST
	_dialog.set_customization_flag_enabled(FileDialog.CUSTOMIZATION_DELETE,false)
	var content := _dialog.get_vbox()
	for button in content.find_children("*","MenuButton",true,false):
		button.clip_text = true
		button.custom_minimum_size.x = 32
	for label in content.find_children("*","Label",true,false):
		var captions := {"Path:":"路径","File:":"文件","Directories & Files:":"文件列表","Favorites:":"收藏","Recent:":"最近"}
		if label.text in captions:
			label.text = captions[label.text]
	if size.x<600:
		for flag in [FileDialog.CUSTOMIZATION_CREATE_FOLDER,FileDialog.CUSTOMIZATION_FILE_SORT,
			FileDialog.CUSTOMIZATION_FAVORITES,FileDialog.CUSTOMIZATION_RECENT,FileDialog.CUSTOMIZATION_LAYOUT,
			FileDialog.CUSTOMIZATION_FILE_FILTER,FileDialog.CUSTOMIZATION_HIDDEN_FILES]:
			_dialog.set_customization_flag_enabled(flag,false)

func _dismiss(generation: int) -> void:
	if generation==_generation and is_open():
		_note("已取消文件选择。")

func _selected(path: String, generation: int) -> void:
	if generation!=_generation or not is_open():
		return
	# Android's Storage Access Framework may return a content URI. Pass it
	# unchanged to FileAccess so its temporary permission stays attached.
	if path.is_empty():
		_note("系统未返回文件，请重新选择。",true)
	elif _exporting:
		_write_file(path)
	else:
		_read_file(path)

func _write_file(path: String) -> void:
	var file := FileAccess.open(path,FileAccess.WRITE)
	if not file:
		_note("无法保存文件，请选择可写入的位置。",true)
		return
	var raw := _pending.to_utf8_buffer()
	var written := file.store_buffer(raw)
	file.flush()
	var ok := written and file.get_error()==OK
	file.close()
	if not ok:
		_note("文件写入不完整，请检查设备剩余空间。",true)
	else:
		_note("JSON 存档已保存。")

func _read_file(path: String) -> void:
	_clear_import()
	var file := FileAccess.open(path,FileAccess.READ)
	if not file:
		_note("无法读取文件，请检查权限或重新选择。",true)
		return
	var bytes := file.get_length()
	if bytes<=0 or bytes>SaveCheck.LIMIT:
		file.close()
		_note("存档超过 32 MiB，无法导入。" if bytes>SaveCheck.LIMIT else "文件为空或无法读取长度。",true)
		return
	var raw := file.get_buffer(bytes)
	file.close()
	if raw.size()!=bytes:
		_note("文件读取不完整，请重新选择。",true)
		return
	if bytes>=3 and raw[0]==0xef and raw[1]==0xbb and raw[2]==0xbf:
		raw = raw.slice(3)
	var text := raw.get_string_from_utf8()
	if text.to_utf8_buffer()!=raw:
		_note("请使用 UTF-8 编码的 JSON 文件。",true)
		return
	_check_text(text)

func _input(event: InputEvent) -> void:
	if not is_open():
		return
	if event is InputEventKey and event.pressed and event.keycode==KEY_ESCAPE and not event.echo:
		if is_instance_valid(_dialog) and _dialog.visible:
			return
		cancel()
		get_viewport().set_input_as_handled()

