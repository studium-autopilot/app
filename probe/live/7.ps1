# Round 7: what waits for a restart; then the loop is set to go on after it.
param([string]$Out, [string]$Probe)
$s = New-Object -ComObject Microsoft.Update.Session; "history"; $q = $s.CreateUpdateSearcher(); $q.QueryHistory(0, 8) | % { "  $($_.Date) $($_.ResultCode) $($_.Title)" }
"restart pending: $(Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update\RebootRequired') $(Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Component Based Servicing\RebootPending')"
(Get-Content C:\OEM\live.ps1 -Raw) -replace '\$n = 1\r?\n', "`$n = 8`n" | Set-Content C:\OEM\live2.ps1; (Get-Content C:\OEM\live2.ps1 -TotalCount 3)
Set-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' live 'powershell -NoProfile -ExecutionPolicy Bypass -File C:\OEM\live2.ps1'
$l = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon'; "auto logon $($l.AutoAdminLogon) $($l.DefaultUserName)"
& shutdown /r /t 15
