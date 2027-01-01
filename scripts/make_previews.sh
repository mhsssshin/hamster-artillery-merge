#!/usr/bin/env bash
# Store preview videos: 0.7s cover first frame + real gameplay (e2e/preview.mjs),
# 30fps, H.264 yuv420p, silent. Outputs in store_assets/.
set -euo pipefail
cd "$(dirname "$0")/.."

ffmpeg -v error -y -loop 1 -t 0.7 -i store_assets/cover_landscape_1920x1080.png \
  -ss 1.2 -t 15 -i e2e/out/preview/landscape.webm \
  -filter_complex "[0:v]scale=1920:1080,fps=30,format=yuv420p[c];[1:v]scale=1920:1080:flags=lanczos,fps=30,format=yuv420p[g];[c][g]concat=n=2:v=1:a=0[v]" \
  -map "[v]" -an -c:v libx264 -preset slow -crf 24 -movflags +faststart \
  store_assets/preview_landscape_1920x1080.mp4

ffmpeg -v error -y -loop 1 -t 0.7 -i store_assets/src/cover_portrait_1080x1620.png \
  -ss 1.2 -t 15 -i e2e/out/preview/portrait.webm \
  -filter_complex "[0:v]scale=1080:1620,fps=30,format=yuv420p[c];[1:v]scale=1080:1620:flags=lanczos,fps=30,format=yuv420p[g];[c][g]concat=n=2:v=1:a=0[v]" \
  -map "[v]" -an -c:v libx264 -preset slow -crf 24 -movflags +faststart \
  store_assets/preview_portrait_1080x1620.mp4

for f in store_assets/preview_*.mp4; do
  ffprobe -v error -show_entries stream=width,height,r_frame_rate,codec_name -show_entries format=duration,size -of compact "$f"
done
