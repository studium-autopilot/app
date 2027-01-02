#!/usr/bin/env bash
set -x; cd $1/share/in; [ -e ff.zip ] || curl -sSLo ff.zip https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-gpl.zip; ls -la ff.zip
