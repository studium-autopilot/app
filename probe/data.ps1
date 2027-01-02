# What the rounds about the metered network need.
. "$Probe\share.ps1"
Add-Type -AssemblyName System.Runtime.WindowsRuntime
function Cost { $c = [Windows.Networking.Connectivity.NetworkInformation, Windows.Networking.Connectivity, ContentType = WindowsRuntime]::GetInternetConnectionProfile().GetConnectionCost(); "Windows says $($c.NetworkCostType), background limited $($c.BackgroundDataUsageRestricted), near $($c.ApproachingDataLimit), over $($c.OverDataLimit); reminders.exe says '$(& C:\store\app\reminders.exe network | Out-String)'" -replace '\s+', ' ' }
function Settings($page) { Start-Process "ms-settings:$page"; Start-Sleep 5 }
function SettingsWindow { [Windows.Automation.AutomationElement]::RootElement.FindAll('Children', $all) | ? { $_.Current.Name -match 'Settings' -and $_.Current.BoundingRectangle.Width -gt 200 } | Select-Object -First 1 }
# Turns the switch whose name matches, as a hand would, by its own pattern.
function Flip($pattern) { foreach ($e in (Elements (SettingsWindow))) { if ($e.Current.Name -match $pattern) { $t = $null; if ($e.TryGetCurrentPattern([Windows.Automation.TogglePattern]::Pattern, [ref]$t)) { $t.Toggle(); Start-Sleep 2; return "'$($e.Current.Name)' is now $($t.Current.ToggleState)" } } }; "no switch matches $pattern" }
function Invoke-El($pattern) { foreach ($e in (Elements (SettingsWindow))) { if ($e.Current.Name -match $pattern) { $t = $null; if ($e.TryGetCurrentPattern([Windows.Automation.InvokePattern]::Pattern, [ref]$t)) { $t.Invoke(); Start-Sleep 3; return "pressed '$($e.Current.Name)'" } } }; "nothing to press matches $pattern" }
function Files { Get-ChildItem "$([Environment]::GetFolderPath('MyDocuments'))\Studium Autopilot" -Recurse -File -ErrorAction SilentlyContinue | % { "  $($_.Name) $($_.Length)" } }
function Rate($bytes) { & curl.exe -s "http://172.17.0.1:8700/rate/$bytes" }
# The app's own sign-in with an invented name at the invented university ("demo" would open the demo).
function Uni-Steps { [void](Names (App)); Start-Sleep 2; foreach ($i in 1..20) { if (Has 'Studiengang suchen') { break }; Press '^Los geht' (App); Start-Sleep 3 }; Press '^Studiengang suchen' (App); Start-Sleep 1; [Windows.Forms.SendKeys]::SendWait('Economics and Business'); Start-Sleep 2; Press '^B\.Sc\. Economics and Busi' (App); Start-Sleep 1
  foreach ($i in 1..7) { if (Has 'Edit .Benutzername') { break }; Press '^Weiter$' (App); Start-Sleep 2 }
  $say = @('zxprb01', 'Erfunden-4711'); $n = 0; foreach ($one in (Elements (App) | ? { $_.Current.ControlType.ProgrammaticName -match 'Edit' })) { $r = $one.Current.BoundingRectangle; Click ([int]($r.X + 60)) ([int]($r.Y + $r.Height / 2)); Start-Sleep 1; [Windows.Forms.SendKeys]::SendWait($say[[Math]::Min($n, 1)]); $n++; Start-Sleep 1 }; Press '^Verbinden$' (App) }
function Close-Settings { Get-Process SystemSettings -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep 1 }
function Meter($on) { Close-Settings; if ([Environment]::OSVersion.Version.Build -lt 22000) { Settings 'network-status'; [void](Invoke-El '^Properties for Ethernet') } else { Settings 'network-ethernet' }
  foreach ($e in (Elements (SettingsWindow))) { if ($e.Current.Name -match 'etered connection') { $t = $null; if ($e.TryGetCurrentPattern([Windows.Automation.TogglePattern]::Pattern, [ref]$t)) { if (($t.Current.ToggleState -eq 'On') -ne $on) { $t.Toggle(); Start-Sleep 1 }; "$(Get-Date -Format HH:mm:ss) switch $($t.Current.ToggleState)"; break } } }; Cost; Close-Settings }
function Front { Add-Type -AssemblyName Microsoft.VisualBasic; $m = Get-Process 'Studium Autopilot' | ? { $_.MainWindowHandle -ne 0 } | Select-Object -First 1; [Microsoft.VisualBasic.Interaction]::AppActivate($m.Id); Start-Sleep 1 }
function Loaded($label) { "$(Get-Date -Format HH:mm:ss) [$label] $((Files | % { $_.Trim() }) -join '; ')" }
