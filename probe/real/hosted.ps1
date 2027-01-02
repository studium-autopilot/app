# The real app from its package on GitHub's own Windows: the demo's plan reaches Windows, one reminder with the app closed, a click, switched off, uninstalled.
param([string]$Package, [string]$Out)
New-Item -ItemType Directory -Force $Out, C:\share | Out-Null
& "$Package\setup.ps1" -From $Package -Share C:\share
. C:\probe\lib.ps1
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
function Shot($n) { $b = [Windows.Forms.Screen]::PrimaryScreen.Bounds; $i = New-Object Drawing.Bitmap $b.Width, $b.Height; $g = [Drawing.Graphics]::FromImage($i); try { $g.CopyFromScreen(0, 0, 0, 0, $i.Size); $i.Save("$Out\$n.png") } catch { "no picture: $_" } }
function Log { Get-Content "$d\watch.log" }
function Wait-Log($pattern, $seconds) { $end = (Get-Date).AddSeconds($seconds); while ((Get-Date) -lt $end) { if ((Log) -match $pattern) { return "seen: $pattern" }; Start-Sleep 1 }; "NEVER SEEN: $pattern" }
function File { Get-ChildItem "$env:LOCALAPPDATA\Packages\$family", "$env:APPDATA\Studium Autopilot" -Recurse -Filter windows-reminders.json -ErrorAction SilentlyContinue | % { "$($_.FullName) $($_.Length) bytes" } }
Open-App '/einstellungen/mitteilungen'; Drive state; Drive shot "$Out\settings.png"; Wait-Log 'WAITING [1-9]' 60; Shot 'app'; File
"task: $((Get-ScheduledTask -ErrorAction SilentlyContinue | ? TaskName -like '*eminders*' | % TaskName) -join ',')"
Drive plan 'A=40' 'B=86400'; Wait-Log 'SHOWN 1: .*Abgabe A' 70; Start-Sleep 3; Shot 'A-app-closed'
"a click with the app closed"; powershell -NoProfile -ExecutionPolicy Bypass -File C:\probe\click.ps1; Start-Sleep 20; Shot 'A-clicked'; "app runs: $([bool](Get-Process 'Studium Autopilot' -ErrorAction SilentlyContinue))"
Get-Process 'Studium Autopilot' -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep 2
"uninstalled with B waiting"; Get-AppxPackage *StudiumAutopilot | Remove-AppxPackage; Start-Sleep 8; File; "left of the package: $(Test-Path "$env:LOCALAPPDATA\Packages\$family")"
Copy-Item "$d\*.log" $Out; '--- watch.log'; Log
