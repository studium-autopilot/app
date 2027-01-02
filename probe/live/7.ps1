# Round 7: what the board asks for a card below its visible part.
param([string]$Out, [string]$Probe)
. "$Probe\store\lib.ps1"; Down; function Mine { Get-Process widgets -ErrorAction SilentlyContinue | ? { $_.Path -like 'C:\store*' } | Stop-Process -Force; Start-Sleep 1 }
$n = 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319'; $g = 'C:\Windows\Microsoft.NET\assembly\GAC_MSIL'
$refs = @("$n\System.Runtime.WindowsRuntime.dll", 'C:\store\Microsoft.Windows.Widgets.winmd') + @('System.Runtime', 'System.Runtime.InteropServices.WindowsRuntime' | % { (Get-ChildItem "$g\$_" -Recurse -Filter "$_.dll")[0].FullName }) + @('Windows.Data', 'Windows.Foundation' | % { "C:\Windows\System32\WinMetadata\$_.winmd" })
& "$n\csc.exe" /nologo /target:winexe /platform:x64 "/out:C:\out\final.exe" ($refs | % { "/r:$_" }) "$Probe\store\Final.cs"; "compiled $LASTEXITCODE"; foreach ($i in 1..8) { Mine; try { Copy-Item C:\out\final.exe C:\store\app\widgets.exe -Force -ErrorAction Stop; 'in place'; break } catch { } }
Set-Service w32time -StartupType Disabled -ErrorAction SilentlyContinue; Stop-Service w32time -Force -ErrorAction SilentlyContinue; Set-Date '2026-11-16 09:15' | Out-Null
$k = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize'; Set-ItemProperty $k AppsUseLightTheme 1; Set-ItemProperty $k SystemUsesLightTheme 1
Add-Type 'using System; using System.Runtime.InteropServices; public class Th { [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern IntPtr SendMessageTimeout(IntPtr h, uint m, IntPtr w, string l, uint f, uint t, out IntPtr r); public static void Say() { IntPtr r; SendMessageTimeout((IntPtr)0xffff, 0x1A, IntPtr.Zero, "ImmersiveColorSet", 2, 3000, out r); } }'; [Th]::Say(); Start-Sleep 3
Copy-Item C:\out\3\windows-widgets.json $file -Force; Up; Start-Sleep 5; [void][Probe.Mouse]::SetCursorPos(1500, 1200); Start-Sleep 1; Shot '1-open'; Wheel 190 1000 -6; [void][Probe.Mouse]::SetCursorPos(1500, 1200); Start-Sleep 2; Shot '2-scrolled'; "$(Get-Date)"
Down; "runs: $(@(Get-Process widgets | ? { $_.Path -like 'C:\store*' }).Count)"; Start-Sleep 36; "35 s after closing: $(@(Get-Process widgets | ? { $_.Path -like 'C:\store*' }).Count)"
'== a tap with the app minimised'; Up; Wheel 190 1000 30; Start-Sleep 2; Click 150 560; Start-Sleep 5; "in front: '$([Fg]::Title())'"; Shot '3-tap'
