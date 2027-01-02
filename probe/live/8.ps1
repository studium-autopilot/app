# Round 8: the driver starts anew and taps the cards by their place.
param([string]$Out, [string]$Probe)
Stop-ScheduledTask drive; Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | ? { $_.CommandLine -match 'net.drive\.ps1' } | % { Stop-Process -Id $_.ProcessId -Force }; Copy-Item "$Probe\net\drive.ps1" C:\net\drive.ps1 -Force; Remove-Item C:\net\hold -ErrorAction SilentlyContinue
Add-Content C:\net\marks.txt "$([DateTimeOffset]::UtcNow.ToUnixTimeSeconds()) driver starts anew, taps by place"; Start-ScheduledTask drive; Start-Sleep 5; (Get-ScheduledTask drive).State; Get-Content C:\net\drive.log
Copy-Item C:\net\connections.tsv, C:\net\marks.txt $Out; Get-Content C:\net\alone.log
