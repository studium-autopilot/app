# Verifier round 11: another time zone, a day later, and a week later, with the app closed.
param([string]$Out, [string]$Probe)
. "$Probe\store\lib.ps1"; . "$Probe\store\app.ps1"; . "$Probe\store\film.ps1"; "$(Get-Date) $((Get-TimeZone).Id)"; Down; $tz = (Get-TimeZone).Id; $real = Get-Date; $sw = [Diagnostics.Stopwatch]::StartNew()
Close-App; "app there: $([bool](App))"
Set-TimeZone 'Pacific Standard Time'; Start-Sleep 2; Up; Start-Sleep 3; "$(Get-Date)"; Shot '1-pacific'; Down; Set-TimeZone $tz; Start-Sleep 1
Set-Date ($real.AddDays(1).Add($sw.Elapsed)) | Out-Null; Start-Sleep 2; Up; Start-Sleep 3; "$(Get-Date)"; Shot '2-tomorrow'; Down
Set-Date ($real.Date.AddDays(4).AddHours(23).AddMinutes(1)) | Out-Null; Start-Sleep 2; Up; Start-Sleep 3; "$(Get-Date)"; Shot '3-friday-night'; Down
Set-Date ($real.AddDays(7).AddHours(2)) | Out-Null; Start-Sleep 2; Up; Start-Sleep 3; "$(Get-Date)"; Shot '4-week'; Tap 180 490; Start-Sleep 9; "front '$([Fg]::Title())' board $(Seen)"; Shot '5-week-tap'
Close-App; Set-Date ($real.Add($sw.Elapsed)) | Out-Null; "$(Get-Date)"; Start-App; Start-Sleep 5; Up; Start-Sleep 2; Shot '6-back'; Down
