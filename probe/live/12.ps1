# Verifier round 12: how long widgets.exe stays after the board is closed: plainly, and after a theme change with the board open.
param([string]$Out, [string]$Probe)
. "$Probe\store\lib.ps1"; . "$Probe\store\app.ps1"; "$(Get-Date)"; Down
function Ours { @(Get-Process widgets -ErrorAction SilentlyContinue | ? { $_.Path -like 'C:\store*' }) }
function Wait-End($name, $max) { $t = Get-Date; while ((Ours).Count -and ((Get-Date) - $t).TotalSeconds -lt $max) { Start-Sleep -Milliseconds 500 }; "$name`: after $([int]((Get-Date) - $t).TotalSeconds) s running $((Ours).Count), board $(Seen)" }
"before: $((Ours).Count)"; Up; Start-Sleep 4; "open: $((Ours).Count)"; Down; Wait-End 'plain' 50
$k = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize'
Add-Type 'using System; using System.Runtime.InteropServices; public class Tq { [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern IntPtr SendMessageTimeout(IntPtr h, uint m, IntPtr w, string l, uint f, uint t, out IntPtr r); public static void Say() { IntPtr r; SendMessageTimeout((IntPtr)0xffff, 0x1A, IntPtr.Zero, "ImmersiveColorSet", 2, 3000, out r); } }'
Up; Start-Sleep 3; Set-ItemProperty $k AppsUseLightTheme 0; Set-ItemProperty $k SystemUsesLightTheme 0; [Tq]::Say(); Start-Sleep 3; Set-ItemProperty $k AppsUseLightTheme 1; Set-ItemProperty $k SystemUsesLightTheme 1; [Tq]::Say(); Start-Sleep 1; Down; Wait-End 'theme' 60
