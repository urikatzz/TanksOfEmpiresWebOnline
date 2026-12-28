#!/bin/sh
# Makes assets/film/legions.mp4 from the game's models. Needs a C++17 compiler, ffmpeg and Node 22.15 or later; takes about four minutes.
#   tools/film/make.sh [WORK_DIR]
# If the linker complains about an SDK that is newer than itself, point SDKROOT at an older one in /Library/Developer/CommandLineTools/SDKs.
set -e
here=$(cd "$(dirname "$0")" && pwd); root=$here/../..; work=${1:-$(mktemp -d)}; mkdir -p "$work" "$root/assets/film"
# Where in the battle music the film begins: four bars before its drop, which is the first shot.
MUSIC_FROM=41.679

node "$here/export-models.mjs" "$work/models.bin"
c++ -std=c++17 -O3 -ffast-math -march=native -pthread "$here/film.cpp" -o "$work/film"
for clip in "$root/assets/effects/"*.mp3 "$here/ambience/"*.mp3; do
  name=$(basename "$clip" .mp3)
  ffmpeg -y -v error -i "$clip" -ar 48000 -ac 1 -f f32le "$work/$name.pcm"
done
"$work/film" sound "$work/models.bin" "$work/effects.wav" "$work"
"$work/film" picture "$work/models.bin" "$here/BarlowCondensed-Bold.ttf" "$work/picture.mp4"

# The music steps back a little whenever something blows up.
ffmpeg -y -v error -i "$work/picture.mp4" -i "$work/effects.wav" -ss $MUSIC_FROM -i "$root/assets/music/battle.mp3" -filter_complex "
  [1:a]asplit[effects][key]; [2:a]aresample=48000[music]; [music][key]sidechaincompress=threshold=0.12:ratio=3:attack=8:release=260,afade=t=in:d=0.6,afade=t=out:st=41.6:d=2.9[ducked];
  [effects]volume=0.85[loud]; [loud][ducked]amix=inputs=2:normalize=0,alimiter=limit=0.9[sound]" \
  -map 0:v -map "[sound]" -shortest -vf scale=1600:900:flags=lanczos -c:v libx264 -preset slow -crf 28 -profile:v high -pix_fmt yuv420p -g 60 -c:a aac -b:a 160k -movflags +faststart "$root/assets/film/legions.mp4"
ffmpeg -y -v error -ss 4.3 -i "$work/picture.mp4" -frames:v 1 -vf scale=1280:-2 -q:v 4 "$root/assets/film/legions.jpg"
ls -l "$root/assets/film"
