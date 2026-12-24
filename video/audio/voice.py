# Speak each line of script.json with the local Chatterbox voice. One wav per line, so the
# film can be re-timed, and so a recorded human voice can replace any line later.
import json, sys, pathlib, torch, torchaudio as ta
from chatterbox.tts import ChatterboxTTS

root = pathlib.Path(__file__).resolve().parent
lines = json.loads((root.parent / "script.json").read_text())
only = set(sys.argv[1:])
model = ChatterboxTTS.from_pretrained(device="cuda" if torch.cuda.is_available() else "cpu")
for line in lines:
    out = root / "vo" / f"{line['id']}.wav"
    if (only and line["id"] not in only) or (not only and out.exists()):
        continue
    torch.manual_seed(7)
    wav = model.generate(line["text"], exaggeration=0.35, cfg_weight=0.55)
    ta.save(str(out), wav, model.sr)
    print(line["id"], round(wav.shape[-1] / model.sr, 2), flush=True)
