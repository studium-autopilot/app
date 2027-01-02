# Pictures, round 4: dark.
param([string]$Out, [string]$Probe)
. "$Probe\store\lib.ps1"; $k = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize'; Set-ItemProperty $k AppsUseLightTheme 0; Set-ItemProperty $k SystemUsesLightTheme 0
Add-Type 'using System; using System.Runtime.InteropServices; public class Th { [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern IntPtr SendMessageTimeout(IntPtr h, uint m, IntPtr w, string l, uint f, uint t, out IntPtr r); public static void Say() { IntPtr r; SendMessageTimeout((IntPtr)0xffff, 0x1A, IntPtr.Zero, "ImmersiveColorSet", 2, 3000, out r); } }'; [Th]::Say(); Start-Sleep 5
Down; Up; Start-Sleep 8; [void][Probe.Mouse]::SetCursorPos(1500, 1200); Start-Sleep 2; Shot '1-dark'; Wheel 190 1000 -6; Start-Sleep 2; Shot '2-dark-below'; Wheel 190 1000 30
