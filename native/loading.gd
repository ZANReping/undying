extends Control
const WHITE := Color("#f0f3f9")
const CYAN := Color("#79e4d5")
const GREY := Color("#91a5bb")
const RED := Color("#ff8687")
const INK := Color("#0c1323")
const PARTS := [
	["device","连接图形设备","本机图形与音频服务"],
	["canvas","准备纹理与字体","中文界面、材质绘制"],
	["solver","载入计算模块","网格、接触与关节约束"],
	["data","读取游戏数据","工具、病房、装扮"],
	["save","读取本机进度","角色状态与保留模型"],
	["room","搭建场景","灯光、床铺、设备"],
	["mesh","构建角色模型","网格与细节层级"],
	["patterns","生成材质","颜色、法线与织物"],
	["rig","连接骨骼","关节、手部与足部"],
	["cloth","裁剪衣物","内外层与配件"],
	["surface","准备表面形变","皮肤、接缝与接触点"],
	["interior","组装内部结构","器官与腔体碰撞"],
	["hair","梳理发束","发型、发色与重力"],
	["fitting","校准装扮","头饰、美甲与鞋袜"],
	["objects","摆放物件","外套、道具与场景互动"],
	["light","准备首帧","光照、阴影与角色特写"],
	["ready","进入病房","恢复操作与界面"]
]
var phase := 0
var issue := ""
var retry: Button
var revert: Button
var secs := 0.0
signal restart(backup: bool)

func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	retry=Button.new()
	retry.text="重新加载"
	retry.visible=false
	add_child(retry)
	retry.pressed.connect(func(): restart.emit(false))
	revert=Button.new()
	revert.text="恢复导入前的进度"
	revert.visible=false
	add_child(revert)
	revert.pressed.connect(func(): restart.emit(true))

func show_step(key: String) -> void:
	for j in PARTS.size():
		if PARTS[j][0]==key:
			phase=j
			break
	queue_redraw()

func error(message: String, can_revert: bool) -> void:
	issue=message
	retry.visible=true
	revert.visible=can_revert
	queue_redraw()

func _notification(what: int) -> void:
	if what==NOTIFICATION_VISIBILITY_CHANGED:
		set_process(is_visible_in_tree())

func _process(delta: float) -> void:
	secs+=delta
	queue_redraw()

func _text(value: String, x: float, y: float, font_size: int, color: Color, align:=HORIZONTAL_ALIGNMENT_LEFT, width:=-1.0) -> void:
	draw_string(get_theme_default_font(),Vector2(x,y),value,align,width,font_size,color)

func _draw() -> void:
	draw_rect(Rect2(Vector2.ZERO,size),INK)
	var span := minf(432,maxf(100,size.x-56))
	var x := floorf((size.x-span)/2.0)
	var compact := size.y<490
	var height := 274 if compact else 352
	var y := floorf((size.y-height)*0.5)
	var end := y+height
	for j in 18:
		draw_circle(Vector2(size.x*0.5,size.y*0.41),maxf(size.x*0.35,290)*(1.0-j/23.0),Color(0.21,0.43,0.51,0.016))
	_text("WARD   /   07",x,y+14,12,CYAN)
	_text("%02d   /   %02d" % [phase+1,PARTS.size()],x,y+14,12,GREY,HORIZONTAL_ALIGNMENT_RIGHT,span)
	var top := y + (32.0 if compact else 54.0)
	var icon := preload("res://icon.svg")
	draw_texture_rect(icon,Rect2(x,top,43,43),false)
	_text("不死实验",x+55,top+34,32,WHITE)
	_text("UNDYING",x,top+30,13,GREY,HORIZONTAL_ALIGNMENT_RIGHT,span)
	var mid := top + (72.0 if compact else 94.0)
	var graph := PackedVector2Array()
	for point in [[0,0],[55,0],[61,-5],[65,0],[74,0],[79,6],[86,-22],[94,24],[101,-5],[106,0],[119,0],[130,-9],[141,0],[258,0],[264,-5],[268,0],[277,0],[282,6],[289,-22],[297,24],[304,-5],[309,0],[322,0],[333,-9],[345,0],[400,0]]:
		graph.append(Vector2(x+point[0]*span/400,mid+point[1]))
	draw_polyline(graph,Color(CYAN,0.3),1.5,true)
	var sweep := fmod(secs*0.44,1.28)-0.04
	var active := Color("#98fcdf")
	for j in range(1,graph.size()):
		var intensity := clampf(1-absf((graph[j].x-x)/span-sweep)*4.3,0,1)
		if intensity>0:
			draw_line(graph[j-1],graph[j],Color(active,intensity),2,true)
	if not issue.is_empty():
		_text("启动未完成",x,mid+43,18,RED)
		_text(issue.get_slice("\n",0),x,mid+66,12,WHITE,HORIZONTAL_ALIGNMENT_LEFT,span)
		retry.position=Vector2(x,mid+80)
		retry.size=Vector2(112,38)
		revert.position=Vector2(x+124,mid+80)
		revert.size=Vector2(158,38)
		return
	var row := mid+(42.0 if compact else 62.0)
	_text(PARTS[phase][1],x,row,17,WHITE)
	var ratio := float(phase+1)/PARTS.size()
	_text("%d%%" % roundi(ratio*100),x,row,16,CYAN,HORIZONTAL_ALIGNMENT_RIGHT,span)
	draw_rect(Rect2(x,row+13,span,3),Color("#2b414e"))
	draw_rect(Rect2(x,row+13,span*ratio,3),CYAN)
	_text(PARTS[phase][2],x,row+42,13,GREY)
	_text("弥生已成年（年满 18 岁）",x,end-21,13,WHITE)
	_text("角色较年轻的外观源于本作的动漫画风。",x,end,12,GREY)

