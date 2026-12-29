extends Node

# One PCM bank, lazy slices shared by the active voices. Mixing and loop
# timing are handled by Godot's audio server on its own thread.
const RATE := 44100
const LIMIT := 16
var bank: PackedByteArray
var clips := {}
var idle: Array[AudioStreamPlayer] = []
var voices := {}
var envelope := {}

func _ready() -> void:
	bank = FileAccess.get_file_as_bytes("res://runtime/action.pcm.bin")
	for _n in LIMIT:
		var p := AudioStreamPlayer.new()
		add_child(p)
		p.finished.connect(_done.bind(p))
		idle.push_back(p)

func _clip(e: Dictionary) -> AudioStreamWAV:
	var key := Vector3i(int(e.at), int(e.ms), int(bool(e.loop)))
	if clips.has(key):
		return clips[key]
	var first := roundi(float(e.at)*RATE/1000.0)
	var last := mini(bank.size()>>1, first + roundi(float(e.ms)*RATE/1000.0))
	var wav := AudioStreamWAV.new()
	wav.format = AudioStreamWAV.FORMAT_16_BITS
	wav.mix_rate = RATE
	wav.stereo = false
	var data := bank.slice(2*first, 2*last)
	if e.loop:
		wav.loop_end = last-first
		wav.loop_mode = AudioStreamWAV.LOOP_FORWARD
	else:
		# Fade directly in the sample buffer so a long frame never makes
		# the end of a sound click or truncate the following clip.
		var count := mini(last-first, int((0.0455 if e.name=="hurt" else 0.014)*RATE))
		for j in count:
			var offset := data.size()-2-j*2
			data.encode_s16(offset, roundi(data.decode_s16(offset)*float(j)/count))
	wav.data = data
	clips[key] = wav
	return wav

func _done(p: AudioStreamPlayer) -> void:
	var id: int = p.get_meta("id",-1)
	if voices.get(id)!=p:
		return
	voices.erase(id)
	if envelope.has(id):
		envelope[id].kill()
		envelope.erase(id)
	p.stop()
	p.stream=null
	p.remove_meta("id")
	idle.push_back(p)

func _play(p: AudioStreamPlayer, id: int) -> void:
	if voices.get(id)==p and not p.get_meta("stopping",false):
		p.play()

func _release(id: int, p: AudioStreamPlayer, seconds: float) -> void:
	if envelope.has(id):
		envelope[id].kill()
		envelope.erase(id)
	p.set_meta("stopping",true)
	if seconds<=0 or not p.playing:
		_done(p)
		return
	var tw := create_tween()
	envelope[id] = tw
	tw.tween_property(p,"volume_db",-72.0,seconds)
	tw.tween_callback(_done.bind(p))

func cue(e: Dictionary) -> void:
	var id := int(e.id)
	var p: AudioStreamPlayer = voices.get(id)
	if e.type=="stop":
		if p:
			_release(id,p,float(e.get("fade",0.02)))
		return
	var volume := linear_to_db(clampf(float(e.gain)*0.93,0.0001,1.0))
	if e.type=="play":
		if bank.is_empty(): return
		if idle.is_empty():
			_done(voices[voices.keys()[0]])
		p=idle.pop_back()
		voices[id]=p
		p.set_meta("id",id)
		p.set_meta("stopping",false)
		p.stream=_clip(e)
		p.pitch_scale=clampf(float(e.pitch),0.25,4)
		p.volume_db=volume
		if e.loop:
			p.volume_db=-52.0
			var tw:=create_tween()
			envelope[id]=tw
			tw.tween_property(p,"volume_db",volume,0.065).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
		if float(e.delay)>0:
			get_tree().create_timer(float(e.delay)).timeout.connect(_play.bind(p,id))
		else:
			_play(p,id)
	elif e.type=="update" and p and not p.get_meta("stopping",false):
		p.pitch_scale=clampf(float(e.pitch),0.25,4)
		p.volume_db=volume

func silence() -> void:
	for p in voices.values():
		_done(p)

