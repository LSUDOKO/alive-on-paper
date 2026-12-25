# Speak each line of script.json with Kokoro, a local open voice model (Apache 2.0). One wav per
# line, so the film can be re-timed, and so a recorded human voice can replace any line later.
#
#   uv run --with kokoro-onnx --with soundfile video/audio/voice.py            every line
#   uv run --with kokoro-onnx --with soundfile video/audio/voice.py 03-chain   that line again
#
# KOKORO is the folder with kokoro-v1.0.onnx and voices-v1.0.bin (github.com/thewh1teagle/kokoro-onnx).
import json, os, sys
from pathlib import Path
import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

VOICE, SPEED = os.environ.get("VOICE", "af_heart"), 0.98
root = Path(__file__).resolve().parent
home = Path(os.environ.get("KOKORO", Path.home() / ".local/share/kokoro"))
model = Kokoro(str(home / "kokoro-v1.0.onnx"), str(home / "voices-v1.0.bin"))
only = set(sys.argv[1:])
for line in json.loads((root.parent / "script.json").read_text()):
    if only and line["id"] not in only:
        continue
    wav, rate = model.create(line.get("say", line["text"]), voice=VOICE, speed=line.get("speed", SPEED), lang="en-us")
    loud = np.flatnonzero(np.abs(wav) > 0.01)                    # timing.py sets the pauses, so trim the model's own
    wav = wav[max(0, loud[0] - rate // 50):loud[-1] + rate // 12]
    sf.write(root / "vo" / f"{line['id']}.wav", wav, rate, subtype="PCM_16")
    print(line["id"], round(len(wav) / rate, 2), flush=True)
