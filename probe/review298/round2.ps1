# The reviewer's second round, on the built package of the head: a plan changed while the old one stands, one Windows refuses, and what Windows holds on to.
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
# Looks at Windows' schedule as fast as it can and writes down every change: old and new ones in it, and those shown.
Set-Content C:\probe\poll.ps1 @'
param($seconds, $file)
. C:\probe\lib.ps1
$n = [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($id); $h = [Windows.UI.Notifications.ToastNotificationManager]::History
$w = [Diagnostics.Stopwatch]::StartNew(); $last = ''; $looks = 0; $out = @()
while ($w.Elapsed.TotalSeconds -lt $seconds) {
  $t = @($n.GetScheduledToastNotifications() | % { $_.Content.GetElementsByTagName('text').Item(1).InnerText }); $s = @($h.GetHistory($id) | % { $_.Content.GetElementsByTagName('text').Item(1).InnerText } | ? { $_ -match ' K ' } | Sort-Object)
  $now = "old $(@($t -match ' alt').Count) new $(@($t -match ' neu').Count) shown-K [$($s -join ', ')]"; $looks++
  if ($now -ne $last) { $out += (Get-Date).ToUniversalTime().ToString('HH:mm:ss.fff') + ' ' + $now; $last = $now }
}
$out += "looks: $looks in $seconds s"; Set-Content $file $out
'@
function Poll($seconds, $file) { Start-Process powershell -WindowStyle Hidden -PassThru -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File C:\probe\poll.ps1 $seconds $file" }
Open-App $settings; Start-Sleep 25; "the demo's own plan: waiting $(Waiting), $(Kept)"

'1: a whole plan changed, the same times with other words'
$t = (Now) + 86400000
Hand @(1..60 | % { New-One "r$_" ($t + $_ * 60000) "Abgabe $_ alt" }); "waiting $(Waiting)"
$p = Poll 14 C:\probe\p1.txt; Start-Sleep 6; Hand @(1..60 | % { New-One "r$_" ($t + $_ * 60000) "Abgabe $_ neu" }); $p.WaitForExit(); Get-Content C:\probe\p1.txt; State 'changed'
Hand @(1..60 | % { New-One "r$_" ($t + $_ * 60000) "Abgabe $_ neu" }); "the same plan again: waiting $(Waiting), $(Kept)"

'2: one changed just before it is due, among 60 others that change too'
foreach ($lead in 2600, 1500, 700) {
  (Hist).Clear($id); $due = (Now) + 22000
  Hand @(@(New-One 'k' $due "Abgabe K alt") + @(1..60 | % { New-One "r$_" ($t + $_ * 60000) "Abgabe $_ alt" }))
  $p = Poll 26 C:\probe\p2.txt; Start-Sleep -Milliseconds ([Math]::Max(0, $due - (Now) - $lead - 700)); $at = (Now)
  Hand @(@(New-One 'k' $due "Abgabe K neu") + @(1..60 | % { New-One "r$_" ($t + $_ * 60000) "Abgabe $_ neu" })); "asked $($due - $at) ms before it was due ($([DateTimeOffset]::FromUnixTimeMilliseconds($due).ToString('HH:mm:ss.fff')))"
  $p.WaitForExit(); Get-Content C:\probe\p2.txt
}
Hand @(); State 'switched off'

'3: one Windows refuses'
foreach ($try in @(@('and signs', ('&' * 1000)), @('emoji', (([string][char]0xD83D + [char]0xDE00) * 500)), @('a control character', "Abgabe $([char]1) X"), @('half an emoji', 'Abgabe HALF'))) { "$($try[0]): $(Hand @(New-One 'x' $t $try[1])) waiting $(Waiting)" }
$bad = New-One 'x' $t ('&' * 1000) ('&' * 200)
Hand @(1..5 | % { New-One "o$_" ($t + $_ * 60000) "Abgabe $_ alt" }); "before: $(Held)"
Hand @((New-One 'n1' ($t + 1000) 'Abgabe 1 neu'), $bad, (New-One 'x2' $t "Abgabe $([char]1) X"), (New-One 'n2' ($t + 2000) 'Abgabe 2 neu')); State 'with two bad ones'
Hand @(); State 'switched off after a refusal'

'4: taking away what is already gone'
Hand @(New-One 'g' ((Now) + 9000) 'Abgabe G'); $list = @((Tell).GetScheduledToastNotifications()); "held: $($list.Count)"; Start-Sleep 11; "shown: $(Shown)"
foreach ($one in $list) { try { (Tell).RemoveFromSchedule($one); 'no error' } catch { "error: $($_.Exception.Message.Trim()) 0x$($_.Exception.HResult.ToString('X8'))" } }
(Hist).Clear($id); Hand @()

'5: the clock jumps over two of them while the app is closed, as after a long sleep'
foreach ($round in 1, 2) {
  (Hist).Clear($id); Hand @((New-One 'a' ((Now) + 60000) 'Abgabe A'), (New-One 'b' ((Now) + 65000) 'Abgabe B'), (New-One 'f' ((Now) + 10800000) 'Abgabe F')) $(if ($round -eq 1) { 'close' } else { '' }); Start-Sleep 3; State 'before the jump'
  if ($round -eq 1) { Kill-App }
  Set-Date (Get-Date).AddMinutes(20) | Out-Null
  foreach ($i in 1..4) { State "after the jump $i"; Start-Sleep 2 }
  if ($round -eq 1) { Task; State 'settled'; Shot '5-settled'; (Hist).Clear($id); foreach ($i in 1..3) { Start-Sleep 25; Task; State "wiped away, again $i" }; Open-App $settings; Start-Sleep 25; "app opened: shown $(Shown), waiting $(Waiting)" }
  else { Hand @(); State 'switched off while Windows held them'; Start-Sleep 20; Task; State 'later' }
}
Set-Date (Get-Date).AddMinutes(-40) | Out-Null
'--- watch.log'; Get-Content "$d\watch.log" | % { $_.Substring(0, [Math]::Min(200, $_.Length)) } | Select-Object -Last 60; Copy-Item "$d\*.log", C:\probe\p*.txt $Out
