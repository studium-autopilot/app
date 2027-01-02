# Account control on, as on a student's PC, and the rounds go on after the restart.
function Restart-WithUac { $k = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System'; Set-ItemProperty $k EnableLUA 1 -Type DWord; Set-ItemProperty $k ConsentPromptBehaviorAdmin 0 -Type DWord
  $f = Get-Content C:\OEM\live.ps1 -Raw; $f = $f.Replace('$n = 1', '$n = 1; while (Test-Path "$s\out\$n.done") { $n++ }'); Set-Content C:\OEM\live.ps1 $f
  Set-ItemProperty HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Run SaLive 'powershell -NoProfile -WindowStyle Minimized -ExecutionPolicy Bypass -File C:\OEM\live.ps1'
  & icacls.exe C:\t C:\in C:\out /grant '*S-1-5-32-545:(OI)(CI)F' /T /Q | Out-Null; $w = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon'; "signs in by itself: $($w.AutoAdminLogon) $($w.DefaultUserName) count $($w.AutoLogonCount)"
  Set-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon' AutoAdminLogon '1'; Remove-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon' AutoLogonCount -ErrorAction SilentlyContinue
  & shutdown.exe /r /t 25; 'restarts in 25 s' }
