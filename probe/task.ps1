# Does Windows run the package's timed task with the app closed, and may the app it starts go on for 4 minutes? The shortest interval is 15 minutes.
param([string]$Package)
'{"task":15,"reminders":[]}' | Set-Content "$Package\plan.json" -Encoding ascii
& "$Package\setup.ps1" -From $Package
$d = 'C:\ProgramData\sa-probe'; $end = (Get-Date).AddMinutes(40)
while ((Get-Date) -lt $end -and -not ((Get-Content "$d\app.log" -ErrorAction SilentlyContinue) -match 'refresh done')) { Start-Sleep 10 }
Get-ChildItem $d\*.log | % { "--- $($_.Name)"; Get-Content $_ }
