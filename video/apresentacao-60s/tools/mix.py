"""Write audio/mix.json for showtime from the same cues the Remotion film uses.

usage: python3 tools/mix.py <voice.wav>
Voice sits at cues.lead; SFX land on event words (align: hit); swooshes land on scene cuts.
"""
import json
import sys
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PUB = ROOT / "remotion" / "public"
KEY = "D"

# event sfx name -> showtime synth spec + gain (dB relative to its category level)
SFX = {
    "tick": ({"type": "tick"}, -6),
    "click": ({"type": "click"}, 0),
    "swoosh": ({"type": "paper-swipe"}, -6),
    "confirm": ({"type": "notification", "key": KEY}, -6),
    "rise": ({"type": "success", "key": KEY, "intensity": 0.5}, -6),
    "hit": ({"type": "logo-sting", "key": KEY, "intensity": 0.5}, -6),
    "swell": ({"type": "swell", "key": KEY, "dur": 1.6}, -8),
}
# transition into each scene (same table as remotion/src/Film.tsx SCENES)
ENTER = {"marca": "wipe", "plataforma": "zoom", "caso1": "wipe", "caso2": "push", "fechamento": "zoom"}


def norm(s):
    s = unicodedata.normalize("NFD", s)
    return "".join(c for c in s if c.isalnum() and not unicodedata.combining(c)).lower()


def main():
    voice = Path(sys.argv[1]).resolve()
    cues = json.loads((PUB / "cues.json").read_text())
    events = json.loads((PUB / "events.json").read_text())["events"]

    tracks = [
        {"id": "voice", "kind": "voice", "file": str(voice), "start": cues["lead"]},
        {"id": "bed", "kind": "music", "compose": {"style": "underscore", "key": KEY, "seed": 2},
         "gain_db": -2, "fade_in": 0.8, "fade_out": 1.4, "duck": {"under": "voice", "depth_db": 10, "carve": 0.4}},
    ]
    for n, s in enumerate(cues["scenes"][1:], 1):
        wipe = ENTER.get(s["id"]) == "wipe"
        tracks.append({"id": f"cut-{n:02d}", "kind": "sfx", "synth": {"type": "whoosh" if wipe else "swoosh-in", "seed": n},
                       "at": s["start"], "align": "hit", "gain_db": -5 if wipe else -8})
    for n, e in enumerate(events):
        if "sfx" not in e:
            continue
        hits = [w for w in cues["words"] if w["scene"] == e["scene"] and norm(w["t"]) == norm(e["word"])]
        if not hits:
            raise SystemExit(f"event {e['id']}: word not in cues")
        spec, gain = SFX[e["sfx"]]
        tracks.append({"id": f"{e['sfx']}-{n:02d}", "kind": "sfx", "synth": {**spec, "seed": n},
                       "at": round(hits[e.get("nth", 0)]["start"], 3), "align": "hit", "gain_db": gain, "texture": True})

    mix = {"duration": cues["duration"], "tracks": tracks,
           "sections": {s["id"]: s["start"] for s in cues["scenes"]},
           "master": {"lufs": -14, "true_peak": -1}}
    out = ROOT / "audio" / "mix.json"
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps(mix, ensure_ascii=False, indent=1))
    print(f"wrote {out} ({len(tracks)} tracks, {cues['duration']}s)")


if __name__ == "__main__":
    main()
