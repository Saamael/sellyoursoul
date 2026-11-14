#!/usr/bin/env bash
# usage: sheet.sh <video> <out.jpg> <cols> <thumb-width> <frame> [<frame> ...]
FF="/c/Users/turch/AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-8.1-full_build/bin/ffmpeg.exe"
v=$1; out=$2; cols=$3; tw=$4; shift 4
sel=""
for f in "$@"; do sel="${sel}eq(n\,$f)+"; done
sel=${sel%+}
n=$#
rows=$(( (n + cols - 1) / cols ))
"$FF" -v error -i "$v" -vf "select='$sel',scale=$tw:-1,drawtext=text='%{n}':x=8:y=8:fontsize=22:fontcolor=white:box=1:boxcolor=black@0.5,tile=${cols}x${rows}:padding=4" -vsync vfr -frames:v 1 -y "$out"
