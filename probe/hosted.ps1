# GitHub's own Windows: package registered, app started once and gone, one reminder due 75 s later, then a click on it.
param([string]$Package, [string]$Out)
'{"task":15,"reminders":[{"tag":"A","after":75},{"tag":"later","after":8640000},{"tag":"cancelled","after":90}]}' | Set-Content "$Package\plan.json" -Encoding ascii
New-Item -ItemType Directory -Force $Out, C:\share | Out-Null
& "$Package\setup.ps1" -From $Package -Share C:\share
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
function Shot($n) { $b = [Windows.Forms.Screen]::PrimaryScreen.Bounds; $i = New-Object Drawing.Bitmap $b.Width, $b.Height; $g = [Drawing.Graphics]::FromImage($i); try { $g.CopyFromScreen(0, 0, 0, 0, $i.Size); $i.Save("$Out\$n.png") } catch { "no picture: $_" } }
"session: $((Get-Process -Id $PID).SessionId), explorer: $(@(Get-Process explorer -ErrorAction SilentlyContinue).Count)"
Add-Type 'using System; using System.Runtime.InteropServices; public class Hand { [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y); [DllImport("user32.dll")] public static extern void mouse_event(uint f, int x, int y, uint d, IntPtr e); [DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, uint f, IntPtr e); }'
function Click($x, $y) { [void][Hand]::SetCursorPos($x, $y); Start-Sleep -Milliseconds 500; [Hand]::mouse_event(2, 0, 0, 0, [IntPtr]::Zero); [Hand]::mouse_event(4, 0, 0, 0, [IntPtr]::Zero) }
function Centre { foreach ($k in 0x5B, 0x4E) { [Hand]::keybd_event($k, 0, 0, [IntPtr]::Zero) }; foreach ($k in 0x4E, 0x5B) { [Hand]::keybd_event($k, 0, 2, [IntPtr]::Zero) }; Start-Sleep 4 }
# This screen is always 1024 x 768: the bell in the notification centre switches "do not disturb" off.
Start-Sleep 8; Centre; Click 913 33; Start-Sleep 1; Shot '0-bell'; Centre
$log = 'C:\ProgramData\sa-probe\watch.log'; $end = (Get-Date).AddSeconds(150)
while ((Get-Date) -lt $end -and -not ((Get-Content $log -ErrorAction SilentlyContinue) -match 'shown \[[^\]]*A')) { Start-Sleep 1 }
Start-Sleep 2; Shot 'A-shown'; Click 820 660; Start-Sleep 12; Shot 'B-clicked'
if (-not ((Get-Content C:\ProgramData\sa-probe\app.log) -match 'activated')) { 'the banner led nowhere, now the notification centre'; Centre; Shot 'C-centre'; Click 790 275; Start-Sleep 12; Shot 'D-clicked' }
Copy-Item C:\ProgramData\sa-probe\*.log $Out; Get-ChildItem $Out\*.log | % { "--- $($_.Name)"; Get-Content $_ }
"--- notification settings"; Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\PushNotifications' -ErrorAction SilentlyContinue | Out-String
