# Verifier round 14: real time passes 23.11. 12:45 (11:45 UTC), when Heute loses a session, with the board and the app closed.
param([string]$Out, [string]$Probe)
. "$Probe\store\lib.ps1"; . "$Probe\store\app.ps1"; Down; Close-App; $real = Get-Date; $sw = [Diagnostics.Stopwatch]::StartNew(); $day = [datetime]'2026-11-23'
"file $((Get-Item $file).LastWriteTime)"; Set-Date ($day.AddHours(12).AddMinutes(44).AddSeconds(38)) | Out-Null; $from = Get-Date; Up; Start-Sleep 2; "$(Get-Date)"; Shot '1-before'; Down
while ((Get-Date) -lt $day.AddHours(12).AddMinutes(45).AddSeconds(8)) { Start-Sleep 1 }
Keys 0x5B, 0x57; Start-Sleep 3; "$(Get-Date) $(Seen)"; Shot '2-after-3s'; Start-Sleep 64; "$(Get-Date) $(Seen)"; Shot '3-after-67s'; '== starts'; Starts $from
Down; Get-Process Widgets, WidgetService -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep 2; Up; Start-Sleep 3; "$(Get-Date) $(Seen)"; Shot '4-board-restarted'; Down; Set-Date ($real.Add($sw.Elapsed)) | Out-Null; "$(Get-Date)"
