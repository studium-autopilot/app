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
Start-Process 'ms-settings:appsfeatures'; Start-Sleep 8
Add-Type 'using System; using System.Runtime.InteropServices; public class Hand { [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr w); }'
[void][Hand]::SetForegroundWindow([IntPtr](Page).Current.NativeWindowHandle)
$mine = $false; $more = $null
foreach ($e in (Page).FindAll('Descendants', $T)) { if ($e.Current.Name -like 'Studium Autopilot, *') { $mine = $true }; if ($mine -and $e.Current.Name -eq 'More options') { $more = $e; break } }
try { $more.GetCurrentPattern([Windows.Automation.ScrollItemPattern]::Pattern).ScrollIntoView() } catch { "no scrolling: $_" }; Start-Sleep 2; Shot 'list'
foreach ($p in $more.GetSupportedPatterns()) { $p.ProgrammaticName }
try { $more.GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke() } catch { try { $more.GetCurrentPattern([Windows.Automation.ExpandCollapsePattern]::Pattern).Expand() } catch { "$_" } }; Start-Sleep 3; Shot 'more'
foreach ($e in $A::RootElement.FindAll('Descendants', (New-Object Windows.Automation.PropertyCondition($A::NameProperty, 'Advanced options')))) { "found $($e.Current.ClassName)"; try { $e.GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke(); break } catch { "$_" } }
Start-Sleep 5; Shot 'advanced'
'--- advanced options'; ((Texts) -join ' | ') -replace '^.*Windows Update', ''
foreach ($e in (Page).FindAll('Descendants', $T)) { if ($e.Current.Name -match 'ackground') { "$($e.Current.ControlType.ProgrammaticName) '$($e.Current.Name)' $($e.Current.AutomationId)"; foreach ($p in $e.GetSupportedPatterns()) { $p.ProgrammaticName } } }
foreach ($e in (Page).FindAll('Descendants', $T)) { if ($e.Current.ControlType.ProgrammaticName -match 'ComboBox') { try { $e.GetCurrentPattern([Windows.Automation.ExpandCollapsePattern]::Pattern).Expand(); Start-Sleep 2; Shot 'choices'; "choices: $((Texts) -match 'Never|Always|Power')"; Press 'Never' } catch { "$_" }; break } }
foreach ($e in (Page).FindAll('Descendants', $T)) { if ($e.Current.Name -eq 'Never') { try { $e.GetCurrentPattern([Windows.Automation.SelectionItemPattern]::Pattern).Select(); 'chose Never' } catch { "$_" } } }; Start-Sleep 2; Shot 'never'
'--- our key'; Get-ItemProperty "HKCU:\Software\Microsoft\Windows\CurrentVersion\BackgroundAccessApplications\$family" | Out-String
'--- registry'; Get-ChildItem HKCU:\Software\Microsoft\Windows\CurrentVersion\BackgroundAccessApplications -ErrorAction SilentlyContinue | % { $_.PSChildName; $_ | Get-ItemProperty | Select-Object Disabled*, Sleep* | Out-String }
Copy-Item "$d\*.log" $Out
