function Has($p) { [bool](@(Names (App)) -match $p) }
function Install { $k = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\AppModelUnlock'; New-Item -Force $k | Out-Null; Set-ItemProperty $k AllowDevelopmentWithoutDevLicense 1 -Type DWord
  & robocopy.exe \\host.lan\Data\in\pkg\store C:\store /E /XF AppxBlockMap.xml '[Content_Types].xml' AppxSignature.p7x /NFL /NDL /NJH /NP | Select-Object -Last 1
  try { Add-AppxPackage -Register C:\store\AppxManifest.xml -ErrorAction Stop } catch { "$_" }; $script:p = Get-AppxPackage *StudiumAutopilot*; "$($p.PackageFullName) $($p.Status)" }
function Start-App { Start-Process "shell:AppsFolder\$($p.PackageFamilyName)!StudiumAutopilot"; foreach ($i in 1..60) { if (App) { break }; Start-Sleep 1 }; "window after $i s"; Start-Sleep 8 }
function Steps { [void](Names (App)); Start-Sleep 2; foreach ($i in 1..6) { if (Has 'Studiengang suchen') { break }; Press '^Los geht' (App); Start-Sleep 3 }; Press '^Studiengang suchen' (App); Start-Sleep 1; [Windows.Forms.SendKeys]::SendWait('Economics and Business'); Start-Sleep 2; Press '^B\.Sc\. Economics and Busi' (App); Start-Sleep 1
  foreach ($i in 1..7) { if (Has 'Edit .Benutzername') { break }; Press '^Weiter$' (App); Start-Sleep 2 }
  $e = Elements (App) | ? { $_.Current.ControlType.ProgrammaticName -match 'Edit' }; foreach ($one in $e) { $r = $one.Current.BoundingRectangle; Click ([int]($r.X + 60)) ([int]($r.Y + $r.Height / 2)); Start-Sleep 1; [Windows.Forms.SendKeys]::SendWait('demo'); Start-Sleep 1 }
  Press '^Verbinden$' (App) }
function Close-App { Get-Process | ? { $_.Path -like 'C:\store*' } | Stop-Process -Force -ErrorAction SilentlyContinue; Start-Sleep 2 }
function Starts($from) { Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = 4688; StartTime = $from } -ErrorAction SilentlyContinue | % { $x = [xml]$_.ToXml(); $d = @{}; $x.Event.EventData.Data | % { $d[$_.Name] = $_.'#text' }; if ($d.NewProcessName -match 'widgets\.exe$' -and $d.NewProcessName -match 'store') { "$($_.TimeCreated.ToString('HH:mm:ss.fff')) $($d.CommandLine) <- $($d.ParentProcessName)" } } | Sort-Object }
