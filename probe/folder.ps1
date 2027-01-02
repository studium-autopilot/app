. $PSScriptRoot\common.ps1
try { Set-DisplayResolution -Width 1600 -Height 900 -Force -ErrorAction Stop } catch { Say "resolution stays: $_" }
choco install ffmpeg -y --no-progress | Select-Object -Last 2
pnpm --filter '@studium-autopilot/desktop' run build -- --web; Check 'build' ($LASTEXITCODE -eq 0)
# A second and a third drive as a USB stick gives them: one NTFS, one exFAT.
function Disk($letter, $fs) {
  $v = "$env:TEMP\disk-$letter.vhdx"
  "create vdisk file=`"$v`" maximum=3000 type=expandable`nselect vdisk file=`"$v`"`nattach vdisk`ncreate partition primary`nformat fs=$fs quick label=Stick$letter`nassign letter=$letter" | Set-Content "$env:TEMP\$letter.txt" -Encoding ascii
  diskpart /s "$env:TEMP\$letter.txt" | Select-Object -Last 3; Check "drive ${letter}: with $fs" (Test-Path "${letter}:\")
}
Disk 'U' 'ntfs'; Disk 'X' 'exfat'
# Explorer may open a window for each.
Start-Sleep 3
node probe/folder.mjs 2>&1 | Tee-Object out\folder.txt; Check 'the folder moves and nothing is lost' ($LASTEXITCODE -eq 0); Done
