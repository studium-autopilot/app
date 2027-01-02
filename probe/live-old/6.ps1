# Round 6: are the placeholders only loading? The board again, 12 s later, and what Windows logs about widgets.
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"
if (-not (Board)) { Clear-Desk; Keys 0x5B, 0x57 }; Start-Sleep 8; Shot '1-board'; Names | ? { $_ -match 'Probe|Kontrolle|BWL|Frist|Öffne|error|wrong' }
Start-Sleep 8; Shot '2-later'
Log | Select-Object -Last 14
Get-WinEvent -ListLog *widget*, *WebExp* -ErrorAction SilentlyContinue | ? RecordCount | % { "$($_.LogName) $($_.RecordCount)"; Get-WinEvent $_.LogName -MaxEvents 15 | % { "  $($_.TimeCreated.ToString('HH:mm:ss')) $($_.Id) $($_.Message -replace '\s+', ' ')" } }
Get-WinEvent -FilterHashtable @{ LogName = 'Application'; Level = 1, 2, 3; StartTime = (Get-Date).AddMinutes(-8) } -ErrorAction SilentlyContinue | Select-Object -First 8 | % { "$($_.ProviderName) $(($_.Message -replace '\s+', ' '))" }
