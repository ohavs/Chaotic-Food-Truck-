# Usage: python3 -I web/tools/audio_proc.py <dir with the downloaded recordings> <out dir>  (sources: public/assets/CREDITS.md)
# Trims / normalises the downloaded recordings into the game's mono MP3s; loops get a crossfaded seamless body
# with P seconds of wrap-around padding on both sides (the game loops between P and P + L).
import subprocess, sys, json, numpy as np
RAW, OUT = sys.argv[1], sys.argv[2]
SR, P = 44100, 0.3
def load(f, a=None, b=None):
    cmd = ['ffmpeg', '-v', 'error', '-i', f'{RAW}/{f}']
    if a is not None: cmd[3:3] = []
    cmd += ['-ac', '1', '-ar', str(SR), '-f', 'f32le', '-']
    x = np.frombuffer(subprocess.run(cmd, capture_output=True, check=True).stdout, np.float32).copy()
    if a is not None: x = x[int(a * SR):int(b * SR) if b else None]
    return x
def trim(x, th=0.01):
    i = np.where(np.abs(x) > th * np.abs(x).max())[0]
    x = x[max(0, i[0] - 400): i[-1] + 2000]
    n = min(len(x), 1500); x[-n:] *= np.linspace(1, 0, n); x[:200] *= np.linspace(0, 1, 200)
    return x
def save(name, x, lufs):
    tmp = f'{OUT}/{name}.f32'
    x.astype(np.float32).tofile(tmp)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', tmp,
                    '-af', f'loudnorm=I={lufs}:TP=-1.5:LRA=11', '-ar', str(SR), '-b:a', '96k', f'{OUT}/{name}.mp3'], check=True)
    subprocess.run(['rm', tmp])
def loop(x, xf):
    n = int(xf * SR); body = x[:-n].copy(); t = np.linspace(0, 1, n)
    body[:n] = body[:n] * np.sqrt(t) + x[-n:] * np.sqrt(1 - t)  # the end fades into the start
    p = int(P * SR)
    return np.concatenate([body[-p:], body, body[:p]]), len(body) / SR
lens = {}
one = {  # name: (file, start, end, lufs)
  'sizzle': ('sizzle.ogg', 0, 2.2, -20), 'fryin': ('fry_in.ogg', 0, 2.0, -20), 'basket': ('basket.ogg', 0, None, -20),
  'cash': ('cash.mp3', 0, None, -18), 'print': ('print.ogg', 0, None, -20), 'ding': ('dring.ogg', 0, 0.6, -19),
  'glug': ('glug.ogg', 0, None, -22), 'splash': ('splash.ogg', 0, None, -20), 'shutter': ('shutter.ogg', 0, None, -19),
  'thump': ('thump.ogg', 0, None, -20), 'coin': ('coin1.ogg', 0, None, -20), 'espresso': ('hotdrink.ogg', 0, None, -22),
  'gull1': ('gull3.ogg', 0, None, -20), 'gull2': ('gull4.ogg', 0, None, -20), 'gull3': ('gull5.ogg', 0, None, -20),
  'gull4': ('gull6.ogg', 0, None, -20), 'gull5': ('gull9.ogg', 0, None, -20), 'flock': ('flock1.ogg', 0, None, -21),
}
for k, (f, a, b, l) in one.items(): save(k, trim(load(f, a, b)), l)
loops = {'grill': ('sizzle.ogg', 1.6, 5.3, 0.5, -20), 'fryer': ('fry_loop.ogg', 0, None, 0.8, -21), 'sea': ('ocean.ogg', 0, None, 1.5, -22)}
for k, (f, a, b, xf, l) in loops.items():
    y, L = loop(load(f, a, b), xf); save(k, y, l); lens[k] = round(L, 4)
print(json.dumps(lens))
