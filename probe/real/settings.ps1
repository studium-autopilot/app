# Does Windows 11's page for the app offer "Background apps permissions"? Opens Settings › Apps › Installed apps › the app › Advanced options.
param([string]$Package, [string]$Out)
New-Item -ItemType Directory -Force $Out, C:\share | Out-Null
Stop-Process -Name WWAHost, wsl, WindowsTerminal -Force -ErrorAction SilentlyContinue
& "$Package\setup.ps1" -From $Package -Share C:\share | Select-Object -Last 1
. C:\probe\lib.ps1
Add-Type -AssemblyName System.Windows.Forms, System.Drawing, UIAutomationClient, UIAutomationTypes
function Shot($n) { $b = [Windows.Forms.Screen]::PrimaryScreen.Bounds; $i = New-Object Drawing.Bitmap $b.Width, $b.Height; $g = [Drawing.Graphics]::FromImage($i); try { $g.CopyFromScreen(0, 0, 0, 0, $i.Size); $i.Save("$Out\$n.png") } catch { "no picture: $_" } }
Open-App '/einstellungen/mitteilungen'; C:\probe\node.exe C:\probe\drive.mjs plan A=7200 B=86400; Start-Sleep 3
$A = [Windows.Automation.AutomationElement]; $T = [Windows.Automation.Condition]::TrueCondition
function Page { $A::RootElement.FindAll('Children', $T) | ? { $_.Current.Name -eq 'Settings' } | Select-Object -First 1 }
function Texts { (Page).FindAll('Descendants', $T) | % { $_.Current.Name } | ? { $_ } | Select-Object -Unique }
function Press($name) { foreach ($e in (Page).FindAll('Descendants', $T)) { if ($e.Current.Name -like $name) { foreach ($p in $e.GetSupportedPatterns()) { if ($p.ProgrammaticName -match '^(Invoke|ExpandCollapse)') { $q = $e.GetCurrentPattern($p); if ($q.Invoke) { $q.Invoke() } else { $q.Expand() }; return "pressed $($e.Current.Name)" } } } }; "nothing to press: $name" }
foreach ($uri in "ms-settings:appsfeatures-app?$family", 'ms-settings:appsfeatures') {
  Start-Process $uri; Start-Sleep 8; Shot "settings-$(($uri -split '[:?]')[1])"; "--- $uri"; (Texts) -join ' | '
  if ((Texts) -match 'Background') { break } }
if (-not ((Texts) -match 'Background')) {
  foreach ($e in (Page).FindAll('Descendants', $T)) { if ($e.Current.ControlType.ProgrammaticName -match 'Edit' -and $e.Current.Name -match 'Search apps') { $e.GetCurrentPattern([Windows.Automation.ValuePattern]::Pattern).SetValue('Studium') } }
  Start-Sleep 3; Shot 'list'; Press 'More options*'; Start-Sleep 2; Shot 'more'
  foreach ($e in $A::RootElement.FindAll('Descendants', (New-Object Windows.Automation.PropertyCondition($A::NameProperty, 'Advanced options')))) { try { $e.GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke() } catch { } }
  Start-Sleep 5; Shot 'advanced'; '--- advanced options'; (Texts) -join ' | ' }
'--- registry'; Get-ChildItem HKCU:\Software\Microsoft\Windows\CurrentVersion\BackgroundAccessApplications -ErrorAction SilentlyContinue | % { $_.PSChildName; $_ | Get-ItemProperty | Select-Object Disabled*, Sleep* | Out-String }
Copy-Item "$d\*.log" $Out
