"""Turn a word-timed VO (showtime vo.words.json or `voice align` output) plus the
canonical script.txt into remotion/public/cues.json: scene windows and word times
on the film clock. No timing is typed by hand; scene cuts sit mid-pause.

usage: python3 tools/cues.py <words.json> [--lead 0.5] [--tail 1.6]
"""
import argparse
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
IDS = {"abertura": "abertura", "marca": "marca", "plataforma": "plataforma", "caso 1": "caso1", "caso 2": "caso2", "fechamento": "fechamento"}


def sections(script: str):
    out, cur = [], None
    for line in script.splitlines():
        m = re.fullmatch(r"\[(.+?)\]", line.strip())
        if m:
            cur = {"id": IDS[m.group(1)], "words": []}
            out.append(cur)
        elif line.strip():
            # same tokens showtime keeps: whitespace-split, a lone dash is not a word
            cur["words"] += [w for w in line.split() if re.search(r"\w", w)]
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("words")
    ap.add_argument("--lead", type=float, default=0.5, help="silence before the first word")
    ap.add_argument("--tail", type=float, default=1.6, help="hold after the last word")
    a = ap.parse_args()

    data = json.loads(Path(a.words).read_text())
    words = [w for w in (data["words"] if isinstance(data, dict) else data) if w.get("type", "word") == "word"]
    secs = sections((ROOT / "script.txt").read_text())
    expected = sum(len(s["words"]) for s in secs)
    if len(words) != expected:
        raise SystemExit(f"word count {len(words)} != script {expected}: take diverges from script.txt, re-export or re-align")

    out_words, i, scenes = [], 0, []
    for s in secs:
        chunk = words[i : i + len(s["words"])]
        i += len(s["words"])
        for w in chunk:
            out_words.append({"t": w["text"], "start": round(w["start"] + a.lead, 3), "end": round(w["end"] + a.lead, 3), "scene": s["id"]})
        scenes.append({"id": s["id"], "first": chunk[0]["start"] + a.lead, "last": chunk[-1]["end"] + a.lead})

    duration = round(scenes[-1]["last"] + a.tail, 3)
    for n, s in enumerate(scenes):
        s["start"] = 0.0 if n == 0 else round((scenes[n - 1]["last"] + s["first"]) / 2, 3)
    for n, s in enumerate(scenes):
        s["end"] = duration if n == len(scenes) - 1 else scenes[n + 1]["start"]
        s["first"], s["last"] = round(s["first"], 3), round(s["last"], 3)

    cues = {"source": str(Path(a.words)), "lead": a.lead, "duration": duration, "scenes": scenes, "words": out_words}
    dest = ROOT / "remotion" / "public" / "cues.json"
    dest.write_text(json.dumps(cues, ensure_ascii=False, indent=1))
    print(f"cues: {len(out_words)} words, {duration:.2f}s film")
    for s in scenes:
        print(f"  {s['id']:<11} {s['start']:6.2f} -> {s['end']:6.2f}  (speech {s['first']:.2f}-{s['last']:.2f})")


if __name__ == "__main__":
    main()
