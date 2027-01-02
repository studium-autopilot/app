# Round 12: ours with a log of every call and error.
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"
function Up { for ($i = 0; $i -lt 3; $i++) { $b = Board; if ($b -and $b.Current.BoundingRectangle.Y -lt 100) { return }; Keys 0x5B, 0x57; Start-Sleep 4 } }
Up; Press '^Close$' (Board); Keys 0x5B, 0x57; Start-Sleep 1
Get-Process widgets -ErrorAction SilentlyContinue | ? { $_.Path -like 'C:\*real*' } | Stop-Process -Force; Start-Sleep 1
& "$Probe\real\install.ps1" -Probe $Probe -Source debug -Manifest "$Probe\real\full.xml"; Clear-Desk; Up; Start-Sleep 8; Shot '1-top'
Get-Content C:\ProgramData\sa-probe\real.log -ErrorAction SilentlyContinue | Select-Object -First 60 | % { $_.Substring(0, [Math]::Min(700, $_.Length)) }
