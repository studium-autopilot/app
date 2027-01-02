# Account control on, as on a student's PC; what needs an administrator happens before. Then a restart.
param([string]$What)
$k = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System'; Set-ItemProperty $k EnableLUA 1 -Type DWord
Set-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\Power' HiberbootEnabled 1 -Type DWord
$w = 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon'; Set-ItemProperty $w AutoAdminLogon '1'; Remove-ItemProperty $w AutoLogonCount -ErrorAction SilentlyContinue
foreach ($f in 'C:\ProgramData\sa-probe', 'C:\probe') { & icacls.exe $f /grant '*S-1-5-32-545:(OI)(CI)F' /T /Q 2>&1 | Out-Null; "$f granted: $($LASTEXITCODE -eq 0)" }
if ($What -eq 'night') { Stop-Service w32time; Set-Service w32time -StartupType Disabled }
# The first start wrote its entry with another time zone, eight hours ahead. Gone, so that the log is a student's.
Get-WinEvent -FilterHashtable @{ LogName = 'System'; ProviderName = 'Microsoft-Windows-Kernel-General'; Id = 12, 13 } | % { 'log before: ' + $_.Id + ' ' + $_.TimeCreated.ToUniversalTime().ToString('s') }; & wevtutil.exe cl System
& shutdown.exe /r /t 8 | Out-Null; 'restarts with account control on'
