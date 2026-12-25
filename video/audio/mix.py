"""Mix narration, music and effects to the picture.

    python3 video/audio/mix.py events.json out.wav [music.oga]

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
    cmd = ["ffmpeg", "-v", "error", "-i", str(path), *(["-af", ",".join(filters)] if filters else []), "-ac", "2", "-ar", str(SR), "-f", "f32le", "-"]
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
    y = np.fft.irfft(np.fft.rfft(np.pad(x, (len(k) // 2, len(k) // 2), mode="edge"), size * 2) * np.fft.rfft(k, size * 2))
    return y[len(k) - 1:len(k) - 1 + len(x)]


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
SOUNDS = {
    "stamp": (stamp, 0.004), "paper": cut("page", 0.02, level=0.34, lead=0.03), "pen": cut("pen", 0, 0.95, level=0.16), "tick": cut("tick", level=0.22, lead=0.01),
    "click": cut("click", 0.03, level=0.42, lead=0.02), "key": cut("key-press", 0.06, 0.2, level=0.16), "whoosh": cut("whoosh", 0.03, level=0.24, lead=0.1), "pop": cut("pop", 0.09, 0.3, level=0.2),
    "ping": cut("ping", 0.3, level=0.16), "chime": cut("chime", 0.38, level=0.2), "impact": cut("impact-bass-1", 0.02, 1.7, 0.03, 0.4, "lowpass=f=240"),
}
effects, hits = np.zeros((N, 2)), []
for e in events:
    if e["type"] != "sfx":
        continue
    name, gain = e["label"].split()
    sound, lead = SOUNDS[name]
    put(effects, sound, e["t"] - lead, float(gain))
    if name == "stamp":
        hits.append(e["t"])

# ---- the narration, each line at the same loudness
voice, talk = np.zeros((N, 2)), np.zeros(N)
for line in timing["lines"]:
    a = load(HERE / "vo" / f"{line['id']}.wav", "highpass=f=75", "equalizer=f=220:t=q:w=1:g=-1.5", "equalizer=f=3800:t=q:w=1.2:g=2", "acompressor=threshold=-22dB:ratio=2.4:attack=8:release=140")
    loud = np.sqrt((a[np.abs(a[:, 0]) > 0.012] ** 2).mean())
    put(voice, a / loud * db(-19.5), line["start"])
    talk[int((line["start"] - 0.12) * SR):int((line["end"] + 0.1) * SR)] = 1

# ---- the music: its first lift falls on the logo, its second on the close
mix = voice + effects
if len(sys.argv) > 3:
    cues = {e["label"]: e["t"] for e in events if e["type"] == "cut"}
    song = load(sys.argv[3])
    first, second, bar = 16.3, 80.07, 60 / 110 * 4
    one, two = cues["s5"] + 0.1 - first, cues["s15"] + 0.2 - second       # where the song starts for each half
    want = two
    two = one + round((two - one) / bar) * bar                             # whole bars, so the beat never stumbles
    join = round((cues["s11"] - one) / bar) * bar + one                    # change over on a bar line
    bed, half = np.zeros((N, 2)), int(0.6 * SR)
    a = song[int(max(0, -one) * SR):int((join - one + 0.6) * SR)].copy()
    a[-half:] *= np.cos(np.linspace(0, np.pi / 2, half))[:, None]
    if one > 0:
        a[:SR * 2] *= np.linspace(0, 1, SR * 2)[:, None]
    put(bed, a, max(0, one))
    b = song[int((join - two) * SR):int((timing["duration"] - two) * SR)].copy()
    b[:half] *= np.sin(np.linspace(0, np.pi / 2, half))[:, None]
    put(bed, b, join)
    print(f"music in at {one:.2f} s, changes over at {join:.2f} s, skips {(one - two) / bar:.0f} bars; the close lift is {two - want:+.2f} s from the cut")
    # a low held note before the song comes in
    tt = np.arange(int(max(one, 0) * SR) + 3 * SR) / SR
    low = sum(np.sin(2 * np.pi * f * tt + p) * g for f, p, g in ((55, 0, 1), (55.3, 1, 0.8), (110, 2, 0.35), (164.8, 0.4, 0.10)))
    env = np.minimum(1, tt / 2.5) * np.minimum(1, (tt[-1] - tt) / 3)
    put(bed, (low * env)[:, None] * np.ones(2) * 0.03, 0)
    calm = np.full(N, 1.0)
    for start, end, gain in ((cues["s4"], cues["s5"], -2), (cues["s5"], cues["s5"] + 2.2, 1.5), (cues["s9"], cues["s10"], -3), (cues["s15"], timing["duration"], 1.0)):
        calm[int(start * SR):int(end * SR)] = db(gain)
    duck = 1 - (1 - db(-12)) * fast(talk, np.hanning(int(0.34 * SR)) / np.hanning(int(0.34 * SR)).sum())
    dip = np.ones(N)
    for h in hits:                                                          # a breath under every stamp
        dip[int((h - 0.06) * SR):int((h + 0.16) * SR)] = db(-4)
    ride = fast(calm, np.hanning(SR) / np.hanning(SR).sum()) * duck * fast(dip, np.hanning(2400) / np.hanning(2400).sum())
    ref = np.sqrt((song[30 * SR:70 * SR] ** 2).mean())
    bed *= (ride / ref * db(-22.0))[:, None]
    tail = int(1.4 * SR)
    bed[-tail:] *= np.cos(np.linspace(0, np.pi / 2, tail))[:, None] ** 1.5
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
    on = talk > 0
    level = lambda a: 20 * np.log10(np.sqrt((a[on] ** 2).mean()))
    print(f"while someone speaks, the voice is {level(voice) - level(bed):.1f} dB over the music")
