# Round 4: both kinds of tap, the sizes in the menu, dark.
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"
Show-Board; Click 150 500; Start-Sleep 3; Shot '1-tap-execute'; Log | Select-Object -Last 4; '--'
Show-Board; Wheel 150 500 -1; Shot '2-scrolled'; Click 150 650; Start-Sleep 3; Shot '3-tap-openurl'; Log | Select-Object -Last 4; '--'
Show-Board; Wheel 150 500 10; Click 249 431; Start-Sleep 2; Shot '4-menu'; Keys 0x1B
$t = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize'; Set-ItemProperty $t AppsUseLightTheme 0 -Type DWord; Set-ItemProperty $t SystemUsesLightTheme 0 -Type DWord
Add-Type -Namespace Probe -Name Set -MemberDefinition '[DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern System.IntPtr SendMessageTimeout(System.IntPtr w, uint m, System.IntPtr a, string b, uint f, uint t, out System.IntPtr r);'
$r = [IntPtr]::Zero; [void][Probe.Set]::SendMessageTimeout([IntPtr]0xffff, 0x1A, [IntPtr]::Zero, 'ImmersiveColorSet', 2, 3000, [ref]$r); Start-Sleep 2
Show-Board; Start-Sleep 3; Shot '5-dark'; Wheel 150 500 -10; Shot '6-dark-below'; Log | Select-Object -Last 6
