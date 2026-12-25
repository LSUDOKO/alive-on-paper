"""Build the film's timing table from the narration files.

    python3 video/timing.py          reads audio/vo/<id>.wav, writes timing.js and out/captions.srt

Each line gets its start and end, and each word its moment, so the pictures land on the words.
Word moments come from Whisper (whisper-ctranslate2). Without it, or for a word it misheard, they
are spread over the line by length. To use a recorded human voice, replace the wav files, keep
their names, and run this again.
"""
import difflib, json, re, shutil, subprocess, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
VO, CACHE = HERE / "audio" / "vo", HERE / "out" / "words"
# Seconds of picture after the last line. The picture before each line is its "air" in script.json.
TAIL = 5.5


def tokens(text):
    return [w for w in (re.sub(r"[^a-z0-9]", "", w.lower()) for w in text.split()) if w]


def seconds(wav):
    return float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(wav)], capture_output=True, text=True, check=True).stdout)


def cached(wav):
    """Whisper's words for this version of the file."""
    return CACHE / f"{wav.stem}-{int(wav.stat().st_mtime)}.json"


def listen(wavs):
    """Transcribe every new line in one Whisper run."""
    new = [w for w in wavs if w.exists() and not cached(w).exists()]
    if new and shutil.which("whisper-ctranslate2"):
        CACHE.mkdir(parents=True, exist_ok=True)
        subprocess.run(["whisper-ctranslate2", *map(str, new), "--model", "small", "--language", "en", "--output_format", "json", "--word_timestamps", "True", "--output_dir", str(CACHE)], check=True, capture_output=True)
        for wav in new:
            (CACHE / f"{wav.stem}.json").rename(cached(wav))


def heard(wav):
    return [w for s in json.loads(cached(wav).read_text())["segments"] for w in s.get("words", [])] if cached(wav).exists() else []


def words(text, wav, length):
    said = text.split()
    share, total = 0.0, sum(len(w) + 1 for w in said)
    times = []
    for w in said:
        times.append(length * 0.97 * share / total)
        share += len(w) + 1
    got = heard(wav) if wav.exists() else []
    if got:
        a, b = [re.sub(r"[^a-z0-9]", "", w.lower()) for w in said], [re.sub(r"[^a-z0-9]", "", w["word"].lower()) for w in got]
        known = {i + k: got[j + k]["start"] for i, j, n in difflib.SequenceMatcher(None, a, b, False).get_matching_blocks() for k in range(n)}
        for i in range(len(said)):
            if i in known:
                times[i] = known[i]
            elif known:      # between two words that were heard
                before, after = max((k for k in known if k < i), default=None), min((k for k in known if k > i), default=None)
                lo, hi = (known[before], before) if before is not None else (0, -1), (known[after], after) if after is not None else (length, len(said))
                times[i] = lo[0] + (hi[0] - lo[0]) * (i - lo[1]) / (hi[1] - lo[1])
    return [[w, round(t, 3)] for w, t in zip(said, times)]


def stamp(t):
    return f"{int(t // 3600):02}:{int(t // 60 % 60):02}:{int(t % 60):02},{int(round(t % 1 * 1000)) % 1000:03}"


now, lines, script = 0.0, [], json.loads((HERE / "script.json").read_text())
listen([VO / f"{line['id']}.wav" for line in script])
for line in script:
    wav = VO / f"{line['id']}.wav"
    real = wav.exists() and wav.stat().st_size > 1000
    length = seconds(wav) if real else len(line["text"].split()) / 2.7
    now += line["air"]
    lines.append({"id": line["id"], "start": round(now, 3), "end": round(now + length, 3), "text": line["text"], "words": [[w, round(now + t, 3)] for w, t in words(line["text"], wav if real else Path("/none"), length)]})
    now += length
table = {"duration": round(now + TAIL, 2), "lines": lines}
(HERE / "timing.js").write_text("// Written by timing.py from the narration files. Seconds.\nwindow.TIMING = " + json.dumps(table, indent=1) + ";\n")
(HERE / "out").mkdir(exist_ok=True)
(HERE / "out" / "captions.srt").write_text("\n".join(f"{i}\n{stamp(l['start'])} --> {stamp(l['end'])}\n{l['text']}\n" for i, l in enumerate(lines, 1)))
for l in lines:
    n = len(l["text"].split())
    print(f"{l['id']:12} {l['start']:7.2f} {l['end']:7.2f}  {l['end'] - l['start']:5.2f}s  {n / (l['end'] - l['start']):.2f} w/s")
print("film", table["duration"], "s")
