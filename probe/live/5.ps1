# Round 5: light again; the login with the board closed: does the app hand its cards over, is the board right at its next opening?
param([string]$Out, [string]$Probe)
. "$Probe\store\lib.ps1"; . "$Probe\store\app.ps1"; "$(Get-Date)"; $p = Get-AppxPackage *StudiumAutopilot*; Down
$k = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize'; Set-ItemProperty $k AppsUseLightTheme 1; Set-ItemProperty $k SystemUsesLightTheme 1
Add-Type 'using System; using System.Runtime.InteropServices; public class Tl { [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern IntPtr SendMessageTimeout(IntPtr h, uint m, IntPtr w, string l, uint f, uint t, out IntPtr r); public static void Say() { IntPtr r; SendMessageTimeout((IntPtr)0xffff, 0x1A, IntPtr.Zero, "ImmersiveColorSet", 2, 3000, out r); } }'; [Tl]::Say(); Start-Sleep 2
$from = Get-Date; if (-not (App)) { Start-App }; Start-Process "shell:AppsFolder\$($p.PackageFamilyName)!StudiumAutopilot"; Start-Sleep 3; Steps; Start-Sleep 15; Shot '1-app'; Copy-Item $file $Out; '== started'; Starts $from
Keys 0x5B, 0x57; Start-Sleep 2; Shot '2-first-opening'; Start-Sleep 6; [void][Probe.Mouse]::SetCursorPos(1500, 1200); Start-Sleep 1; Shot '3-light'; Down; '== all starts'; Starts $from
Start-Process 'studiumautopilot://einstellungen/darstellung'; Start-Sleep 5; Shot '4-ready-row'; Start-Process 'studiumautopilot://'; Start-Sleep 3
