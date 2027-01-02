# Account control on, as on a student's PC; what needs an administrator happens before. Then a restart.
param([string]$What)
$k = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System'; Set-ItemProperty $k EnableLUA 1 -Type DWord
Set-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\Power' HiberbootEnabled 1 -Type DWord
$w = 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon'; Set-ItemProperty $w AutoAdminLogon '1'; Remove-ItemProperty $w AutoLogonCount -ErrorAction SilentlyContinue
& icacls.exe C:\ProgramData\sa-probe C:\probe /grant '*S-1-5-32-545:(OI)(CI)F' /T /Q | Out-Null
if ($What -eq 'night') { Stop-Service w32time; Set-Service w32time -StartupType Disabled }
& shutdown.exe /r /t 8 | Out-Null; 'restarts with account control on'
