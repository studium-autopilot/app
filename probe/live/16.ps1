# Verifier round 16: a week without the app (30.11. 12:17), a minute after the clock's jump, and a tap then.
param([string]$Out, [string]$Probe)
. "$Probe\store\lib.ps1"; . "$Probe\store\app.ps1"; . "$Probe\store\film.ps1"; Down; Close-App; $real = Get-Date; $sw = [Diagnostics.Stopwatch]::StartNew(); $day = [datetime]'2026-11-30'
Set-Date ($day.AddHours(12).AddMinutes(16).AddSeconds(30)) | Out-Null; while ((Get-Date) -lt $day.AddHours(12).AddMinutes(17).AddSeconds(45)) { Start-Sleep 1 }; Up; Start-Sleep 3; "$(Get-Date) $(Seen)"; Shot '1-week-over'
Tap 180 490; Start-Sleep 9; "front '$([Fg]::Title())' board $(Seen)"; Shot '2-tap'; Close-App; Set-Date ($real.Add($sw.Elapsed)) | Out-Null; "$(Get-Date)"
