#!/usr/bin/env bash
# Build the 60s video from a voice take.
#   ./build.sh voice/take.wav          # Voice Studio export: aligned to script.txt first
#   ./build.sh --scratch               # showtime pf_dora scratch take (already word-timed)
# Output: showtime-out/<job>/final-<timestamp>.mp4 + showtime qa verdict.
set -euo pipefail
cd "$(dirname "$0")"
JOB=$(ls -d showtime-out/apresentacao-60s-* | tail -1)

if [[ "${1:-}" == "--scratch" ]]; then
  VOICE=voice/scratch/vo.wav
  WORDS=voice/scratch/vo.words.json
else
  TAKE=${1:?usage: ./build.sh voice/take.wav | --scratch}
  mkdir -p voice/take
  # master the human take to -16 LUFS (word times stay valid), then align to the canonical script
  showtime voice master "$TAKE" -o voice/take/vo.wav
  grep -v '^\[' script.txt > voice/take/script-spoken.txt   # scene markers are not spoken
  showtime voice align voice/take/vo.wav -f voice/take/script-spoken.txt --lang pt -o voice/take/vo.words.json
  VOICE=voice/take/vo.wav
  WORDS=voice/take/vo.words.json
fi

python3 tools/cues.py "$WORDS"            # scene windows + word times -> remotion/public/cues.json
python3 tools/mix.py "$VOICE"             # -> audio/mix.json
showtime audio mix audio/mix.json -o audio/mix.wav
(cd remotion && npx remotion render src/index.ts Film out/film-silent.mp4 --muted --overwrite)

OUT="$JOB/final-$(date +%H%M%S).mp4"
# stream-copy the picture, tag BT.709, AAC audio from the mastered mix
ffmpeg -loglevel error -y -i remotion/out/film-silent.mp4 -i audio/mix.wav -map 0:v -map 1:a \
  -c:v copy -bsf:v h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1 \
  -c:a aac -b:a 256k -shortest -movflags +faststart "$OUT"
showtime qa "$OUT"
echo "$OUT"
