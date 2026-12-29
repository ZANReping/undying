extends RefCounted
# Never truncate an existing save. A write interrupted before the final
# rename is recoverable from the staged file or previous generation.
# iOS exposes the Documents folder in Files. Keep automatic saves and
# recovery checkpoints out of the manual transfer directory.
var base := "user://.undying-v2" if OS.has_feature("ios") else "user://undying-v2"
var blocked := false
var restored := false
var reason := ""
var last_hash := ""

func _read(suffix: String) -> String:
	var path := base+suffix
	if not FileAccess.file_exists(path): return ""
	var f := FileAccess.open(path,FileAccess.READ)
	if not f or f.get_length()>134217728: return ""
	var raw := f.get_as_text()
	var doc := JSON.new()
	if doc.parse(raw,true)!=OK: return ""
	if not doc.data is Dictionary or not doc.data.get("marks") is Array: return ""
	return raw

func read() -> String:
	var existed := false
	for suffix in [".json",".pending",".bak",".before-import"]:
		if not FileAccess.file_exists(base+suffix): continue
		existed=true
		var raw := _read(suffix)
		if not raw.is_empty():
			restored = suffix!=".json"
			last_hash = "" if restored else raw.sha256_text()
			return raw
	if existed:
		blocked=true
		reason="进度文件无法读取，本次不会自动覆盖。可在设置中导入备份。"
	return ""

func _write_new(path: String, data: PackedByteArray) -> bool:
	var file := FileAccess.open(path,FileAccess.WRITE)
	if not file: return false
	var ok := file.store_buffer(data)
	file.flush()
	ok = ok and file.get_error()==OK and file.get_length()==data.size()
	file.close()
	return ok

func store(raw: String, importing := false) -> bool:
	if raw.is_empty() or (blocked and not importing): return false
	var digest := raw.sha256_text()
	if digest==last_hash and not importing: return true
	var data := raw.to_utf8_buffer()
	if not _write_new(base+".pending",data):
		reason="进度写入失败，请检查剩余空间。"
		return false
	var main := base+".json"
	if importing and FileAccess.file_exists(main):
		# Keep a separate checkpoint until the next explicit import.
		if DirAccess.copy_absolute(main,base+".before-import")!=OK:
			reason="未能备份原进度，本次导入已取消。"
			return false
	if not restored and not blocked and FileAccess.file_exists(main):
		if DirAccess.rename_absolute(main,base+".bak")!=OK:
			reason="未能保留上一份进度。"
			return false
	if DirAccess.rename_absolute(base+".pending",main)!=OK:
		if not FileAccess.file_exists(main) and FileAccess.file_exists(base+".bak"):
			DirAccess.copy_absolute(base+".bak",main)
		reason="无法替换进度文件，旧进度已保留。"
		return false
	blocked=false
	restored=false
	last_hash=digest
	reason=""
	return true

func revert_import() -> bool:
	var old := _read(".before-import")
	return not old.is_empty() and store(old)

