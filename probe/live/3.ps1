# Round 3: the board without our widgets once more, with a driver that looks whether the board is really open.
param([string]$Out, [string]$Probe)
'x' | Set-Content C:\net\hold; . "$Probe\boardlib.ps1"; Stop-ScheduledTask drive; Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | ? { $_.CommandLine -match 'drive\.ps1' } | % { Stop-Process -Id $_.ProcessId -Force }
Copy-Item "$Probe\net\*" C:\net -Force; 'before:'; Get-Content C:\net\marks.txt, C:\net\drive.log
foreach ($w in Boards) { "window '$($w.Current.Name)' $($w.Current.BoundingRectangle)" }
Get-Process Widgets, WidgetService, msedgewebview2 -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep 2
Add-Content C:\net\marks.txt "$([DateTimeOffset]::UtcNow.ToUnixTimeSeconds()) board without ours, again"; Remove-Item C:\net\hold; Start-ScheduledTask drive; Start-Sleep 45; Shot '1-open'; Copy-Item C:\net\drive-*.png $Out
'after:'; Get-Content C:\net\marks.txt, C:\net\drive.log; foreach ($w in Boards) { "window '$($w.Current.Name)' $($w.Current.BoundingRectangle)" }
