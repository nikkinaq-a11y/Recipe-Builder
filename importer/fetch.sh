#!/bin/zsh
# Download one reel and prepare everything needed to read its recipe.
# Usage: fetch.sh <video url> <output dir>
# Writes into <output dir>: video.*, info.json, caption.txt, transcript.txt, frames/frame-*.jpg,
# start/start-*.jpg and final/final-*.jpg (sharper frames from the opening and the end, where the finished dish usually is)
set -euo pipefail

url="$1"
out="$2"
here="${0:A:h}"
model="$here/models/ggml-base.en.bin"

mkdir -p "$out/frames"
cd "$out"

# Video plus metadata (the caption lives in info.json's "description")
yt-dlp --quiet --no-warnings --no-playlist \
  -f "best[ext=mp4]/best" \
  --write-info-json -o "video.%(ext)s" "$url"
mv video.info.json info.json 2>/dev/null || true
video=$(ls video.* | grep -v '\.json$' | head -1)

python3 -c 'import json,sys; d=json.load(open("info.json")); print(d.get("description") or d.get("title") or "")' > caption.txt

# Audio -> text
# (some reels have no audio track: skip transcription then)
ffmpeg -loglevel error -y -i "$video" -ar 16000 -ac 1 audio.wav 2>/dev/null || true
[ -f audio.wav ] && whisper-cli -m "$model" -f audio.wav -nt -np -otxt -of transcript >/dev/null 2>&1 || true
[ -f transcript.txt ] || : > transcript.txt

# A frame every few seconds (max 12) for on-screen text
dur=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$video" | cut -d. -f1)
step=$(( dur > 36 ? dur / 12 : 3 ))
ffmpeg -loglevel error -y -i "$video" -vf "fps=1/$step,scale=540:-2" -frames:v 12 frames/frame-%02d.jpg

# 8 sharper frames across the last 30% (the finished dish is usually at the end)
mkdir -p final
for i in 0 1 2 3 4 5 6 7; do
  t=$(python3 -c "d=float('$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$video")'); print(max(0, d*0.7 + (d*0.3-0.3)*$i/7))")
  ffmpeg -loglevel error -y -ss "$t" -i "$video" -frames:v 1 -vf "scale='min(1080,iw)':-2" -q:v 2 "final/final-$i.jpg"
done

# 6 sharper frames from the first 6 seconds (many reels open on the finished dish)
mkdir -p start
for i in 0 1 2 3 4 5; do
  ffmpeg -loglevel error -y -ss "$(( i + 0.3 ))" -i "$video" -frames:v 1 -vf "scale='min(1080,iw)':-2" -q:v 2 "start/start-$i.jpg" || true
done

echo "ok $out (duration ${dur}s)"
