# Round 9: does the driver tap and renew the cards.
param([string]$Out, [string]$Probe)
Get-Content C:\net\marks.txt -Tail 40; Get-Content C:\net\drive.log -Tail 5; Get-Content C:\ProgramData\sa-probe\app.log -Tail 12; Copy-Item C:\net\connections.tsv, C:\net\marks.txt $Out; Get-ChildItem C:\net\drive-*-tapped.png | Sort-Object LastWriteTime | Select-Object -Last 1 | Copy-Item -Destination $Out
