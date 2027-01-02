# Round 4: the film: taps with the app open, closed and minimised, then dark.
param([string]$Out, [string]$Probe)
. "$Probe\store\lib.ps1"; . "$Probe\store\app.ps1"; . "$Probe\store\film.ps1"; "$(Get-Date)"; Down; [void][Probe.Mouse]::SetCursorPos(1400, 1250); Film "$Out\film.mp4" 92
Keys 0x5B, 0x57; Start-Sleep 5; Tap 180 670; Start-Sleep 5; "1 front '$([Fg]::Title())' board $(Seen)"; Shot '1-deadline'
$r = (App).Current.BoundingRectangle; Tap ([int]($r.Right - 24)) ([int]($r.Y + 14)); Start-Sleep 3; "closed: $(-not (App))"
Keys 0x5B, 0x57; Start-Sleep 4; Tap 180 670; Start-Sleep 9; "2 front '$([Fg]::Title())' board $(Seen)"; Shot '2-deadline-closed'
Keys 0x5B, 0x57; Start-Sleep 4; Tap 180 290; Start-Sleep 5; "3 front '$([Fg]::Title())' board $(Seen)"; Shot '3-learn'
$r = (App).Current.BoundingRectangle; Tap ([int]($r.Right - 116)) ([int]($r.Y + 14)); Start-Sleep 2
Keys 0x5B, 0x57; Start-Sleep 4; Tap 500 310; Start-Sleep 4; "4 front '$([Fg]::Title())' board $(Seen)"; Shot '4-week'
$k = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize'; Set-ItemProperty $k AppsUseLightTheme 0; Set-ItemProperty $k SystemUsesLightTheme 0
Add-Type 'using System; using System.Runtime.InteropServices; public class Th { [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern IntPtr SendMessageTimeout(IntPtr h, uint m, IntPtr w, string l, uint f, uint t, out IntPtr r); public static void Say() { IntPtr r; SendMessageTimeout((IntPtr)0xffff, 0x1A, IntPtr.Zero, "ImmersiveColorSet", 2, 3000, out r); } }'; [Th]::Say(); Start-Sleep 3
Keys 0x5B, 0x57; Start-Sleep 7; Shot '5-dark'; [void]$film.WaitForExit(60000); (Get-Item "$Out\film.mp4").Length
