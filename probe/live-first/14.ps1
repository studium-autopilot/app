# Round 14: the program asks itself: its interface, its packing, the metadata; with the file in the root and without it.
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"
Get-Process widgets -ErrorAction SilentlyContinue | ? { $_.Path -like 'C:\*real*' } | Stop-Process -Force; Start-Sleep 1
& "$Probe\real\install.ps1" -Probe $Probe -Source debug -Manifest "$Probe\real\full.xml" | Select-Object -First 1; $f = (Get-AppxPackage Probe.Real).PackageFamilyName
foreach ($how in 'with', 'without') { "== $how the metadata file"; if ($how -eq 'without') { Rename-Item C:\real\Microsoft.Windows.Widgets.winmd away.txt }
  Remove-Item C:\ProgramData\sa-probe\real.log -ErrorAction SilentlyContinue; Invoke-CommandInDesktopPackage -PackageFamilyName $f -AppId App -Command C:\real\app\widgets.exe -Args 'self'; Start-Sleep 3; Get-Content C:\ProgramData\sa-probe\real.log | % { $_.Substring(0, [Math]::Min(600, $_.Length)) } }
Rename-Item C:\real\away.txt Microsoft.Windows.Widgets.winmd
