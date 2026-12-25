"""Mix narration, music and effects to the picture.

    python3 video/audio/mix.py events.json out.wav [music]

The narration places come from timing.js, the effects from the events the film writes when it renders,
so the sound always follows the picture. Ends at about -14 LUFS with true peaks under -1 dB.
"""
import json, re, subprocess, sys, wave
from pathlib import Path
import numpy as np

HERE = Path(__file__).resolve().parent
SR = 48000
rng = np.random.default_rng(3)
timing = json.loads((HERE.parent / "timing.js").read_text().split("=", 1)[1].rstrip().rstrip(";"))
events = json.loads(Path(sys.argv[1]).read_text())
events = events if isinstance(events, list) else events["events"]
N = int(timing["duration"] * SR)
db = lambda g: 10 ** (g / 20)


def load(path, *filters):
    cmd = ["ffmpeg", "-v", "error", "-i", str(path), "-t", str(timing["duration"]), *(["-af", ",".join(filters)] if filters else []), "-ac", "2", "-ar", str(SR), "-f", "f32le", "-"]
    return np.frombuffer(subprocess.run(cmd, capture_output=True, check=True).stdout, np.float32).reshape(-1, 2).copy()


def lufs(audio):
    run = subprocess.run(["ffmpeg", "-hide_banner", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-", "-af", "ebur128=peak=true", "-f", "null", "-"], input=audio.astype(np.float32).tobytes(), capture_output=True)
    text = run.stderr.decode()
    return float(re.findall(r"I:\s+(-?[\d.]+) LUFS", text)[-1]), float(re.findall(r"Peak:\s+(-?[\d.]+|-inf) dBFS", text)[-1])


def put(bus, sound, at, gain=0.0, pan=0.0):
    i = int(at * SR)
    if i < 0:
        sound, i = sound[-i:], 0
    n = min(len(sound), len(bus) - i)
    if n > 0:
        bus[i:i + n] += sound[:n] * db(gain) * np.array([min(1, 1 - pan), min(1, 1 + pan)])


def smooth(x, seconds):
    k = np.hanning(int(seconds * SR) | 1)
    pad = len(k) // 2
    return np.convolve(np.pad(x, pad, mode="edge"), k / k.sum(), "valid") if len(x) < SR else fast(x, k / k.sum())


def fast(x, k):
    n = len(x) + len(k) - 1
    size = 1 << (n - 1).bit_length()
    y = np.fft.irfft(np.fft.rfft(np.pad(x, (len(k) // 2, len(k) // 2), mode="edge"), size) * np.fft.rfft(k, size))
    return y[len(k) - 1:len(k) - 1 + len(x)].astype(np.float32)


# ---- the effects, one sound per name; "lead" is the part before the moment it belongs to
def cut(name, start=0.0, end=None, lead=0.0, level=0.5, *filters):
    a = load(HERE / "sfx" / f"{name}.mp3", *filters)[int(start * SR):int(end * SR) if end else None]
    fade = min(len(a), 900)
    a[-fade:] *= np.linspace(1, 0, fade)[:, None]
    return a / np.abs(a).max() * level, lead


t = np.arange(int(0.42 * SR)) / SR
body = np.sin(2 * np.pi * (58 * t + 34 * 0.045 * (1 - np.exp(-t / 0.045)))) * np.exp(-t / 0.085)      # the desk under the stamp
stamp = np.zeros((len(t), 2))
stamp += body[:, None] * 0.62
for (part, _), start in ((cut("stamp", 1.108, 1.33, level=0.42), 0), (cut("thump", 0.148, 0.5, level=0.5), 0)):
    stamp[:len(part)] += part[:len(stamp)]
hush = np.concatenate([np.linspace(0, 1, int(0.1 * SR)) ** 2, np.linspace(1, 0, int(0.03 * SR))])
tr = np.arange(int(1.5 * SR)) / (1.5 * SR)                              # air that swells into the last cut
rise = np.stack([fast(rng.standard_normal(len(tr)), np.hanning(48) / 24) for _ in range(2)], 1) * (tr ** 2.4 * np.minimum(1, (1 - tr) * 40))[:, None]
rise *= 0.2 / np.abs(rise).max()
SOUNDS = {
    "stamp": (stamp, 0.004), "paper": cut("page", 0.02, level=0.34, lead=0.03), "pen": cut("pen", 0, 0.95, level=0.16), "tick": cut("tick", level=0.22, lead=0.01),
    "click": cut("click", 0.03, level=0.42, lead=0.02), "key": cut("key-press", 0.06, 0.2, level=0.16), "whoosh": cut("whoosh", 0.03, level=0.24, lead=0.1), "pop": cut("pop", 0.09, 0.3, level=0.2),
    "ping": cut("ping", 0.3, level=0.16), "chime": cut("chime", 0.38, level=0.2), "thud": (body[:, None] * np.ones(2) * 0.45, 0.004), "riser": (rise, 0.0),
    "impact": cut("impact-bass-1", 0.02, 1.7, 0.03, 0.22, "lowpass=f=240"),
}
effects, hits = np.zeros((N, 2), np.float32), []          # single precision: the whole film is in memory several times
for e in events:
    if e["type"] != "sfx":
        continue
    name, gain = e["label"].split()
    sound, lead = SOUNDS[name]
    put(effects, sound, e["t"] - lead, float(gain))
    if name == "stamp":
        hits.append(e["t"])

# ---- the narration, each line at the same loudness
voice, talk = np.zeros((N, 2), np.float32), np.zeros(N, np.float32)
for line in timing["lines"]:
    if not (HERE / "vo" / f"{line['id']}.wav").exists():
        print("no voice for", line["id"]); continue
    a = load(HERE / "vo" / f"{line['id']}.wav", "highpass=f=75", "equalizer=f=220:t=q:w=1:g=-1.5", "equalizer=f=3800:t=q:w=1.2:g=2", "acompressor=threshold=-22dB:ratio=2.4:attack=8:release=140")
    loud = np.sqrt((a[np.abs(a[:, 0]) > 0.012] ** 2).mean())
    put(voice, a / loud * db(-19.5), line["start"])
    talk[int((line["start"] - 0.12) * SR):int((line["end"] + 0.1) * SR)] = 1

# ---- the music: one song under the whole film, held back until the name appears, never lower than audible
UNDER, DUCK = 8.5, 6.0          # loudness units the music sits below the voice, and how much it drops when someone speaks
mix, on = voice + effects, talk > 0
if len(sys.argv) > 3:
    cues = {e["label"]: e["t"] for e in events if e["type"] == "cut"}
    ease = lambda x, seconds: fast(x, np.hanning(int(seconds * SR) | 1) / np.hanning(int(seconds * SR) | 1).sum())

    def fit(*filters):
        a = load(sys.argv[3], *filters)[:N]
        return np.pad(a, ((0, N - len(a)), (0, 0)))

    opening = int((cues["s6"] + 0.4) * SR)                                      # the hit on the logo
    talking = talk.copy()
    edges = np.flatnonzero(np.diff(talking))
    for end, start in zip(edges[1::2], edges[2::2]):                             # short breaths stay ducked
        if start - end < 0.5 * SR:
            talking[end:start + 1] = 1
    talking = ease(talking, 0.3)
    full = fit()
    full += (fit("equalizer=f=2000:t=o:w=2:g=-4") - full) * talking[:, None]      # room for consonants
    held = ease((np.arange(N) < opening).astype(np.float32), 0.05)
    full += (fit("lowpass=f=1800:p=1", "volume=2dB") - full) * held[:, None]
    ride = 1 - (1 - db(-DUCK)) * talking
    ride[opening - int(0.36 * SR):opening] *= db(-26)                             # a held breath before the name
    bed = full * ease(ride, 0.04)[:, None]
    bed[:SR // 2] *= np.linspace(0, 1, SR // 2)[:, None]
    bed[-3 * SR:] *= np.cos(np.linspace(0, np.pi / 2, 3 * SR))[:, None]
    bed *= db(lufs(voice[on])[0] - UNDER - lufs(bed[on])[0])
    mix = mix + bed

# ---- level: up to -14 LUFS, with a look-ahead limiter keeping the peaks down
gain = 0.0
for _ in range(4):
    x = mix * db(gain)
    peak = np.abs(x).max(1)
    need = np.minimum(1, db(-2.4) / np.maximum(peak, 1e-9))
    w = 240
    held = need.copy()
    for shift in (1, 2, 4, 8, 16, 32, 64, 113):                             # running minimum over +-w samples
        held = np.minimum(held, np.minimum(np.roll(held, shift), np.roll(held, -shift)))
    out = x * fast(held, np.hanning(w * 2 + 1) / np.hanning(w * 2 + 1).sum())[:, None]
    loud, true = lufs(out)
    if abs(loud + 14) < 0.15:
        break
    gain += -14 - loud
with wave.open(sys.argv[2], "wb") as f:
    f.setnchannels(2); f.setsampwidth(2); f.setframerate(SR)
    f.writeframes((np.clip(out, -1, 1) * 32767).astype("<i2").tobytes())
print(f"{sys.argv[2]}: {loud:.1f} LUFS, true peak {true:.1f} dBTP, {len(hits)} stamps")
if len(sys.argv) > 3:
    said, under, alone = lufs(voice[on])[0] + gain, lufs(bed[on])[0] + gain, lufs(bed[~on])[0] + gain
    print(f"voice {said:.1f} LUFS, music under it {under:.1f} LUFS ({said - under:.1f} below), music alone {alone:.1f} LUFS")
