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
	var fixture:=OS.get_cmdline_user_args()
	if fixture.is_empty():
		push_error("Expected fixture from native/gameplay/check.py --hud-fixture")
		quit(2)
		return
	var snapshots=JSON.parse_string(FileAccess.get_file_as_string(fixture[0]))
	var failed:=false
	for key in ["home","hideUI","showUI"]:
		var d=snapshots.pop_front()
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
		await process_frame
		var expected:="showUI" if key=="hideUI" else "hideUI"
		if not btn.is_visible_in_tree() or not acts.any(func(event): return event.get("id","")==expected and event.type=="click"):
			failed=true
			push_error("No click for "+expected)
	print("HUD input ", "FAIL" if failed else "PASS")
	quit(1 if failed else 0)

