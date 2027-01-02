# Verifier round 15: the next morning (24.11. 10:20), the board opened right after the clock's jump and again a minute later; the app closed.
param([string]$Out, [string]$Probe)
. "$Probe\store\lib.ps1"; . "$Probe\store\app.ps1"; Down; Close-App; $real = Get-Date; $sw = [Diagnostics.Stopwatch]::StartNew(); $day = [datetime]'2026-11-24'
Set-Date ($day.AddHours(10).AddMinutes(20)) | Out-Null; Up; Start-Sleep 2; "$(Get-Date)"; Shot '1-right-after'; Down
while ((Get-Date) -lt $day.AddHours(10).AddMinutes(21).AddSeconds(15)) { Start-Sleep 1 }; Up; Start-Sleep 3; "$(Get-Date) $(Seen)"; Shot '2-a-minute-later'; Down
Set-Date ($real.Add($sw.Elapsed)) | Out-Null; "$(Get-Date)"
