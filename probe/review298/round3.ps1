# The reviewer's second round, second part: what Windows still shows by itself after a long sleep, and what one bad reminder holds up.
param([string]$Package, [string]$Out)
New-Item -ItemType Directory -Force $Out, C:\share | Out-Null
if ((Get-CimInstance Win32_OperatingSystem).ProductType -eq 1) { Stop-Process -Name WWAHost, wsl, WindowsTerminal -Force -ErrorAction SilentlyContinue }
Set-ItemProperty 'HKCU:\Control Panel\Accessibility' MessageDuration 60 -Type DWord
& "$Package\setup.ps1" -From $Package -Share C:\share
. C:\probe\lib.ps1
Add-Type -AssemblyName System.Windows.Forms, System.Drawing, UIAutomationClient, UIAutomationTypes
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
[ComImport, Guid("7D13D534-FD12-43CE-8C22-EA1FF13C06DF"), InterfaceType(ComInterfaceType.InterfaceIsIInspectable)] interface ITask { void Run(IntPtr instance); }
[ComImport, Guid("53E31837-6600-4A81-9395-75CFFE746F94"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IClick { void Activate([MarshalAs(UnmanagedType.LPWStr)] string id, [MarshalAs(UnmanagedType.LPWStr)] string args, IntPtr data, uint count); }
public class Com {
  static object Make(string id) { return Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid(id))); }
  public static void RunTask() { ((ITask)Make("B0A3E5C7-0F4D-4E5B-8E52-6C1A7F0D2E94")).Run(IntPtr.Zero); }
  public static void Click(string app, string args) { ((IClick)Make("7D5A1E0B-52C4-4B0E-9C0B-3B5D0C5B9A61")).Activate(app, args, IntPtr.Zero, 0); }
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware(); [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y); [DllImport("user32.dll")] public static extern void mouse_event(uint f, int x, int y, uint d, IntPtr e);
}
'@
[void][Com]::SetProcessDPIAware()
function Hist { [Windows.UI.Notifications.ToastNotificationManager]::History }
function Tell($w) { [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($id) }
function Shot($n) { $b = [Windows.Forms.Screen]::PrimaryScreen.Bounds; $i = New-Object Drawing.Bitmap $b.Width, $b.Height; $g = [Drawing.Graphics]::FromImage($i); try { $g.CopyFromScreen(0, 0, 0, 0, $i.Size); $i.Save("$Out\$n.png") } catch { "no picture: $_" } }
function Waiting { @((Tell).GetScheduledToastNotifications()).Count }
function Shown { (@((Hist).GetHistory($id) | % { $_.Content.GetElementsByTagName('text').Item(0).InnerText + ' / ' + ($_.Content.GetElementsByTagName('text').Item(1).InnerText -replace "`n", ' / ') }) | Sort-Object) -join ' | ' }
function Runs($n = 'Studium Autopilot') { [bool](Get-Process $n -ErrorAction SilentlyContinue) }
function Windows-Of { (@(Get-Process 'Studium Autopilot' -ErrorAction SilentlyContinue | ? MainWindowTitle | % MainWindowTitle)) -join ',' }
function Kept { $f = @(Get-ChildItem "$env:LOCALAPPDATA\Packages\$family" -Recurse -Filter windows-reminders.json -ErrorAction SilentlyContinue)[0]; if (-not $f) { return 'no file' }; $j = Get-Content $f.FullName -Raw | ConvertFrom-Json; "kept $(@($j | % { $_ }).Count)" }
function Page { & C:\probe\node.exe C:\probe\page.mjs @args }
function Until($seconds, $test) { $w = [Diagnostics.Stopwatch]::StartNew(); while ($w.Elapsed.TotalSeconds -lt $seconds) { if (& $test) { return "after $([int]$w.ElapsedMilliseconds) ms" }; Start-Sleep -Milliseconds 100 }; "NOT within $seconds s" }
# Another run of reminders.exe has the plan for this long.
function Hold($seconds) { Start-Process powershell -WindowStyle Hidden -ArgumentList "-NoProfile -Command `$m = New-Object Threading.Mutex(`$false, 'Local\StudiumAutopilotReminders'); [void]`$m.WaitOne(); Set-Content C:\probe\held.txt 1; Start-Sleep $seconds; `$m.ReleaseMutex()"; while (-not (Test-Path C:\probe\held.txt)) { Start-Sleep -Milliseconds 50 }; Remove-Item C:\probe\held.txt }
function Kill-App { Get-Process 'Studium Autopilot' -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep 2 }
Copy-Item "$Package\page.mjs" C:\probe -Force -ErrorAction SilentlyContinue
Copy-Item "$Package\plan.mjs" C:\probe -Force
$settings = '/einstellungen/mitteilungen'
function Now { [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() }
function New-One($id, $at, $body, $title = 'Frist morgen') { [pscustomobject]@{ id = $id; at = [long]$at; title = $title; body = $body } }
function Hand($list, $then = '') { [IO.File]::WriteAllText('C:\probe\plan.json', $(if (@($list).Count) { ConvertTo-Json @($list) -Depth 5 } else { '[]' })); & C:\probe\node.exe C:\probe\plan.mjs C:\probe\plan.json $then }
function Held { $n = Tell; (@($n.GetScheduledToastNotifications() | Sort-Object DeliveryTime | % { $_.DeliveryTime.UtcDateTime.ToString('HH:mm:ss') + ' ' + $_.Content.GetElementsByTagName('text').Item(1).InnerText.Substring(0, [Math]::Min(24, $_.Content.GetElementsByTagName('text').Item(1).InnerText.Length)) }) | Select-Object -First 6) -join ' | ' }
function Clock { (Get-Date).ToUniversalTime().ToString('HH:mm:ss.fff') }
function State($w) { "$(Clock) $w -- waiting $(Waiting): $(Held) -- shown: $(Shown) -- $(Kept)" }
function Task { try { [Com]::RunTask(); 'our task ran' } catch { "task: $_" }; Start-Sleep 2 }
function Words { @((Hist).GetHistory($id) | % { ($_.Content.GetElementsByTagName('text').Item(0).InnerText -replace ' von .*') + ' ' + ($_.Content.GetElementsByTagName('text').Item(1).InnerText -replace "(?s).*Abgabe") }) -join ', ' }
function Short($w) { "$(Clock) $w -- waiting: $((@((Tell).GetScheduledToastNotifications() | Sort-Object DeliveryTime | % { $_.Content.GetElementsByTagName('text').Item(1).InnerText -replace 'Abgabe ' }) -join ', ')) -- shown: $(Words) -- $(Kept)" }
function Jump($minutes) { Set-Date (Get-Date).AddMinutes($minutes) | Out-Null }
Open-App $settings; Start-Sleep 25; $t = (Now) + 86400000

'1: half an emoji among others'
Hand @(1..3 | % { New-One "o$_" ($t + $_ * 60000) "Abgabe $_ alt" }); Short 'before'
Hand @((New-One 'n1' ($t + 1000) 'Abgabe 1 neu'), (New-One 'x' $t 'Abgabe HALF'), (New-One 'n2' ($t + 2000) 'Abgabe 2 neu')); Short 'after'
"a long text cut in an emoji: $(Hand @((New-One 'n1' ($t + 1000) 'Abgabe 1 neu'), (New-One 'x' $t (('b' * 999) + [char]0xD83D + [char]0xDE00))))"; Short 'after'
Hand @(); (Hist).Clear($id)

'2: which of them Windows shows by itself after the clock jumped 20 min; our program is held back for 25 s'
$z = Now; Hand @(1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 15, 18 | % { New-One "m$_" ($z + 1200000 - $_ * 60000 + 20000) "Abgabe min$_" }); Hold 45; Start-Sleep 1; Short 'before'
Jump 20; foreach ($i in 1..8) { Start-Sleep 3; Short "after the jump, $($i * 3) s" }
Start-Sleep 25; Task; Short 'our task has run'; Start-Sleep 60; Task; Short 'a minute later'
Hand @(); (Hist).Clear($id)

'3: held for good, then Windows'' notification service starts again as at a new sign-in, before our program ran'
Hand @((New-One 'a' ((Now) + 60000) 'Abgabe A'), (New-One 'f' ((Now) + 10800000) 'Abgabe F')); Hold 50; Start-Sleep 1; Jump 20; Start-Sleep 6; Short 'after the jump'
Get-Service 'WpnUserService_*' | % { "$($_.Name -replace '_.*') $($_.Status)"; Restart-Service $_ -Force }; Start-Sleep 12; Short 'the service started again'
Start-Sleep 40; Task; Short 'our task has run'
Hand @(); (Hist).Clear($id)

'4: two missed ones, Windows refuses the first'
Hand @((New-One 'p' ((Now) + 60000) "Abgabe $([char]1) P"), (New-One 'q' ((Now) + 62000) 'Abgabe Q'), (New-One 'f' ((Now) + 10800000) 'Abgabe F')); Short 'handed over'
$f = @(Get-ChildItem "$env:LOCALAPPDATA\Packages\$family" -Recurse -Filter windows-reminders.json)[0].FullName; $all = @(Get-Content $f -Raw | ConvertFrom-Json | % { $_ })
$off = [DateTimeOffset]::new((Get-CimInstance Win32_OperatingSystem).LastBootUpTime.AddMinutes(-3)).ToUnixTimeMilliseconds(); foreach ($one in $all[0, 1]) { $one.at = $off; $one.tag = 'byhand' + $one.body.Length; foreach ($l in $one.late) { $l.until = (Now) + 3600000 } }
[IO.File]::WriteAllText($f, (ConvertTo-Json $all -Depth 5)); Task; Short 'our task has run'; Task; Short 'again'
Hand @(); Short 'switched off'
'--- watch.log'; Copy-Item "$d\*.log" $Out
