extends SceneTree
var hud=preload("res://ui/hud.gd").new()
var acts := []
func _initialize():
	run.call_deferred()
func run():
	root.size=Vector2i(390,844)
	var frame=Control.new()
	frame.size=Vector2(390,844)
	root.add_child(frame)
	frame.add_child(hud)
	var font=FontFile.new()
	font.data=FileAccess.get_file_as_bytes("res://runtime/font.ttf.bin")
	hud.theme=Theme.new()
	hud.theme.default_font=font
	hud.action.connect(func(e): acts.append(e))
	var loc:=OS.get_environment("X")+"/controls/cases/"
	for key in ["home","hideUI","showUI"]:
		var d=JSON.parse_string(FileAccess.get_file_as_string(loc+key+".json"))
		hud.sync(d)
		for j in 4: await process_frame
		hud.sync(d)
		var btn: Button=hud.restore if key=="hideUI" else hud.local_buttons.hideUI
		print(key," restore ",hud.restore.visible," chrome ",hud.chrome.visible," ",btn.get_global_rect())
		acts.clear()
		for press in [true,false]:
			var ev=InputEventMouseButton.new()
			ev.button_index=MOUSE_BUTTON_LEFT
			ev.button_mask=1 if press else 0
			ev.pressed=press
			ev.position=btn.get_global_rect().get_center()
			root.push_input(ev,true)
		print(acts)
		await process_frame
	quit(0)

