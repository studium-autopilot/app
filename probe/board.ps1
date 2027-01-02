# Installs the signed package, lets the "app" write its entries and go, then opens the widget board and its picker.
param([string]$Package, [string]$Out, [string]$Way = 'winget')
New-Item -ItemType Directory -Force $Out | Out-Null; . "$PSScriptRoot\screen.ps1"
Get-Process | ? { $_.MainWindowTitle -match 'Microsoft account' -or $_.ProcessName -match 'WWAHost|UserOOBE|CloudExperience|SystemPropert|^wsl|WindowsTerminal|OpenConsole' } | % { "closing $($_.ProcessName)"; Stop-Process $_ -Force -ErrorAction SilentlyContinue }
Import-Certificate "$Package\probe.cer" -CertStoreLocation Cert:\LocalMachine\TrustedPeople | Out-Null
Add-AppxPackage "$Package\probe.msix" -ErrorAction Stop; $p = Get-AppxPackage Probe.Widgets; "$($p.PackageFullName) $($p.SignatureKind) $($p.Status)"
Invoke-CommandInDesktopPackage -PackageFamilyName $p.PackageFamilyName -AppId App -Command "$($p.InstallLocation)\widgets.exe" -Args "write `"$($p.InstallLocation)\entries.json`""
Start-Sleep 3; Get-ChildItem "$env:LOCALAPPDATA\Packages\$($p.PackageFamilyName)\LocalCache\Roaming" -Recurse -File -ErrorAction SilentlyContinue | % FullName
function Board { [Windows.Automation.AutomationElement]::RootElement.FindAll('Children', [Windows.Automation.Condition]::TrueCondition) | ? { (Get-Process -Id $_.Current.ProcessId -ErrorAction SilentlyContinue).ProcessName -match 'widget' } | Select-Object -First 1 }
function Names { $b = Board; if (-not $b) { 'no board window'; return }; foreach ($e in $b.FindAll('Descendants', [Windows.Automation.Condition]::TrueCondition)) { $c = $e.Current; if ($c.Name) { "  $($c.ControlType.ProgrammaticName -replace 'ControlType.') '$($c.Name)' $($c.BoundingRectangle)" } } }
function Press($pattern) { $b = Board; if (-not $b) { "no board for $pattern"; return }; foreach ($e in $b.FindAll('Descendants', [Windows.Automation.Condition]::TrueCondition)) { if ($e.Current.Name -match $pattern -and $e.Current.BoundingRectangle.Width -gt 0) { $r = $e.Current.BoundingRectangle; "press '$($e.Current.Name)' $r"; Click ([int]($r.X + $r.Width / 2)) ([int]($r.Y + $r.Height / 2)); return } }; "nothing matches $pattern" }
function Open { Get-Process wsl, WindowsTerminal -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue; if (-not (Board)) { 'opening the board'; Keys 0x5B, 0x57; Start-Sleep 4 } }
function Until($pattern, $seconds) { $t = [Diagnostics.Stopwatch]::StartNew(); while ($t.Elapsed.TotalSeconds -lt $seconds) { Open; if ((Names) -match $pattern) { "'$pattern' after $([int]$t.Elapsed.TotalSeconds) s"; return }; if ([int]$t.Elapsed.TotalSeconds % 20 -lt 3) { Shot "wait-$([int]$t.Elapsed.TotalSeconds)" }; Start-Sleep 2 }; "no '$pattern' in $seconds s" }
# The board needs Microsoft's Widgets Platform Runtime, which a fresh image lacks.
$id = '9N3RK8ZV2ZR8'; $winget = Join-Path (Get-AppxPackage Microsoft.DesktopAppInstaller).InstallLocation 'winget.exe'; $t = [Diagnostics.Stopwatch]::StartNew()
# GitHub's image switches off services that a Store install needs (0x800706d9: no endpoint). Only on this throwaway machine.
foreach ($n in 'mpssvc', 'BFE', 'wuauserv', 'UsoSvc', 'DoSvc', 'BITS', 'InstallService', 'ClipSVC', 'AppXSvc', 'WaaSMedicSvc') {
  $sv = Get-Service $n -ErrorAction SilentlyContinue; if (-not $sv) { "service ${n}: none"; continue }; $was = "$($sv.Status)/$($sv.StartType)"
  if ($sv.StartType -eq 'Disabled') { Set-Service $n -StartupType Manual -ErrorAction SilentlyContinue; if ((Get-Service $n).StartType -eq 'Disabled') { Set-ItemProperty "HKLM:\SYSTEM\CurrentControlSet\Services\$n" Start 3 -ErrorAction SilentlyContinue } }
  if ($sv.Status -ne 'Running') { Start-Service $n -ErrorAction SilentlyContinue }; "service ${n}: $was -> $((Get-Service $n).Status)" }
Get-ItemProperty 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\WindowsUpdate', 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\WindowsUpdate\AU', 'HKLM:\SOFTWARE\Policies\Microsoft\WindowsStore' -ErrorAction SilentlyContinue | Select-Object * -ExcludeProperty PS* | Format-List | Out-String
# The image's own policies cut Windows off from Microsoft's update servers, and with them the Store's downloads.
$wu = 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\WindowsUpdate'
Remove-ItemProperty $wu DoNotConnectToWindowsUpdateInternetLocations, DisableWindowsUpdateAccess -ErrorAction SilentlyContinue; "policies left: $((Get-ItemProperty $wu -ErrorAction SilentlyContinue).PSObject.Properties.Name -match 'Connect|Disable')"; "hosts: $((Get-Content C:\Windows\System32\drivers\etc\hosts) -match 'microsoft|update')"
Restart-Service wuauserv, UsoSvc -Force -ErrorAction SilentlyContinue; Start-Sleep 3
if ($Way -match 'winget') {
  'winget show:'; & $winget show --id $id --source msstore --accept-source-agreements --disable-interactivity 2>&1 | ? { $_ -match '\w' } | Select-Object -First 14
  'winget install:'; & $winget install --id $id --source msstore --accept-source-agreements --accept-package-agreements --disable-interactivity 2>&1 | ? { $_ -match '[a-z]{3}' } | Select-Object -Last 6 }
if ($Way -match 'api') {
  try { $m = [Windows.ApplicationModel.Store.Preview.InstallControl.AppInstallManager, Windows.ApplicationModel.Store.Preview, ContentType = WindowsRuntime]::new()
    Add-Type -AssemblyName System.Runtime.WindowsRuntime
    $as = [System.WindowsRuntimeSystemExtensions].GetMethods() | ? { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
    $type = [Windows.ApplicationModel.Store.Preview.InstallControl.AppInstallItem, Windows.ApplicationModel.Store.Preview, ContentType = WindowsRuntime]
    $task = $as.MakeGenericMethod($type).Invoke($null, @($m.StartAppInstallAsync($id, '', $false, $false))); [void]$task.Wait(30000); $item = $task.Result; "store item: $($item.PackageFamilyName) $($item.ProductId)"
    foreach ($n in 1..30) { $st = $item.GetCurrentStatus(); if ($n % 5 -eq 1) { "  $($st.InstallState) $($st.PercentComplete) % $($st.ErrorCode)" }; if ("$($st.InstallState)" -match 'Completed|Error|Canceled') { break }; Start-Sleep 2 } } catch { "api failed: $($_.Exception.GetBaseException().Message)" } }
if (-not (Get-AppxPackage Microsoft.WidgetsPlatformRuntime)) { foreach ($l in 'Microsoft-Windows-Store/Operational', 'Microsoft-Windows-WindowsUpdateClient/Operational', 'Microsoft-Windows-AppXDeploymentServer/Operational') { Get-WinEvent -LogName $l -MaxEvents 60 -ErrorAction SilentlyContinue | ? { $_.Level -le 3 -and $_.Message -match '0x|8007' } | Select-Object -First 5 | % { "$l $($_.Id): $($_.Message.Substring(0, [Math]::Min(260, $_.Message.Length)) -replace '\s+', ' ')" } } }
"after $([int]$t.Elapsed.TotalSeconds) s: " + ((Get-AppxPackage *Widget* | % { "$($_.Name) $($_.Version)" }) -join ', ')
(New-Object -ComObject Shell.Application).MinimizeAll(); Start-Sleep 2; Open; Until "Button 'Install'|Add widget" 60; if ((Names) -match "Button 'Install'") { $b = (Board).FindFirst('Descendants', (New-Object Windows.Automation.AndCondition (New-Object Windows.Automation.PropertyCondition ([Windows.Automation.AutomationElement]::NameProperty, 'Install')), (New-Object Windows.Automation.PropertyCondition ([Windows.Automation.AutomationElement]::ControlTypeProperty, [Windows.Automation.ControlType]::Button)))); try { $b.GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke(); 'invoked Install' } catch { "invoke: $_" }; Start-Sleep 5; Shot '0-installing'; Names | Select-Object -First 12; Until 'Add widget|Get started|Sign in|Continue|Retry|Try again' $(if ($Way -match 'vm') { 240 } else { 60 }) }; Get-AppxPackage *Widget* | % { "$($_.Name) $($_.Version)" }; Shot '1-board'; 'board:'; Names | Select-Object -First 70
if (-not ((Names) -match 'Add widget')) { 'top window: ' + [Windows.Automation.AutomationElement]::FocusedElement.Current.Name; Get-Process | ? MainWindowTitle | % { "  $($_.ProcessName) '$($_.MainWindowTitle)'" } }
Press 'Add widget'; Until 'Frist Probe' 15; Shot '2-picker'; 'picker:'; Names | Select-Object -First 90
foreach ($w in 'Frist Probe', 'Link Probe', 'Alt Probe', 'Klein Kontrolle') { Press $w; Start-Sleep 2; Press '^Pin'; Start-Sleep 3; Shot "3-$($w -replace ' ')"; if (-not ((Names) -match '^  \w+ .Pin')) { Press 'Add widget'; Start-Sleep 3 } }
Shot '4-after'; 'after:'; Names | Select-Object -First 90
'msedgewebview2: ' + @(Get-Process msedgewebview2 -ErrorAction SilentlyContinue).Count
'provider log:'; Get-Content C:\ProgramData\sa-probe\provider.log -ErrorAction SilentlyContinue
Get-WinEvent -FilterHashtable @{ LogName = 'Application'; Level = 2; StartTime = (Get-Date).AddMinutes(-5) } -MaxEvents 5 -ErrorAction SilentlyContinue | % { $_.Message.Substring(0, [Math]::Min(300, $_.Message.Length)) }
