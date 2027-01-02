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
