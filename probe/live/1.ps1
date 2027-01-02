# Round 1: the real app beside the board a fresh Windows brings (its line in the settings), then the board's update.
param([string]$Out, [string]$Probe)
. "$Probe\store\lib.ps1"; . "$Probe\store\app.ps1"; "screen $([Disp]::Set(1920, 1440))"; Clear-Desk; & tzutil.exe /s 'W. Europe Standard Time'
$v = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion'; "Windows $($v.DisplayVersion) $($v.CurrentBuild).$($v.UBR) $($v.BuildLabEx)"; "board $((Get-AppxPackage *WebExperience*).Version)"
Stop-Service w32time -ErrorAction SilentlyContinue; Set-Service w32time -StartupType Disabled; $real = Get-Date; $sw = [Diagnostics.Stopwatch]::StartNew(); Set-Date '2026-11-16 08:30' | Out-Null
Install; Start-App; Steps; Start-Sleep 12; Start-Process 'studiumautopilot://einstellungen/darstellung'; Start-Sleep 5; Shot '0-old-board'; Names (App) | ? { $_ -match 'Widget' }; "board then $((Get-AppxPackage *WebExperience*).Version)"
Close-App; Set-Date ($real + $sw.Elapsed) | Out-Null; "$(Get-Date)"
