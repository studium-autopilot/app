# Store package, round 3: why the app didn't start; the board's typeface as the browser sets it.
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"; $p = Get-AppxPackage *StudiumAutopilot*
([xml](Get-Content C:\store\AppxManifest.xml)).Package.Applications.Application | % { "$($_.Id) $($_.Executable) $($_.EntryPoint)" }; Get-ChildItem C:\store\app -Filter *.exe | % { "  $($_.Name) $($_.Length)" }
Clear-Desk; $aumid = "$($p.PackageFamilyName)!$(([xml](Get-Content C:\store\AppxManifest.xml)).Package.Applications.Application.Id)"; $aumid
& explorer.exe "shell:AppsFolder\$aumid"; Start-Sleep 20; Shot '1-app'; Get-Process | ? { $_.Path -like 'C:\store*' } | % { "runs $($_.ProcessName) $($_.MainWindowTitle)" }
Get-WinEvent -FilterHashtable @{ LogName = 'Application', 'Microsoft-Windows-TWinUI/Operational', 'Microsoft-Windows-AppModel-Runtime/Admin'; StartTime = (Get-Date).AddMinutes(-8); Level = 1, 2, 3 } -ErrorAction SilentlyContinue | Select-Object -First 8 | % { "$($_.TimeCreated) $($_.Id) $($_.Message.Substring(0, [Math]::Min(300, $_.Message.Length)))" }
'== widths'; $e = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"; $s = Start-Process $e -ArgumentList "--headless --user-data-dir=C:\edgetest --dump-dom file:///$($Probe -replace '\\', '/')/store/width.html" -RedirectStandardOutput "$Out\width.txt" -PassThru; [void]$s.WaitForExit(25000); Get-Content "$Out\width.txt" -Encoding UTF8 | ? { $_ -notmatch '<script|const ' } | Select-Object -First 70
'== the app''s window'; $w = [Windows.Automation.AutomationElement]::RootElement.FindAll('Children', $all) | ? { $_.Current.Name -match 'Studium Autopilot' }; Names $w | Select-Object -First 60
Get-ChildItem "$env:LOCALAPPDATA\Packages\$($p.PackageFamilyName)\LocalCache" -Recurse -Depth 4 -ErrorAction SilentlyContinue | % { "  $($_.FullName -replace '.*LocalCache')" } | Select-Object -First 30
