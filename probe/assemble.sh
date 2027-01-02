#!/usr/bin/env bash
# The package's folder: Electron, renamed, with the probe's app; the helper is compiled on the Windows that runs it.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); to=$1; mkdir -p "$to/pkg/app" "$to/pkg/assets"
curl -fsSL -o /tmp/e.zip https://github.com/electron/electron/releases/download/v45.3.2/electron-v45.3.2-win32-x64.zip
curl -fsSL https://github.com/electron/electron/releases/download/v45.3.2/SHASUMS256.txt | grep 'electron-v45.3.2-win32-x64.zip$' | sed 's#\*.*#*/tmp/e.zip#' | sha256sum -c -
if command -v unzip > /dev/null; then unzip -q /tmp/e.zip -d "$to/pkg/app"; else 7z x -bd -y /tmp/e.zip "-o$to/pkg/app" > /dev/null; fi; mv "$to/pkg/app/electron.exe" "$to/pkg/app/Probe.exe"; rm -f "$to/pkg/app/resources/default_app.asar"
mkdir "$to/pkg/app/resources/app"; cp "$here/main.js" "$to/pkg/app/resources/app/"; echo '{"name":"probe","version":"1.0.0","main":"main.js"}' > "$to/pkg/app/resources/app/package.json"
"$(command -v python3 || command -v python)" - "$to/pkg/assets/logo.png" <<'P'
import struct,sys,zlib
c=lambda t,d: struct.pack(">I",len(d))+t+d+struct.pack(">I",zlib.crc32(t+d))
open(sys.argv[1],"wb").write(b"\x89PNG\r\n\x1a\n"+c(b"IHDR",struct.pack(">IIBBBBB",150,150,8,2,0,0,0))+c(b"IDAT",zlib.compress((b"\0"+b"\x27\x63\xba"*150)*150))+c(b"IEND",b""))
P
cp "$here/AppxManifest.xml" "$to/pkg/"; cp "$here"/{Reminders.cs,Share.cs,build.ps1,setup.ps1,watch.ps1,click.ps1} "$to/"
