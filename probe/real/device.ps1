# What the app takes from Windows: the text size as its first size, and what the network costs. The real package with its demo.
param([string]$Package, [string]$Out)
New-Item -ItemType Directory -Force $Out, C:\share | Out-Null
& "$Package\setup.ps1" -From $Package -Share C:\share | Select-Object -Last 1
. C:\probe\lib.ps1
$exe = 'C:\probe\pkg\app\reminders.exe'; $key = 'HKCU:\Software\Microsoft\Accessibility'
function Text-Size($percent) { New-Item $key -Force | Out-Null; Set-ItemProperty $key TextScaleFactor $percent -Type DWord; "Windows' text size: $percent %" }
function Again { Drive quit; Start-Sleep 5; Open-App '/einstellungen/darstellung'; Drive size }
'--- text size'; 'never set:'; Open-App '/einstellungen/darstellung'; Drive size; Drive shot "$Out\1-size-100.png"
Text-Size 150; Again; Drive shot "$Out\2-size-from-windows-150.png"
'the student steps down to 100 %'; Drive size out; Drive size out; Drive size out; Drive size out; Drive size in | Out-Null; Drive size
'and starts again'; Again
'back with Strg + 0'; Drive size reset; Again
Text-Size 225; 'a new size in Windows after one of the own'; Again
'--- network'; "as it is: $(& $exe network)"; Drive network
$adapter = (Get-NetRoute -DestinationPrefix 0.0.0.0/0 | Sort-Object RouteMetric | Select-Object -First 1 | Get-NetAdapter).InterfaceGuid
$place = "HKLM:\SOFTWARE\Microsoft\DusmSvc\Profiles\$adapter\*"; "the profile: $([bool](Test-Path -LiteralPath $place))"
$k = [Microsoft.Win32.Registry]::LocalMachine.CreateSubKey("SOFTWARE\Microsoft\DusmSvc\Profiles\$adapter\*"); $k.SetValue('UserCost', 2, 'DWord'); $k.Close()
Restart-Service DusmSvc -Force; Start-Sleep 8; "marked as metered: $(& $exe network)"; Drive network
$null = [Windows.Networking.Connectivity.NetworkInformation, Windows.Networking.Connectivity, ContentType = WindowsRuntime]
$c = [Windows.Networking.Connectivity.NetworkInformation]::GetInternetConnectionProfile().GetConnectionCost(); "Windows itself: $($c.NetworkCostType), background limited: $($c.BackgroundDataUsageRestricted)"
Drive shot "$Out\3-app.png"; Drive quit
