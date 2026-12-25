# Speak each line of script.json with the local Chatterbox voice. One wav per line, so the
# film can be re-timed, and so a recorded human voice can replace any line later.
#
#   ~/.local/share/chatterbox/.venv/bin/python video/audio/voice.py            all missing lines
#   ~/.local/share/chatterbox/.venv/bin/python video/audio/voice.py 03-line    that line again
import json, subprocess, sys, pathlib, torch, soundfile as sf
from chatterbox.tts import ChatterboxTTS

# Lines whose first take was misheard or too quick: another seed, a looser guide, a slower tempo.
TAKES = {"04-stat": (23, 0.45, 1), "06-today": (11, 0.4, 0.92), "07-notice": (23, 0.4, 0.95), "08-window": (11, 0.4, 1), "14-real": (11, 0.4, 0.92), "15-close": (42, 0.5, 1)}

root = pathlib.Path(__file__).resolve().parent
lines = json.loads((root.parent / "script.json").read_text())
only = set(sys.argv[1:])
model = ChatterboxTTS.from_pretrained(device="cuda" if torch.cuda.is_available() else "cpu")
for line in lines:
    out = root / "vo" / f"{line['id']}.wav"
    if (only and line["id"] not in only) or (not only and out.exists()):
        continue
    seed, guide, tempo = TAKES.get(line["id"], (7, 0.55, 1))
    torch.manual_seed(seed)
    wav = model.generate(line["text"], exaggeration=0.35, cfg_weight=guide)
    # torchaudio's sox writer crashes on this machine, so write with soundfile.
    sf.write(str(out), wav.squeeze(0).numpy(), model.sr, subtype="PCM_16")
    if tempo != 1:
        slow = out.with_suffix(".slow.wav")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(out), "-af", f"rubberband=tempo={tempo}:formant=preserved", str(slow)], check=True)
        slow.replace(out)
    print(line["id"], round(wav.shape[-1] / model.sr, 2), flush=True)
