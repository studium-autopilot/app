# Round 13: the service restarted, old pins of ours unpinned by the package's removal, one fresh pin, and every log about widgets.
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"
function Up { for ($i = 0; $i -lt 3; $i++) { $b = Board; if ($b -and $b.Current.BoundingRectangle.Y -lt 100) { return }; Keys 0x5B, 0x57; Start-Sleep 4 } }
function Real($n = 30) { Get-Content C:\ProgramData\sa-probe\real.log -ErrorAction SilentlyContinue | Select-Object -Last $n | % { '  ' + $_.Substring(0, [Math]::Min(800, $_.Length)) } }
function Restart-Board { Get-Process Widgets, WidgetService -ErrorAction SilentlyContinue | ? { $_.Path -notlike 'C:\*fx*' } | Stop-Process -Force; Start-Sleep 2 }
"manifest has the classes: $((Get-Content C:\real\AppxManifest.xml -Raw) -match 'inProcessServer')"
'== asked from here'; try { $o = [Activator]::CreateInstance([Type]::GetTypeFromCLSID('3E9C1F52-6B7A-4D0C-A8E4-91D5C2B7F036')); 'made' } catch { "$_" }; Real
'== the board after a restart'; Restart-Board; Clear-Desk; Up; Start-Sleep 8; Shot '1-restarted'; Real
'== removed, seen without it, added again'; Get-AppxPackage Probe.Real | Remove-AppxPackage; Start-Sleep 2; Up; Start-Sleep 3; Shot '2-without'; Restart-Board
& "$Probe\real\install.ps1" -Probe $Probe -Source debug -Manifest "$Probe\real\full.xml" | Out-Null; Up; Start-Sleep 4; Shot '3-again'
Wheel 150 500 20; Click 255 135; Start-Sleep 4; Press '^Studium Autopilot$' (Board); Start-Sleep 1; Press '^Page 3$' (Board); Start-Sleep 1; Press '^Pin$' (Board); Start-Sleep 5; Shot '4-pinned'; Real 40
'== logs'; Get-WinEvent -ListLog *widget*, *AppModel-Runtime* -ErrorAction SilentlyContinue | % { "$($_.LogName) $($_.RecordCount)"; if ($_.RecordCount) { Get-WinEvent -LogName $_.LogName -MaxEvents 12 | ? { $_.Message -match 'idget|Probe' } | % { "  $($_.TimeCreated.ToString('HH:mm:ss')) $($_.Id) $($_.Message.Substring(0, [Math]::Min(300, $_.Message.Length)))" } } }
