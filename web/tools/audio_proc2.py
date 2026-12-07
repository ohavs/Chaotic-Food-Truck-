# Usage: python3 -I web/tools/audio_proc2.py <dir with the downloaded recordings> <out dir>   (s31; sources: CREDITS.md)
# Same pipeline as audio_proc.py: trim + mono + loudness-normalised MP3s, loops crossfaded with P s wrap padding;
# a few sounds are cut from longer recordings at their loudest stretch (paper rustle, radio tuning). Radio songs go
# to <out>/radio/ (mono 64 kb/s, streamed by an <audio> element).
import subprocess, sys, json, numpy as np
RAW, OUT = sys.argv[1], sys.argv[2]
SR, P = 44100, 0.3
def load(f, a=None, b=None):
    cmd = ['ffmpeg', '-v', 'error', '-i', f'{RAW}/{f}', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-']
    x = np.frombuffer(subprocess.run(cmd, capture_output=True, check=True).stdout, np.float32).copy()
    if a is not None: x = x[int(a * SR):int(b * SR) if b else None]
    return x
def trim(x, th=0.01):
    i = np.where(np.abs(x) > th * np.abs(x).max())[0]
    x = x[max(0, i[0] - 400): i[-1] + 2000]
    n = min(len(x) // 3, 1500); x[-n:] *= np.linspace(1, 0, n); x[:200] *= np.linspace(0, 1, 200)
    return x
def loudest(x, secs):
    """The stretch of `secs` seconds with the most energy (for cutting one rustle out of a long recording)."""
    n = int(secs * SR); e = np.convolve(x * x, np.ones(n), 'valid'); i = int(np.argmax(e))
    y = x[i:i + n].copy(); f = min(n // 4, 2000); y[:f] *= np.linspace(0, 1, f); y[-f:] *= np.linspace(1, 0, f)
    return y
def save(name, x, lufs, br='96k', out=OUT):
    tmp = f'{out}/{name}.f32'
    x.astype(np.float32).tofile(tmp)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', tmp,
                    '-af', f'loudnorm=I={lufs}:TP=-1.5:LRA=11', '-ar', str(SR), '-b:a', br, f'{out}/{name}.mp3'], check=True)
    subprocess.run(['rm', tmp])
def loop(x, xf):
    n = int(xf * SR); body = x[:-n].copy(); t = np.linspace(0, 1, n)
    body[:n] = body[:n] * np.sqrt(t) + x[-n:] * np.sqrt(1 - t)  # the end fades into the start
    p = int(P * SR)
    return np.concatenate([body[-p:], body, body[:p]]), len(body) / SR

one = {  # name: (file, start, end, lufs)
  # the restroom
  'fart1': ('fart1.ogg', 0, None, -18), 'fart2': ('fart2.ogg', 0, None, -18), 'fart3': ('fart3.ogg', 0, None, -18),
  'fart4': ('fart5.ogg', 0, None, -18), 'fart5': ('fart6.ogg', 0, None, -18), 'fartlong': ('superfart.ogg', 0, None, -18),
  'fartwet': ('diarrhea.ogg', 0, None, -18), 'plop1': ('poo.ogg', 0, None, -19), 'plop2': ('poo2.ogg', 0, None, -19),
  'strain1': ('hoooagh.ogg', 0, None, -20), 'strain2': ('hoooagh2.ogg', 0, None, -20),
  'pee': ('liquid_pour1.ogg', 0, None, -21), 'creak': ('doorcreaky.ogg', 0, 1.8, -21), 'flies': ('fly_buzz.ogg', 0, None, -24),
  # people
  **{f'mumble{i}': (f'muffspeech{i}.ogg', 0, None, -19) for i in range(1, 10)},
  'scream1': ('malescream_1.ogg', 0, None, -18), 'scream2': ('femalescream_1.ogg', 0, None, -18),
  'deathgasp': ('male_deathgasp_1.ogg', 0, None, -18), 'bullethit': ('bullet_meat1.ogg', 0, None, -19),
  'laugh1': ('manlaugh1.ogg', 0, None, -19), 'laugh2': ('womanlaugh.ogg', 0, None, -19),
  'cough1': ('male_cough1.ogg', 0, None, -19), 'cough2': ('male_cough2.ogg', 0, None, -19), 'cough3': ('female_cough1.ogg', 0, None, -19),
  'eat': ('eatfood.ogg', 0, None, -20), 'burp': ('burp.ogg', 0, None, -19), 'gulp': ('gulp.ogg', 0, None, -20),
  # the kitchen
  'burn': ('crunchy_sizzle.ogg', 0, None, -19), 'ignite': ('flameswoosh.ogg', 0, None, -18), 'extinguish': ('extinguish.ogg', 0, None, -18),
  'alarm': ('fire_alarm1.ogg', 0, None, -21), 'sprinkler': ('shower_mid1.ogg', 0, 2.6, -18), 'lighter': ('lighter1.ogg', 0, None, -20),
  'mop': ('slosh.ogg', 0, None, -21), 'fanfare': ('tada_fanfare.ogg', 0, None, -17), 'badge': ('claw_machine_success.ogg', 0, None, -18),
  # staff meal, range, rowdies
  'whoosh1': ('swoosh1.ogg', 0, None, -21), 'whoosh2': ('swoosh3.ogg', 0, None, -21),
  'splat1': ('Slimy_Splat_1.ogg', 0, None, -18), 'splat2': ('Slimy_Splat_2_Short.ogg', 0, None, -18),
  'slip': ('slip.ogg', 0, None, -18), 'kick': ('hit_kick.ogg', 0, None, -19), 'horn': ('carhorn.ogg', 0, None, -16),
  'whistle': ('police_whistle1.ogg', 0, None, -19), 'shake': ('graffitishake.ogg', 0, None, -21), 'spraycan': ('graffitispray3.ogg', 0, None, -20),
  'truckcreak': ('creak1.ogg', 0, None, -20), 'glass': ('glass_break1.ogg', 0, None, -19), 'tin': ('Metal_Hit_Light_1.ogg', 0, 0.9, -20),
  'cardboard': ('cardboard_drop.ogg', 0, None, -20), 'woodhit': ('Wood_Hit_1.ogg', 0, None, -19), 'bang': ('Door_Metal_Knock_1.ogg', 0, None, -18),
  'respawn': ('respawn.ogg', 0, None, -19),
}
for k, (f, a, b, l) in one.items(): save(k, trim(load(f, a, b)), l)
x = load('batcheer.ogg', 0, 6.5); n = int(1.8 * SR); x[-n:] *= np.linspace(1, 0, n); save('cheer', trim(x), -19)
save('paper', loudest(load('paper.mp3'), 0.9), -21)
save('static', loudest(load('tuning-radio.mp3'), 1.4), -23)
lens = {}
y, L = loop(load('crowd.mp3', 20, 46), 2.0); save('crowd', y, -23); lens['crowd'] = round(L, 4)
print(json.dumps(lens))
