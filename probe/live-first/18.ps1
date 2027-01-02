# Round 18: the other three pinned; do they stay after the board was closed and after its programs ended?
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"
function Up { for ($i = 0; $i -lt 3; $i++) { $b = Board; if ($b -and $b.Current.BoundingRectangle.Y -lt 100) { return }; Keys 0x5B, 0x57; Start-Sleep 4 } }
function Away { [void][Hand]::SetCursorPos(1800, 1300) }
function Theme($light) { $t = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize'; Set-ItemProperty $t AppsUseLightTheme $light -Type DWord; Set-ItemProperty $t SystemUsesLightTheme $light -Type DWord; $r = [IntPtr]::Zero; [void][Probe.Set]::SendMessageTimeout([IntPtr]0xffff, 0x1A, [IntPtr]::Zero, 'ImmersiveColorSet', 2, 3000, [ref]$r) }
Add-Type -Namespace Probe -Name Set -MemberDefinition '[DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern System.IntPtr SendMessageTimeout(System.IntPtr w, uint m, System.IntPtr a, string b, uint f, uint t, out System.IntPtr r);'
Theme 1; Up; foreach ($page in 3, 2, 1) { Up; Wheel 190 500 20; Click 315 166; Start-Sleep 4; Press '^Studium Autopilot$' (Board); Start-Sleep 1; Press "^Page $page$" (Board); Start-Sleep 2; if ($page -eq 1) { Shot '1-picker' }; Press '^Pin$' (Board); Start-Sleep 3 }
Press '^Close$' (Board); Away; Start-Sleep 3; Shot '2-pinned'
Keys 0x5B, 0x57; Start-Sleep 12; Get-Process Widgets, WidgetService -ErrorAction SilentlyContinue | ? { $_.Path -notlike 'C:\real*' } | Stop-Process -Force; Start-Sleep 3
Up; Start-Sleep 5; Away; Start-Sleep 2; Shot '3-light'; Theme 0; Start-Sleep 3; Up; Start-Sleep 3; Away; Shot '4-dark'; Wheel 190 700 -20; Away; Start-Sleep 3; Shot '5-dark-below'
(Get-Content C:\ProgramData\sa-probe\real.log) -match 'ERROR|DeleteWidget|end' | Select-Object -Last 8
