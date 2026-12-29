"""Prepare the game's single mono action bank. Only needed when editing sounds.

Pass a directory containing the CC0 previews listed in foley_sources.json,
named <Freesound ID>.mp3. Requires ffmpeg with libmp3lame, numpy and scipy.
The normal offline build uses the checked-in result and needs none of these.
"""
from functools import lru_cache
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys

import numpy as np
from scipy import signal

ROOT = Path(__file__).resolve().parents[1]
RATE = 24000
MS = RATE // 1000
BANK = ROOT / 'assets/action-r30.mp3'


def arrange(take, layer):
    # All edit marks are in milliseconds on the gapless, decoded originals.
    # Single hits and grip transients. Group names are random-without-repeat pools.
    take('blade', 853257, (22, 259))
    take('slice', 637641, (13, 294), (499, 771), (1010, 1290))
    take('pull', 637641, (11400, 11710), (11934, 12249))
    take('grip', 460827, (528, 664), (1090, 1255), (1811, 1972))
    take('pincer', 475424, (369, 692), (1917, 2248))
    take('tweezer', 459590, (118, 226), (1333, 1440), (1724, 1824))
    take('weight', 276600, (189, 495))
    take('mallet', 416890, (45, 318))
    take('smack', 417994, (270, 596))
    take('arcs', 396240, (143, 450), (487, 795))
    take('coil', 881280, (214, 529))
    take('shot', 371440, (0, 505))
    take('rack', 233320, (37, 271))
    take('wrap', 718668, (241, 701), (2638, 3043))
    take('strip', 800275, (28, 230), (551, 782))
    take('cool', 404927, (2430, 2930), (3532, 4020))
    take('pop', 458424, (1243, 1485), (2332, 2566), (3551, 3774))
    take('jet', 707338, (115, 403))
    take('band', 387975, (1260, 1615), (3438, 3793), (5579, 5934))
    take('tape', 747203, (1250, 1650), (1725, 2125))
    take('stick', 747203, (91, 282), (1076, 1267), (5142, 5334))
    take('paint', 754324, (520, 733), (3002, 3253), (4056, 4309))
    take('rod', 534111, (0, 228))
    take('swing', 427979, (205, 466), (1272, 1511))
    take('cleave', 839155, (11, 265))
    take('chop', 839124, (79, 325))
    take('whip', 615761, (13, 510))
    take('cord', 708114, (1780, 2163), (2300, 2680))
    take('tug', 624485, (340, 698), (1920, 2270))
    take('thread', 591526, (8, 164), (1851, 1989))
    take('clamp', 740444, (242, 464))
    take('unclip', 478608, (0, 164))
    take('erase', 119143, (418, 723), (960, 1266), (1430, 1738))
    # Deliberately keep the softer cloth friction below the hiss of fine strands.
    take('fabric', 718668, (250, 532), (862, 1199), low=2150)
    take('rip', 507756, (45, 354), low=2100)
    take('hair', 754324, (840, 1006), (3445, 3630), high=3800)
    take('snip', 822430, (0, 181), high=2750)
    # Dwell segments. A cyclic splice removes any discontinuity at loop wrap.
    take('drill', 871631, (391, 1814), cross=135)
    take('drillOff', 505826, (5782, 6234))
    take('click', 707260, (16, 203))
    take('burn', 490166, (2090, 4007), cross=150)
    take('valve', 453408, (3802, 4029))
    take('start', 431742, (72, 519))
    take('saw', 431742, (5020, 7200), cross=164)
    take('coast', 431742, (13015, 13793))
    take('ink', 221589, (320, 1340), cross=97)
    take('flow', 723209, (1114, 3726), cross=190)
    take('tip', 700151, (8, 369))
    take('drop', 880504, (0, 181))
    # Give a completed separation a transient, fibrous body and a shorter, damp tail.
    # Bake the layers together to keep the live voice count low on phones.
    layer('break', (388020, 183, 421, 0, .86), (637641, 3181, 3585, 30, .9),
          (495117, 6, 439, 83, .86), (417994, 329, 637, 26, .49))
    layer('break', (862075, 514, 785, 0, .9), (637641, 3635, 3974, 36, .74),
          (521958, 661, 1161, 58, .99), (802616, 17720, 17987, 150, .28))
    layer('snap', (862075, 526, 766, 0, .72), (637641, 1041, 1296, 18, .86))
    layer('snap', (388020, 189, 361, 0, .75), (515620, 0, 251, 26, .65))
    layer('soft', (637641, 11327, 11690, 0, .78), (495117, 7, 409, 68, .73))
    layer('soft', (637641, 471, 768, 0, .8), (802616, 7830, 8183, 56, .67))
    # Leave the quiet breath and room decay inside each region. Do not
    # gate on the voiced peak or trim these at the first zero crossing.
    take('hurt', 'flinch', (0, 550), (625, 1175), (1250, 1800),
         (1875, 2425), high=98, low=8700)


def level(x):
    # Match a short loud window rather than the entire file including the decay.
    power = np.cumsum(np.r_[0., x*x])
    n = min(MS*45, len(x))
    loud = np.sqrt(np.max(power[n:]-power[:-n]) / n)
    return x * min(.185 / loud, .84 / np.max(np.abs(x)))


def build(directory):
    catalog = json.loads(Path(__file__).with_name('foley_sources.json').read_text('utf-8'))
    segments = {}
    chunks = [np.zeros(MS * 96)]
    pos = 96
    used = set()

    @lru_cache(maxsize=4)
    def read(number):
        if number == 'flinch':
            from scipy.io import wavfile
            hz, pcm = wavfile.read(Path(__file__).with_name('flinch.wav'))
            if hz != RATE or pcm.ndim != 1 or pcm.dtype != np.int16:
                raise ValueError('Expected mono 24 kHz PCM16 reaction takes')
            # Print 2x speed into the bank, preserving the performer's pitch.
            # Each take is processed separately so tempo drift cannot eat the
            # next attack. Keep the 75 ms guard between retimed takes.
            source = pcm.astype('<f4') / 32768
            samples = np.zeros(MS * 2500, dtype=np.float64)
            for i in range(4):
                start = MS * i * 1250
                data = subprocess.check_output([
                    'ffmpeg', '-nostdin', '-v', 'error', '-f', 'f32le', '-ac', '1',
                    '-ar', str(RATE), '-i', '-', '-af', 'atempo=2,apad=pad_dur=0.1',
                    '-f', 'f32le', '-'], input=source[start:start+MS*1250].tobytes())
                dst = MS * i * 625
                samples[dst:dst+MS*550] = np.frombuffer(data, '<f4', MS*550)
            return samples
        used.add(str(number))
        path = directory / f'{number}.mp3'
        if sha256(path.read_bytes()).hexdigest() != catalog[str(number)]['sha256']:
            raise ValueError(f'Source has changed: {path}')
        data = subprocess.check_output(['ffmpeg', '-nostdin', '-v', 'error', '-i', str(path),
                                        '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'])
        return np.frombuffer(data, '<f4')

    def cut(number, a, b, high=65, low=None):
        x = read(number)[a*MS:b*MS]
        if len(x) != (b-a)*MS:
            raise ValueError((number, a, b))
        x = signal.sosfilt(signal.butter(2, high, 'highpass', fs=RATE, output='sos'), x)
        if low:
            x = signal.sosfilt(signal.butter(3, low, 'lowpass', fs=RATE, output='sos'), x)
        return x

    def add(name, x, cross=0):
        nonlocal pos
        if cross:
            n = cross * MS
            phase = np.linspace(0, np.pi/2, n)
            x[-n:] = x[-n:]*np.cos(phase) + x[:n]*np.sin(phase)
            x = x[n:]
        else:
            x[:MS*2] *= np.linspace(0, 1, MS*2)
            x[-MS*29:] *= np.linspace(1, 0, MS*29)**2
        length = len(x)//MS
        segments.setdefault(name, []).append([pos, length])
        chunks.extend([level(x), np.zeros(60*MS)])
        pos += length+60

    def take(name, number, *regions, high=65, low=None, cross=0):
        for a, b in regions:
            add(name, cut(number, a, b, high, low), cross)

    def layer(name, *parts):
        x = np.zeros(MS * max(offset+b-a for _, a, b, offset, _ in parts))
        for number, a, b, offset, gain in parts:
            y = level(cut(number, a, b))
            y[:MS*2] *= np.linspace(0, 1, MS*2)
            y[-MS*25:] *= np.linspace(1, 0, MS*25)
            x[offset*MS:(offset+b-a)*MS] += y*gain
        add(name, x)

    arrange(take, layer)
    if used != set(catalog):
        raise ValueError('Unused sources', set(catalog)-used)
    subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-f', 'f32le',
                    '-ac', '1', '-ar', str(RATE), '-i', '-', '-map_metadata', '-1',
                    '-c:a', 'libmp3lame', '-b:a', '80k', str(BANK)], check=True,
                   input=np.concatenate(chunks).astype('<f4').tobytes())
    key = sha256(BANK.read_bytes()).hexdigest()[:12]
    url = 'assets/' + BANK.name + '?v=' + key
    js = ["'use strict'", '// Generated by tools/action_foley.py. Offsets and lengths in milliseconds.',
          f"const actionBank={{url:'{url}',ms:{pos},takes:{{"]
    for name, coords in segments.items():
        js.append(f' {name}:' + json.dumps(coords, separators=(',', ':')) + ',')
    js.append('}}')
    (ROOT / 'cue-bank.js').write_text('\n'.join(js)+'\n', encoding='utf-8')
    notice = ['UNDYING / ACTION SOUND CREDITS', '',
              'Character reactions - original nonverbal effects generated with OpenAI Sound.',
              'One performance, edited into four soft reactions at 2x tempo, original pitch (tools/flinch.wav).', '',
              'Tool and contact recordings from Freesound - CC0 1.0 Universal.',
              'https://creativecommons.org/publicdomain/zero/1.0/',
              'Edits include excerpting, EQ, fades, layering, looping and mono encoding.', '']
    for num, row in catalog.items():
        notice.append(f"{row['title']} - {row['username']}  https://freesound.org/s/{num}/")
    (ROOT / 'ACTION-SOUNDS.txt').write_text('\n'.join(notice)+'\n', encoding='utf-8')
    print(len(segments), 'groups,', sum(map(len, segments.values())), 'regions,',
          pos, 'ms,', BANK.stat().st_size, 'bytes')


if __name__ == '__main__':
    build(Path(sys.argv[1]))

