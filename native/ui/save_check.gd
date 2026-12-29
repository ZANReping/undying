extends RefCounted

# Saves are untrusted JSON. Keep them as plain data, including the second
# layer of JSON used by nativeArchive for the saved geometry buffers.
const LIMIT := 32 * 1024 * 1024
const MAX_SAFE_NUMBER := 9007199254740991.0
const SPECIAL_NAMES := ["__proto__","prototype","constructor","__defineGetter__","__defineSetter__",
	"__lookupGetter__","__lookupSetter__","valueOf","toString","hasOwnProperty","toJSON"]
const ARRAY_BYTES := {
	"Float32Array":4,"Float64Array":8,"Uint8Array":1,"Uint8ClampedArray":1,
	"Int8Array":1,"Uint16Array":2,"Int16Array":2,"Uint32Array":4,"Int32Array":4,
}
const ARRAYS := ["marks","log","unlocked","pinned","nailLoss","footwear","lookbook","ownedGarments",
	"styleBook","remnants","fragments","floorWear","fixings","inks","bonds","rods"]
const OBJECTS := ["clinic","roomHidden","designs","loose","visage","lacquer","headwear","locations","layout",
	"training","hud","workshop","nativeArchive","floorCoats","chops"]
const SWITCHES := ["solvent","tweezerDrag","folded","faceFolded","speechFolded","sound","hurtVoice","economy",
	"fastFrames","showPerf","motion","detail","coma","far","pixel"]
const COUNTS := ["coins","power","total","taps","cycles","combo","palette","tights","fatalReserve"]
const RANGES := {
	"selected":[0,24],"last":[-1,24],"blade":[0,3],"level":[0,3],"ending":[0,1],
	"health":[0,300],"pain":[0,200],"mind":[0,200],"softness":[45,155],"mobility":[75,115],
}
const COURSES := {"pain":5,"mind":5,"health":5,"fatal":5,"retain":1,"amp":3}

static func _integer(value, low: float, high: float) -> bool:
	return (value is float or value is int) and is_finite(value) and floorf(value)==value and value>=low and value<=high

static func _vector(value, length: int) -> bool:
	if not value is Array or value.size()!=length:
		return false
	for n in value:
		if not (n is float or n is int) or not is_finite(n):
			return false
	return true

static func _walk(value, depth: int, archived: bool) -> bool:
	if depth>56:
		return false
	if value is Dictionary:
		for key in value:
			if key in SPECIAL_NAMES or key.length()>512 or not _walk(value[key],depth+1,archived):
				return false
		if archived and value.has("arrayType"):
			var kind = value.arrayType
			var bytes = value.get("bytes")
			if not kind is String or not ARRAY_BYTES.has(kind) or not bytes is String or bytes.length()%4:
				return false
			if bytes:
				var packed := Marshalls.base64_to_raw(bytes)
				if not packed.size() or packed.size()%int(ARRAY_BYTES[kind]) or Marshalls.raw_to_base64(packed)!=bytes:
					return false
	elif value is Array:
		for child in value:
			if not _walk(child,depth+1,archived):
				return false
	elif value is float:
		return is_finite(value)
	return true

static func _marks(rows: Array) -> bool:
	for mark in rows:
		if not mark is Dictionary or not _integer(mark.get("i"),0,24):
			return false
		for k in ["x","y"]:
			if mark.has(k) and not (mark[k] is float or mark[k] is int):
				return false
		if mark.has("p") and not _integer(mark.p,0,4096):
			return false
		if mark.has("trace"):
			if not mark.trace is Array:
				return false
			for point in mark.trace:
				if not point is Array or point.size()<2 or not _vector(point,point.size()):
					return false
		if mark.has("sutures"):
			if not mark.sutures is Array:
				return false
			for stitch in mark.sutures:
				if not stitch is Dictionary:
					return false
	return true

static func _fields(data: Dictionary) -> String:
	for key in ["marks","coins","power","pain","mind","health"]:
		if not data.has(key):
			return "缺少存档字段「"+key+"」。"
	for key in ARRAYS:
		if data.has(key) and not data[key] is Array:
			return "「"+key+"」需要是数组。"
	for key in OBJECTS:
		if data.has(key) and not data[key] is Dictionary:
			return "「"+key+"」需要是对象。"
	for key in SWITCHES:
		if data.has(key) and not data[key] is bool:
			return "开关「"+key+"」的值无效。"
	for key in COUNTS:
		if data.has(key) and not _integer(data[key],0,MAX_SAFE_NUMBER):
			return "「"+key+"」的计数无效。"
	for key in RANGES:
		if data.has(key) and not _integer(data[key],RANGES[key][0],RANGES[key][1]):
			return "「"+key+"」超出了可用范围。"
	if not _marks(data.marks):
		return "存档中的 marks 记录无效。"
	if data.has("outfit") and not data.outfit is String:
		return "服装记录无效。"
	if data.has("quality") and data.quality not in ["light","auto","sharp"]:
		return "画面设置无效。"
	if data.get("coat")!=null and not data.coat is Dictionary:
		return "外套记录无效。"
	for key in ["unlocked","pinned","nailLoss"]:
		for index in data.get(key,[]):
			if not _integer(index,0,19 if key=="nailLoss" else 24):
				return "编号列表「"+key+"」包含不可用的编号。"
	for entry in data.get("log",[]):
		if not entry is Array or entry.size()!=2 or not entry[0] is String or not entry[1] is String:
			return "实验记录格式无效。"
		for field in entry:
			if "<" in field or ">" in field:
				return "实验记录中包含无效标记。"
	for row in data.get("remnants",[]):
		if not row is Dictionary or not row.get("id") is String or not _vector(row.get("p"),3) or not _vector(row.get("q"),4):
			return "保留物的位置记录无效。"
	for key in ["inks","bonds","rods","fixings","fragments","floorWear","footwear"]:
		for row in data.get(key,[]):
			if not row is Dictionary:
				return "「"+key+"」中的物件记录无效。"
	for key in data.get("training",{}):
		if not COURSES.has(key):
			return "强化项目无效。"
		var course = data.training[key]
		if not course is Dictionary or not _integer(course.get("bought"),0,COURSES[key]):
			return "强化等级无效。"
		if not _integer(course.get("active"),0,course.bought):
			return "使用等级超过已购买等级。"
		if not _integer(course.get("held",0),0,300):
			return "强化储备无效。"
	return ""

static func _parse(source: String, archived := false) -> Dictionary:
	# Avoid building unbounded Variant arrays from tiny repeated JSON tokens.
	if source.count(",")>1500000 or source.count("[")+source.count("{")>250000:
		return {"error":"存档中的项目过多。"}
	var parser := JSON.new()
	if parser.parse(source)!=OK:
		return {"error":"JSON 格式有误，请检查第 %d 行附近的内容。" % maxi(1,parser.get_error_line())}
	if not parser.data is Dictionary:
		return {"error":"请选择不死实验的 JSON 存档。"}
	if not _walk(parser.data,0,archived):
		return {"error":"存档包含不安全的字段、无效数据或过深的嵌套。"}
	return {"data":parser.data}

static func validate(source: String) -> Dictionary:
	if source.length()>LIMIT or source.to_utf8_buffer().size()>LIMIT:
		return {"error":"存档超过 32 MiB，无法导入。"}
	var cleaned := source.trim_prefix("\ufeff").strip_edges()
	if cleaned.is_empty():
		return {"error":"未读取到内容。"}
	var result := _parse(cleaned)
	if result.has("error"):
		return result
	var data: Dictionary = result.data
	if data.has("s"):
		if not data.s is Dictionary:
			return {"error":"存档的 s 字段无效。"}
		var wrapper := data
		data = wrapper.s
		if wrapper.has("nativeArchive") and not data.has("nativeArchive"):
			data.nativeArchive = wrapper.nativeArchive
	var field_error := _fields(data)
	if field_error:
		return {"error":field_error}
	var records: Dictionary = data.get("nativeArchive",{})
	for id in records:
		if not records[id] is String:
			return {"error":"存档附带的模型记录无效。"}
		var record := _parse(records[id],true)
		if record.has("error"):
			return {"error":"模型记录无法读取。"+str(record.error)}
		records[id] = JSON.stringify(record.data,"",false,true)
	# Godot accepts a superset of JSON. Only pass a normalized document to
	# the stricter game reader, never the original unchecked input.
	var text := JSON.stringify(data,"",false,true)
	if text.to_utf8_buffer().size()>LIMIT:
		return {"error":"整理后的存档超过 32 MiB，无法导入。"}
	var summary := "%d 金币　%d kWh　%d 次实验\n生命力 %d　理智 %d　痛觉 %d" % [
		int(data.coins),int(data.power),int(data.get("taps",0)),int(data.health),int(data.mind),int(data.pain)]
	return {"text":text,"summary":summary}

