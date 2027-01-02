# GitHub's own Windows: package registered, app started once and gone, one reminder due 75 s later, then a click on it.
param([string]$Package, [string]$Out)
'{"task":15,"reminders":[{"tag":"A","after":75},{"tag":"later","after":8640000},{"tag":"cancelled","after":90}]}' | Set-Content "$Package\plan.json" -Encoding ascii
New-Item -ItemType Directory -Force $Out, C:\share | Out-Null
& "$Package\setup.ps1" -From $Package -Share C:\share
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
function Shot($n) { $b = [Windows.Forms.Screen]::PrimaryScreen.Bounds; $i = New-Object Drawing.Bitmap $b.Width, $b.Height; $g = [Drawing.Graphics]::FromImage($i); try { $g.CopyFromScreen(0, 0, 0, 0, $i.Size); $i.Save("$Out\$n.png") } catch { "no picture: $_" } }
"session: $((Get-Process -Id $PID).SessionId), explorer: $(@(Get-Process explorer -ErrorAction SilentlyContinue).Count)"
$log = 'C:\ProgramData\sa-probe\watch.log'; $end = (Get-Date).AddSeconds(150)
while ((Get-Date) -lt $end -and -not ((Get-Content $log -ErrorAction SilentlyContinue) -match 'shown \[[^\]]*A')) { Start-Sleep 1 }
Start-Sleep 2; Shot 'A-shown'; Set-Content C:\share\click x; Start-Sleep 15; Shot 'B-clicked'
Copy-Item C:\ProgramData\sa-probe\*.log $Out; Get-ChildItem $Out\*.log | % { "--- $($_.Name)"; Get-Content $_ }
"--- notification settings"; Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\PushNotifications' -ErrorAction SilentlyContinue | Out-String
