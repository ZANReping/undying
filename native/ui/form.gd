extends VBoxContainer

# Native control factories for the state exported by the simulation. Only the
# model owns values. A new reading or slider value must not recreate the editor
# under a player's finger, even when the organ monitor is updating every frame.
const S = preload("res://ui/skin.gd")
signal action(event: Dictionary)

const CARDS = ["course","displaySettings","roomKit","roomSetup","placeCard","jointSetting","organScope","kitTitle","salonSlot","logentry"]
const ROWS = ["displayHeading","displayRow","tierSetting","roomSetupHead","kitAction","shopWallet",
	"captionRow","demo","organScope","organStageTop","organLayer","organSelect","wallTitle","sampleKind",
	"headCaption","headActions","headRule","lightsHead","workRow","workModes","salonPick","salonFoot",
	"coatHeading","coatFasten","cuffRange","cuffStops","coatStow","dressActions","angles","studioLine",
	"nailTargets","salonRange","workSlide","jointSetting","pieceRow","closetPins","logentry"]
const GRIDS = {
	"closetTabs":5,"salonGrid":4,"salonBook":3,"salonRow":4,"salonWells":8,
	"capsules":4,"toneRow":8,"eraseLayers":4,"poseRow":4,"views":4,
	"looks":4,"headCards":4,"paintWells":8,"enamels":4,"coatCuts":4,
	"coatSwatches":3,"garmentTrack":4,"shopTabs":4,"swatchRow":4,
	"inventoryList":5,"poseChoices":5,"headTabs":3,"headLayers":2,
	"footTones":4,"laceOptions":4,"pairSide":5,"outfitPins":3,
	"pairOptions":4,"whitePresets":3,"paintSides":3,"capStyles":3,
	"pinchMode":3,"bladeDepth":4,"lidTape":2,"turnPad":2,
}
const VERTICAL = ["quick","separate","decorStudio","salonStage","roomSetup","displaySettings",
	"course","roomKit","placeDetail","placeCard","kitTitle","coatChoices","salonSlot",
	"inventory","organConsole","dressOptions","shopBar","closet","coatOptions","footEditor","sockControls",
	"hatMount","headConsole","organStatus","sampleTools","wallTools","poseList","binActions","cleanPanel",
	"whiteLights","workOptions","bladeSetup","body"]
const GRID_ART = ["garmentTrack","headCards","salonGrid","coatCuts","outfitPins","pairOptions","inventoryList","poseChoices","footTones","looks"]

var available := 400.0
var font_px := 14
var previous := -1
var structure := -1
var bindings: Array = []
var current := {}
var busy := {}
var next_data: Array = []
var dirty := false
var serial := 0

func _ready() -> void:
	size_flags_horizontal = S.FILL
	add_theme_constant_override("separation",8)

func _structure(item: Dictionary, shape: Array) -> void:
	if not S.visible_node(item):
		return
	shape.append(item.get("uid",0))
	shape.append(item.get("id",""))
	shape.append(item.get("tag",""))
	shape.append(item.get("type",""))
	shape.append(str(item.get("cls","")).get_slice(" ",0))
	if item.has("uid"):
		current[int(item.uid)] = item
	else:
		shape.append(item.get("text",""))
	for child in item.get("children",[]):
		_structure(child,shape)
	shape.append(-1)

func sync(data: Array, width: float, px := 14) -> void:
	var stamp := hash([data,roundi(width),px])
	if previous == stamp and not dirty:
		return
	available = width
	font_px = px
	next_data = data
	var shape := [roundi(width),px]
	current.clear()
	for item in data:
		_structure(item,shape)
	var next := hash(shape)
	if next != structure and busy.is_empty():
		S.remove_all(self)
		bindings.clear()
		serial = 0
		for item in data:
			_build(self,item,"body",width)
		structure = next
		dirty = false
	elif next != structure:
		dirty = true
	for binding in bindings:
		var value: Dictionary = current.get(binding.uid,binding.data)
		if hash(value) == binding.stamp:
			continue
		binding.callback.call(value)
		binding.stamp = hash(value)
	previous = stamp

func _bind(item: Dictionary, callback: Callable) -> void:
	callback.call(item)
	bindings.append({"uid":int(item.get("uid",0)),"data":item,"callback":callback,"stamp":hash(item)})

func _unlock(key: int) -> void:
	busy.erase(key)
	if dirty and busy.is_empty() and is_inside_tree():
		call_deferred("sync",next_data,available,font_px)

func _click(item: Dictionary) -> void:
	action.emit(S.target(item))

func _value(item: Dictionary, value, type: String) -> void:
	var event := S.target(item,type)
	event.value = str(value)
	if value is bool:
		event.checked = value
	action.emit(event)

func _edit(item: Dictionary, value) -> void:
	_value(item,value,"input")
	_value(item,value,"change")

func _name(node: Control, item: Dictionary) -> void:
	serial += 1
	node.name = str(item.get("id","w"+str(item.get("uid",serial)))).validate_node_name()
	if item.get("label",""):
		node.accessibility_name = item.label
	node.tooltip_text = item.get("title","")

func _input_widget(parent: Control, item: Dictionary) -> void:
	var uid := int(item.get("uid",0))
	match item.get("type","range"):
		"color":
			var color := ColorPickerButton.new()
			parent.add_child(color)
			_name(color,item)
			color.custom_minimum_size = Vector2(29,29)
			color.size_flags_horizontal = S.FILL
			color.edit_alpha = false
			color.get_picker().can_add_swatches = true
			color.get_picker().color_modes_visible = false
			color.get_picker().presets_visible = false
			color.get_picker().sampler_visible = false
			color.pressed.connect(func(): busy[uid]=true)
			color.popup_closed.connect(func():
				_value(item,"#"+color.color.to_html(false),"change")
				_unlock(uid))
			color.color_changed.connect(func(c): _value(item,"#"+c.to_html(false),"input"))
			_bind(item,func(d):
				color.disabled = d.get("disabled",false)
				if not busy.has(uid):
					color.color = Color.from_string(str(d.get("value","#ffffff")),Color.WHITE))
		"checkbox":
			var check := CheckBox.new()
			parent.add_child(check)
			_name(check,item)
			check.toggled.connect(func(on): _edit(item,on))
			_bind(item,func(d):
				check.set_pressed_no_signal(d.get("checked",false))
				check.disabled = d.get("disabled",false))
		"range":
			var slider := HSlider.new()
			parent.add_child(slider)
			_name(slider,item)
			slider.size_flags_horizontal = S.FILL
			slider.custom_minimum_size = Vector2(50,32)
			slider.scrollable = false
			slider.add_theme_stylebox_override("slider",S.box(Color("#ffffff24"),3,S.CLEAR,3))
			for style in ["grabber_area","grabber_area_highlight"]:
				slider.add_theme_stylebox_override(style,S.box(S.GOLD,3,S.CLEAR,3))
			slider.drag_started.connect(func(): busy[uid]=true)
			slider.drag_ended.connect(func(changed):
				if changed:
					_value(item,slider.value,"change")
				_unlock(uid))
			slider.value_changed.connect(func(v):
				_value(item,v,"input")
				if not busy.has(uid):
					_value(item,v,"change"))
			_bind(item,func(d):
				slider.editable = not d.get("disabled",false)
				if not busy.has(uid):
					slider.set_block_signals(true)
					slider.min_value = float(d.get("min",0))
					slider.max_value = float(d.get("max",100))
					slider.step = float(d.get("step",1))
					slider.value = float(d.get("value",0))
					slider.set_block_signals(false))
		_:
			var edit := LineEdit.new()
			parent.add_child(edit)
			_name(edit,item)
			edit.size_flags_horizontal = S.FILL
			edit.max_length = 7
			edit.virtual_keyboard_type = LineEdit.KEYBOARD_TYPE_DEFAULT
			_bind(item,func(d):
				if not edit.has_focus():
					edit.text = d.get("value",""))
			edit.focus_exited.connect(func():
				if edit.is_inside_tree():
					_value(item,edit.text,"change"))
			edit.text_changed.connect(func(v): _value(item,v,"input"))
			edit.text_submitted.connect(func(v): _value(item,v,"change"))

func _options(parent: Control, item: Dictionary) -> void:
	var list := OptionButton.new()
	parent.add_child(list)
	_name(list,item)
	list.fit_to_longest_item = false
	list.clip_text = true
	list.size_flags_horizontal = S.FILL
	list.custom_minimum_size.y = 36
	list.add_theme_font_size_override("font_size",font_px)
	list.get_popup().add_theme_font_size_override("font_size",font_px+1)
	for opt in item.get("children",[]):
		list.add_item(S.plain(opt))
		list.set_item_metadata(list.item_count-1,str(opt.get("value",S.plain(opt))))
	list.item_selected.connect(func(i): _edit(item,list.get_item_metadata(i)))
	_bind(item,func(d):
		list.disabled = d.get("disabled",false)
		for i in list.item_count:
			if list.get_item_metadata(i)==str(d.get("value","")):
				list.select(i)
			if d.get("children",[]).size()>i:
				list.set_item_text(i,S.plain(d.children[i])))

func _asset(item: Dictionary) -> Texture2D:
	var symbol := S.find(item,"tag","i")
	var atlas: Dictionary = symbol.get("style",{})
	if atlas.has("--i") and atlas.has("--j"):
		return S.salon_tile(int(atlas["--i"]),int(atlas["--j"]))
	var node := S.find(item,"tag","canvas")
	if node:
		return S.sprite(int(node.get("sprite",node.get("data",{}).get("sprite",-1))))
	node = S.find(item,"tag","img")
	if node and node.has("src"):
		return S.image_asset(str(node.src))
	node = S.find(item,"tag","svg")
	if not node and not item.has("svg"):
		if symbol:
			var key := str(symbol.get("data",{}).get("i",""))
			if key:
				return S.icon(key)
			if symbol.has("children"):
				return _asset(symbol.children[0])
		return null
	var source: String = node.get("svg",item.get("svg",""))
	if not source or source.length() > 65536:
		return null
	source = source.replace("currentColor","#d3e5ff")
	if item.get("data",{}).has("stance") or item.get("id","") in ["turnAcross","turnOver","poseSwap"]:
		source = source.replace("<svg ",'<svg stroke="#d6eaff" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" ')
	if str(item.get("data",{}).get("field","")) == "shape" and not source.contains("fill="):
		source = source.replace("<svg ",'<svg fill="#e1c3aa" ')
	var styles: Dictionary = item.get("style",{})
	for k in styles:
		source = source.replace("var("+str(k)+")",str(styles[k]))
	if not source.contains("xmlns="):
		source = source.replace("<svg",'<svg xmlns="http://www.w3.org/2000/svg"')
	return S.svg(source)

func _swatch(item: Dictionary) -> Array:
	var chips := []
	for node in [item,S.find(item,"tag","i"),S.find(item,"tag","span")]:
		var styles: Dictionary = node.get("style",{}).duplicate()
		for spec in str(styles.get("cssText","")).split(";"):
			if ":" in spec:
				styles[spec.get_slice(":",0)] = spec.get_slice(":",1)
		for k in ["--well","--main","--pale","--deep","--tone","--paint","--a","--b","--swatch","--base","--weft","--trim","--felt","--peak","--color","--ink","--cloth","background","backgroundColor"]:
			if styles.has(k):
				for value in str(styles[k]).replace(")"," ").replace(","," ").split(" "):
					if value.begins_with("#") and value.is_valid_html_color() and value not in chips:
						chips.append(value)
	if not chips and item.get("data",{}).has("tone") and str(item.data.tone).begins_with("#"):
		chips.append(item.data.tone)
	return chips

func _button(parent: Control, item: Dictionary, group: String, width: float) -> void:
	var modal := "modalBtn" in str(item.get("cls",""))
	var art: bool = group in GRID_ART or item.get("cls","")=="look"
	var compact := width < 64.0
	var px := maxi(10,font_px-2 if compact or art else font_px)
	var b := S.button(parent,"",_click.bind(item),px)
	_name(b,item)
	b.size_flags_horizontal = S.FILL
	b.custom_minimum_size.y = 49 if modal else 35
	if group=="inventoryList":
		b.custom_minimum_size.y = 55
	elif art:
		b.custom_minimum_size.y = 91 if group=="looks" else 64
	elif group in ["workRow","bladeDepth","pinchMode","toneRow","salonWells"]:
		b.custom_minimum_size.y = 29
	if group=="shopTabs":
		b.custom_minimum_size.y = 48
	var img := S.picture(b,null)
	var label := S.label(b,"",px,S.TEXT,true)
	label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	label.max_lines_visible = 2
	label.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	var status := S.label(b,"",font_px,S.GOLD)
	status.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	var lock := S.picture(b,S.icon("lock"),S.GOLD)
	lock.visible = false
	var dots := HBoxContainer.new()
	b.add_child(dots)
	dots.mouse_filter = Control.MOUSE_FILTER_IGNORE
	dots.add_theme_constant_override("separation",0)
	b.resized.connect(func():
		var w := b.size.x
		S.place(lock,w-18,3,14,14)
		var h := b.size.y
		var has_icon := img.texture != null
		var label_h := 0 if not label.text else (37 if label.text.contains("\n") else 23)
		if modal:
			var inset := 53 if has_icon else 12
			var ext := minf(w*.42,status.text.length()*font_px+16) if status.text else 0.0
			S.place(img,6,4,42,h-8)
			S.place(label,inset,0,w-inset-ext-8,h)
			S.place(status,w-ext-8,0,ext,h)
		elif art or (dots.get_child_count() and label_h):
			S.place(img,3,3,w-6,h-label_h-5)
			S.place(dots,6,5,w-12,minf(16,h-label_h-5))
			S.place(label,0,h-label_h-2,w,label_h)
		elif dots.get_child_count():
			S.place(dots,5,5,w-10,h-10)
		else:
			var icon_only := label_h==0
			var slot := 24 if has_icon and w>label.text.length()*px+28 else 0
			img.visible = slot>0 or icon_only
			S.place(img,4,5,w-8 if icon_only else slot-4,h-10)
			S.place(label,slot+1,0,w-slot-2,h))
	_bind(item,func(d):
		var active: bool = d.get("pressed",false) or d.get("expanded",false) or "selected" in d.get("cls","").split(" ")
		var tone := S.GOLD if active else S.TEXT
		if "danger" in str(d.get("cls","")):
			tone = S.CORAL
		var solid: bool = d.get("id","") in ["finishFit","bladeStart","buyHead","buyGarment","lidStick","poseRelease"]
		if solid:
			tone = S.INK
		S.tint_button(b,active,false,tone,solid)
		b.disabled = d.get("disabled",false)
		b.modulate.a = .53 if b.disabled else 1.0
		b.tooltip_text = d.get("title",d.get("label",""))
		label.add_theme_color_override("font_color",tone)
		img.texture = _asset(d)
		var marker := S.find(d,"tag","i")
		lock.visible = group=="garmentTrack" and S.visible_node(marker) and "locked" in str(d.get("cls",""))
		var value := S.plain(d)
		if modal:
			var flag := S.find(d,"tag","span")
			status.text = S.plain(flag)
			value = value.trim_suffix(status.text)
			var secondary := S.plain(S.find(d,"tag","small"))
			if secondary:
				value = value.trim_suffix(secondary)+"\n"+secondary
			label.horizontal_alignment = HORIZONTAL_ALIGNMENT_LEFT
		elif group=="shopTabs" and value.length()>3:
			value = value.left(2)+"\n"+value.substr(2)
		elif group=="headCards":
			var price := S.plain(S.find(d,"tag","small"))
			if price:
				value = value.trim_suffix(price)+"\n"+price
		var colors := _swatch(d)
		if colors:
			S.remove_all(dots)
			for c in colors.slice(0,3):
				var chip := Panel.new()
				chip.mouse_filter = Control.MOUSE_FILTER_IGNORE
				dots.add_child(chip)
				chip.size_flags_horizontal = S.FILL
				chip.add_theme_stylebox_override("panel",S.box(Color(c),5,S.EDGE))
			if value:
				b.custom_minimum_size.y = maxf(b.custom_minimum_size.y,46)
		if not value and not img.texture and not colors:
			value = d.get("label",d.get("title",""))
		label.text = value
		b.resized.emit())


func _text(parent: Control, item: Dictionary, group: String, width: float) -> void:
	var tag: String = item.get("tag","")
	var key: String = item.get("id","")
	var paragraph: bool = tag=="p" or group in ["body","kitTitle","placeDetail","roomKit","displaySettings","workOptions"] or S.plain(item).length()>14
	var px := font_px
	var tone := S.TEXT
	if tag in ["span","small","p"] or "hint" in str(item.get("cls","")).to_lower():
		tone = S.MUTED
		if tag=="small" or not paragraph:
			px -= 1
	if tag=="output" or key in ["shopCoins","hatBalance","courseStatus","garmentBalance","sampleState","placeHint","inventoryNo","lightNote","organRate","organAir"]:
		tone = S.GOLD
	if tag=="strong" or key in ["headTitle","inventoryName"]:
		tone = S.ICE
		px += 1
	if width<75 and not paragraph:
		px = mini(px,12)
	if tag=="p" and group=="body":
		px = font_px+1
	var lbl := S.label(parent,"",px,tone,paragraph)
	_name(lbl,item)
	if paragraph:
		lbl.add_theme_constant_override("line_spacing",3)
	else:
		lbl.custom_minimum_size.x = clampf(S.plain(item).length()*px+5,18,maxf(24,width))
		lbl.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	if tag=="output":
		lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
		lbl.custom_minimum_size.x = minf(65,maxf(lbl.custom_minimum_size.x,42))
	_bind(item,func(d):
		lbl.text = S.plain(d)
		lbl.visible = not lbl.text.is_empty())

func _card(parent: Control, item: Dictionary) -> PanelContainer:
	var card := PanelContainer.new()
	card.size_flags_horizontal = S.FILL
	parent.add_child(card)
	var col := Color.from_string(str(item.get("style",{}).get("--tone","")),S.EDGE)
	if str(item.get("data",{}).get("active","")) == "true":
		col = S.GOLD
	card.add_theme_stylebox_override("panel",S.box(Color("#cce0ff0b"),13,col,9))
	return card

func _group(item: Dictionary) -> String:
	var id: String = item.get("id","")
	var cls: String = str(item.get("cls","")).split(" ")[0]
	if GRIDS.has(id) or id in VERTICAL:
		return id
	return cls if cls else id

func _build(parent: Control, item: Dictionary, group: String, width: float) -> void:
	if not S.visible_node(item):
		return
	var tag: String = item.get("tag","")
	var id: String = item.get("id","")
	var key := _group(item)
	if id in ["samplePin","close","pulseDot"]:
		return
	if tag=="button" or item.get("click",false) and tag not in ["input","select","label"]:
		_button(parent,item,group,width)
		return
	if tag=="label" and S.find(item,"type","checkbox"):
		_input_widget(parent,S.find(item,"type","checkbox"))
		var check := parent.get_child(-1) as CheckBox
		check.text = S.plain(item)
		check.add_theme_font_size_override("font_size",11)
		return
	if tag=="input":
		_input_widget(parent,item)
		return
	if tag=="select":
		_options(parent,item)
		return
	if tag=="hr":
		parent.add_child(HSeparator.new())
		return
	if tag=="i" and key=="" and _asset(item):
		var glyph := S.picture(parent,_asset(item),S.GOLD)
		glyph.custom_minimum_size = Vector2(18,18)
		return
	if tag=="img" or tag=="svg" or key in ["kitArt","placeArt"]:
		var pic := S.picture(parent,_asset(item))
		pic.custom_minimum_size.y = 100 if key=="placeArt" else 34
		pic.size_flags_horizontal = S.FILL
		if key=="placeArt":
			pic.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
			pic.clip_contents = true
		return
	if tag in ["canvas","br","option"]:
		return
	var children: Array = []
	var button_count := 0
	for child in item.get("children",[]):
		if not S.visible_node(child):
			continue
		if child.get("tag","")=="text" and str(child.get("text","")).strip_edges().is_empty():
			continue
		if child.get("tag","")=="button":
			button_count += 1
		children.append(child)
	if tag in ["p","text","strong","b","output","small","h3","h4","i"] or (not children and not key in ["inventoryList","organBar"]):
		if tag!="i" and (tag!="text" or S.plain(item)):
			_text(parent,item,group,width)
		return
	if id=="organBar":
		var progress := ProgressBar.new()
		parent.add_child(progress)
		progress.show_percentage = false
		progress.custom_minimum_size.y = 7
		progress.add_theme_stylebox_override("fill",S.box(S.GOLD,4))
		_bind(item,func(d):
			progress.value = float(str(S.find(d,"tag","i").get("style",{}).get("width","0")).trim_suffix("%")))
		return
	if tag=="span" and not button_count and not S.find(item,"tag","input"):
		_text(parent,item,group,width)
		return
	if tag=="label" and S.find(item,"type","color"):
		_input_widget(parent,S.find(item,"type","color"))
		return
	if key in CARDS or id in ["wallTools","sampleTools","organStatus","garmentOffer","hatStatus"]:
		parent = _card(parent,item)
		width -= 18
	if id in ["garmentOffer","hatStatus"]:
		var stack := S.strip(parent,false,6)
		var choices := S.strip(stack,true,5)
		for child in children:
			if child.get("tag","")=="button":
				_build(choices,child,id,width*.5)
			else:
				_build(stack,child,id,width)
		stack.move_child(choices,-1)
		return
	# Every garment remains reachable without simulating a scrolling DOM track.
	# Native rows wrap inside the scrollable option pane.
	if key=="pieceRow":
		var row := S.strip(parent,false,3)
		for child in children:
			if child.get("tag","")=="strong":
				var caption := S.label(row,item.get("label",S.plain(child)),font_px,S.ICE)
				caption.custom_minimum_size.y = 21
			elif _group(child)=="garmentTrack":
				_build(row,child,key,width)
		return
	if key=="closetPins":
		var stack := S.strip(parent,false)
		var pager := S.strip(stack)
		for child in children:
			var arrow: bool = child.get("tag","")=="button"
			_build(pager if arrow else stack,child,key,width*.5 if arrow else width)
		return
	var content: Container
	var columns := mini(int(GRIDS.get(key,0)),children.size())
	var horizontal: bool = key in ROWS or tag in ["label","header","footer"] or group in ["course","bladeSetup","organStatus","garmentOffer"] or key in ["hatStatus","garmentOffer"]
	if key in ["studioLine","salonFoot"] and button_count>=4:
		columns = 4
	if key=="salonRow" and button_count==5:
		columns = 5
	if key=="shopTabs" or key=="closetTabs":
		columns = 4 if key=="shopTabs" else 5
	elif key=="garmentTrack" or key=="coatCuts":
		columns = mini(children.size(),clampi(int(width/57),3,7))
	elif key=="inventoryList":
		columns = 5
	elif key=="poseChoices":
		columns = 5
	elif not columns and button_count==children.size() and button_count and key not in VERTICAL and not horizontal:
		columns = mini(button_count,maxi(2,int(width/76)))
	if key in VERTICAL:
		horizontal = false
	if columns:
		var grid := GridContainer.new()
		parent.add_child(grid)
		grid.columns = columns
		grid.add_theme_constant_override("h_separation",4)
		grid.add_theme_constant_override("v_separation",4)
		grid.size_flags_horizontal = S.FILL
		content = grid
	elif horizontal:
		content = S.strip(parent,true,4)
		columns = maxi(1,children.size())
	else:
		content = S.strip(parent,false,7)
		columns = 1
	_name(content,item)
	if item.get("text","") and tag!="text":
		_text(content,{"tag":"text","text":item.text},key,width)
	var extent := (width-(columns-1)*4)/columns
	for child in children:
		_build(content,child,key,extent)

