param([string]$Out, [string]$Probe)
. "$Probe\data.ps1"; Signed-In; "screen $([Disp]::Set(1920, 1440))"; Clear-Desk; & tzutil.exe /s 'W. Europe Standard Time'
$v = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion'; "$($v.ProductName) $($v.DisplayVersion) $($v.CurrentBuild).$($v.UBR)"
# The real university is out of reach: its names lead nowhere, its addresses are blocked. The package asks the invented one.
Add-Content C:\Windows\System32\drivers\etc\hosts "`r`n$(('ovidius', 'idp', 'alma', 'mailserv', 'smtpserv', 'www' | % { "127.0.0.1 $_.uni-tuebingen.de" }) -join "`r`n")`r`n127.0.0.1 uni-tuebingen.de"
New-NetFirewallRule -DisplayName 'no real university' -Direction Outbound -RemoteAddress 134.2.0.0/16 -Action Block | Out-Null
New-Item -ItemType Directory -Force C:\t | Out-Null; Install; "invented university: $(Rate 3000000)"; Cost
Settings 'network-ethernet'; Shot '1-ethernet'; Names (SettingsWindow) | Select-Object -First 90
Settings 'datausage'; Shot '2-datausage'; Names (SettingsWindow) | Select-Object -First 90
