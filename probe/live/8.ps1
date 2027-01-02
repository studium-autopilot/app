# Round 8: the finished program, the clock right.
param([string]$Out, [string]$Probe)
. "$Probe\store\lib.ps1"; Down; Set-Date ([DateTimeOffset]::FromUnixTimeSeconds(1798906208).LocalDateTime) | Out-Null; "$(Get-Date)"; Get-Process widgets -ErrorAction SilentlyContinue | ? { $_.Path -like 'C:\store*' } | Stop-Process -Force
$json = [IO.File]::ReadAllText($file) -replace '"until":\d+', '"until":1999999999000'; $json = $json.Replace('"title":"Mathe"', '"title":"Neu drei"'); "changed $($json -match 'Neu drei')"; [IO.File]::WriteAllText($file, $json)
Up; Start-Sleep 5; Shot '1-open'; Wheel 190 1000 -6; Start-Sleep 1; Shot '2-scrolled'; Wheel 190 1000 30; Down
[IO.File]::WriteAllText($file, $json.Replace('Neu drei', 'Neu vier')); Start-Sleep 2; Up; Start-Sleep 4; Wheel 190 1000 -6; Start-Sleep 1; Shot '3-second'; Wheel 190 1000 30; Down
