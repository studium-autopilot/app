# Pictures, round 3: the app's first steps, the demo's login, its cards.
param([string]$Out, [string]$Probe)
. "$Probe\store\lib.ps1"; "$(Get-Date)"; Down; [void](Names (App)); Start-Sleep 2; function Has($p) { [bool](@(Names (App)) -match $p) }
Press '^Los geht' (App); Start-Sleep 2; Press '^Studiengang suchen' (App); Start-Sleep 1; [Windows.Forms.SendKeys]::SendWait('Economics and Business'); Start-Sleep 2; Press '^B\.Sc\. Economics and Busi' (App); Start-Sleep 1
foreach ($i in 1..7) { if (Has 'Edit .Benutzername') { break }; Press '^Weiter$' (App); Start-Sleep 2 }
$e = Elements (App) | ? { $_.Current.ControlType.ProgrammaticName -match 'Edit' }; foreach ($one in $e) { $r = $one.Current.BoundingRectangle; Click ([int]($r.X + 60)) ([int]($r.Y + $r.Height / 2)); Start-Sleep 1; [Windows.Forms.SendKeys]::SendWait('demo'); Start-Sleep 1 }
Press '^Verbinden$' (App); Start-Sleep 20; Shot '1-app'; Copy-Item $file $Out; Get-Process widgets -ErrorAction SilentlyContinue | ? { $_.Path -like 'C:\store*' } | Stop-Process -Force
Up; Start-Sleep 6; [void][Probe.Mouse]::SetCursorPos(1500, 1200); Start-Sleep 2; Shot '2-light'; Wheel 190 1000 -6; Start-Sleep 2; Shot '3-light-below'; Wheel 190 1000 30; Down
