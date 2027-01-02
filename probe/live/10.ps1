# Verifier round 10: dark; then links that arrive while the app is closing (the merge of #285 and #298).
param([string]$Out, [string]$Probe)
. "$Probe\store\lib.ps1"; . "$Probe\store\app.ps1"; . "$Probe\store\film.ps1"; "$(Get-Date)"; Down
$k = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize'
Add-Type 'using System; using System.Runtime.InteropServices; public class Tz { [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern IntPtr SendMessageTimeout(IntPtr h, uint m, IntPtr w, string l, uint f, uint t, out IntPtr r); public static void Say() { IntPtr r; SendMessageTimeout((IntPtr)0xffff, 0x1A, IntPtr.Zero, "ImmersiveColorSet", 2, 3000, out r); } }'
Set-ItemProperty $k AppsUseLightTheme 0; Set-ItemProperty $k SystemUsesLightTheme 0; [Tz]::Say(); Start-Sleep 2; Up; Start-Sleep 3; Shot '0-dark'; Down
Set-ItemProperty $k AppsUseLightTheme 1; Set-ItemProperty $k SystemUsesLightTheme 1; [Tz]::Say()
function Main { Get-Process | ? { $_.Path -like 'C:\store*Studium Autopilot.exe' -and $_.MainWindowHandle -ne 0 } | Select-Object -First 1 }
function Apps { @(Get-Process | ? { $_.Path -like 'C:\store*Studium Autopilot.exe' }).Count }
'== starts since 10:08'; Starts (Get-Date '2026-11-16 10:08'); if (-not (App)) { Start-App }
# How long it stays after its window is gone.
$m = Main; $t = Get-Date; [void]$m.CloseMainWindow(); while (-not $m.HasExited -and ((Get-Date) - $t).TotalSeconds -lt 15) { Start-Sleep -Milliseconds 20; if (-not $gone -and -not (App)) { $gone = ((Get-Date) - $t).TotalMilliseconds } }; "window gone after $gone ms, process after $(((Get-Date) - $t).TotalMilliseconds) ms"
foreach ($c in @(@('plain','studiumautopilot://termine/ilias%3Aexc%2F5310130%2Fsubmission%2F1b6e9c7f%2F2026-11-18'), @('query','studiumautopilot://termine?ab=laeuft'))) {
  Start-App; $m = Main; $t = Get-Date; [void]$m.CloseMainWindow(); while (App) { Start-Sleep -Milliseconds 10; if (((Get-Date) - $t).TotalSeconds -gt 8) { break } }
  "$($c[0]): window gone after $(((Get-Date) - $t).TotalMilliseconds) ms, process there: $(-not $m.HasExited)"; Start-Process $c[1]; Start-Sleep 11
  "$($c[0]): app there: $([bool](App)), processes $(Apps), front '$([Fg]::Title())'"; Shot "1-$($c[0])" ; if (App) { [void](Main).CloseMainWindow(); Start-Sleep 5 } }
Start-App; "app there: $([bool](App))"
