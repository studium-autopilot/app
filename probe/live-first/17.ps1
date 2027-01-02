# Round 17: a clean board: only our four, pinned once, then light and dark.
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"
function Up { for ($i = 0; $i -lt 3; $i++) { $b = Board; if ($b -and $b.Current.BoundingRectangle.Y -lt 100) { return }; Keys 0x5B, 0x57; Start-Sleep 4 } }
function Away { [void][Hand]::SetCursorPos(1800, 1300) }
function Theme($light) { $t = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize'; Set-ItemProperty $t AppsUseLightTheme $light -Type DWord; Set-ItemProperty $t SystemUsesLightTheme $light -Type DWord; $r = [IntPtr]::Zero; [void][Probe.Set]::SendMessageTimeout([IntPtr]0xffff, 0x1A, [IntPtr]::Zero, 'ImmersiveColorSet', 2, 3000, [ref]$r) }
Add-Type -Namespace Probe -Name Set -MemberDefinition '[DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern System.IntPtr SendMessageTimeout(System.IntPtr w, uint m, System.IntPtr a, string b, uint f, uint t, out System.IntPtr r);'
Keys 0x1B; Theme 1; Get-Process Widgets, WidgetService -ErrorAction SilentlyContinue | ? { $_.Path -notlike 'C:\real*' } | Stop-Process -Force; Start-Sleep 3
Clear-Desk; Up; Start-Sleep 5; Away; Shot '0-restarted'; $menus = Names (Board) | ? { $_ -match "Button '.*(ore options|ption|ettings)" }; $menus | Select-Object -First 14
foreach ($name in 'Games|Markets|Sports|NFL|NCAA|NBA|Weather') { foreach ($i in 1..4) { $m = Elements (Board) | ? { $_.Current.ControlType.ProgrammaticName -match 'Button' -and $_.Current.Name -match 'ore options' -and $_.Current.Name -match $name } | Select-Object -First 1; if (-not $m) { break }; $r = $m.Current.BoundingRectangle; "menu $($m.Current.Name)"; Click ([int]($r.X + $r.Width / 2)) ([int]($r.Y + $r.Height / 2)); Start-Sleep 2; if ($i -eq 1) { Shot '1-menu' }; Press '^(Unpin|Hide|Unpin widget|Hide this widget)' (Board); Start-Sleep 2 } }
Away; Start-Sleep 3; Shot '2-light'; Wheel 190 900 -8; Away; Start-Sleep 3; Shot '3-light-below'; Theme 0; Start-Sleep 3; Up; Start-Sleep 3; Away; Shot '4-dark-below'; Wheel 190 900 20; Away; Start-Sleep 3; Shot '5-dark'
