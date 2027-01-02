# Round 19: the week whole, dark and light; the program ends after the board closes; a tap when it was gone.
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"
function Up { for ($i = 0; $i -lt 3; $i++) { $b = Board; if ($b -and $b.Current.BoundingRectangle.Y -lt 100) { return }; Keys 0x5B, 0x57; Start-Sleep 4 } }
function Away { [void][Hand]::SetCursorPos(1800, 1300) }
function Ours { @(Get-Process widgets -ErrorAction SilentlyContinue | ? { $_.Path -like 'C:\real*' }).Count }
function Theme($light) { $t = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize'; Set-ItemProperty $t AppsUseLightTheme $light -Type DWord; Set-ItemProperty $t SystemUsesLightTheme $light -Type DWord; $r = [IntPtr]::Zero; [void][Probe.Set]::SendMessageTimeout([IntPtr]0xffff, 0x1A, [IntPtr]::Zero, 'ImmersiveColorSet', 2, 3000, [ref]$r) }
Add-Type -Namespace Probe -Name Set -MemberDefinition '[DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern System.IntPtr SendMessageTimeout(System.IntPtr w, uint m, System.IntPtr a, string b, uint f, uint t, out System.IntPtr r);'
Up; Wheel 190 700 20; Start-Sleep 1; Wheel 190 700 -4; Away; Start-Sleep 3; Shot '1-dark'; Theme 1; Start-Sleep 3; Up; Start-Sleep 3; Wheel 190 700 20; Start-Sleep 1; Wheel 190 700 -4; Away; Start-Sleep 3; Shot '2-light'
Keys 0x5B, 0x57; $w = [Diagnostics.Stopwatch]::StartNew(); while ((Ours) -and $w.Elapsed.TotalSeconds -lt 50) { Start-Sleep 1 }; "ours after $([int]$w.Elapsed.TotalSeconds) s closed: $(Ours)"
Up; Start-Sleep 3; Wheel 190 700 20; Start-Sleep 2; Get-Process widgets | ? { $_.Path -like 'C:\real*' } | % { "$([int]($_.WorkingSet64/1MB)) MB, processor $([int]$_.TotalProcessorTime.TotalMilliseconds) ms"; Stop-Process -Id $_.Id -Force }; Start-Sleep 1
Click 150 1000; Start-Sleep 5; 'tap on the deadline, our program gone:'; Get-Content C:\ProgramData\sa-probe\app.log -Tail 2; (Get-Content C:\ProgramData\sa-probe\real.log) | Select-Object -Last 4; Shot '3-tapped'
