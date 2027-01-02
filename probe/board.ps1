# Installs the signed package, lets the "app" write its entries and go, then opens the widget board and its picker.
param([string]$Package, [string]$Out)
New-Item -ItemType Directory -Force $Out | Out-Null; . "$PSScriptRoot\screen.ps1"
Get-Process | ? { $_.MainWindowTitle -match 'Microsoft account' -or $_.ProcessName -match 'WWAHost|UserOOBE|CloudExperience|SystemPropert|^wsl|WindowsTerminal|OpenConsole' } | % { "closing $($_.ProcessName)"; Stop-Process $_ -Force -ErrorAction SilentlyContinue }
Import-Certificate "$Package\probe.cer" -CertStoreLocation Cert:\LocalMachine\TrustedPeople | Out-Null
Add-AppxPackage "$Package\probe.msix" -ErrorAction Stop; $p = Get-AppxPackage Probe.Widgets; "$($p.PackageFullName) $($p.SignatureKind) $($p.Status)"
Invoke-CommandInDesktopPackage -PackageFamilyName $p.PackageFamilyName -AppId App -Command "$($p.InstallLocation)\widgets.exe" -Args "write `"$($p.InstallLocation)\entries.json`""
Start-Sleep 3; Get-ChildItem "$env:LOCALAPPDATA\Packages\$($p.PackageFamilyName)\LocalCache\Roaming" -Recurse -File -ErrorAction SilentlyContinue | % FullName
function Board { [Windows.Automation.AutomationElement]::RootElement.FindAll('Children', [Windows.Automation.Condition]::TrueCondition) | ? { (Get-Process -Id $_.Current.ProcessId -ErrorAction SilentlyContinue).ProcessName -match 'widget' } | Select-Object -First 1 }
function Names { $b = Board; if (-not $b) { 'no board window'; return }; foreach ($e in $b.FindAll('Descendants', [Windows.Automation.Condition]::TrueCondition)) { $c = $e.Current; if ($c.Name) { "  $($c.ControlType.ProgrammaticName -replace 'ControlType.') '$($c.Name)' $($c.BoundingRectangle)" } } }
function Press($pattern) { $b = Board; if (-not $b) { "no board for $pattern"; return }; foreach ($e in $b.FindAll('Descendants', [Windows.Automation.Condition]::TrueCondition)) { if ($e.Current.Name -match $pattern -and $e.Current.BoundingRectangle.Width -gt 0) { $r = $e.Current.BoundingRectangle; "press '$($e.Current.Name)' $r"; Click ([int]($r.X + $r.Width / 2)) ([int]($r.Y + $r.Height / 2)); return } }; "nothing matches $pattern" }
function Open { if (-not (Board)) { 'opening the board'; Keys 0x5B, 0x57; Start-Sleep 4 } }
function Until($pattern, $seconds) { $t = [Diagnostics.Stopwatch]::StartNew(); while ($t.Elapsed.TotalSeconds -lt $seconds) { Open; if ((Names) -match $pattern) { "'$pattern' after $([int]$t.Elapsed.TotalSeconds) s"; return }; if ([int]$t.Elapsed.TotalSeconds % 20 -lt 3) { Shot "wait-$([int]$t.Elapsed.TotalSeconds)" }; Start-Sleep 2 }; "no '$pattern' in $seconds s" }
(New-Object -ComObject Shell.Application).MinimizeAll(); Start-Sleep 2; Open; Until "Button 'Install'|Add widget" 60; if ((Names) -match "Button 'Install'") { Press '^Install$'; Start-Sleep 5; Shot '0-installing'; Names | Select-Object -First 12; Until 'Add widget|Get started|Sign in|Continue|Retry|Try again' 120 }; Get-AppxPackage *Widget* | % { "$($_.Name) $($_.Version)" }; Shot '1-board'; 'board:'; Names | Select-Object -First 70
if (-not ((Names) -match 'Add widget')) { 'top window: ' + [Windows.Automation.AutomationElement]::FocusedElement.Current.Name; Get-Process | ? MainWindowTitle | % { "  $($_.ProcessName) '$($_.MainWindowTitle)'" } }
Press 'Add widget'; Until 'Frist Probe' 15; Shot '2-picker'; 'picker:'; Names | Select-Object -First 90
foreach ($w in 'Frist Probe', 'Link Probe', 'Alt Probe', 'Klein Kontrolle') { Press $w; Start-Sleep 2; Press '^Pin'; Start-Sleep 3; Shot "3-$($w -replace ' ')"; if (-not ((Names) -match '^  \w+ .Pin')) { Press 'Add widget'; Start-Sleep 3 } }
Shot '4-after'; 'after:'; Names | Select-Object -First 90
'msedgewebview2: ' + @(Get-Process msedgewebview2 -ErrorAction SilentlyContinue).Count
'provider log:'; Get-Content C:\ProgramData\sa-probe\provider.log -ErrorAction SilentlyContinue
Get-WinEvent -FilterHashtable @{ LogName = 'Application'; Level = 2; StartTime = (Get-Date).AddMinutes(-5) } -MaxEvents 5 -ErrorAction SilentlyContinue | % { $_.Message.Substring(0, [Math]::Min(300, $_.Message.Length)) }
