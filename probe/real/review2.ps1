# The second review's own steps on the real app's package. review2.ps1 check | release
param([string]$Package, [string]$Out, [string]$What)
New-Item -ItemType Directory -Force $Out, C:\share | Out-Null
# On GitHub's Windows Server the runner itself lives in the terminal.
if ($What -and (Get-CimInstance Win32_OperatingSystem).ProductType -eq 1) { Stop-Process -Name WWAHost, wsl, WindowsTerminal -Force -ErrorAction SilentlyContinue }
& "$Package\setup.ps1" -From $Package -Share C:\share | Select-Object -Last 1
. C:\probe\lib.ps1
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices; using System.Text; using System.Collections.Generic;
[ComImport, Guid("7D13D534-FD12-43CE-8C22-EA1FF13C06DF"), InterfaceType(ComInterfaceType.InterfaceIsIInspectable)] interface ITask { void Run(IntPtr instance); }
public class Hand {
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, int x, int y, uint d, IntPtr e);
  [DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, uint f, IntPtr e);
  delegate bool Each(IntPtr w, IntPtr l); [DllImport("user32.dll")] static extern bool EnumWindows(Each e, IntPtr l); [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr w);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr w, out uint p); [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr w, StringBuilder t, int n);
  public static string Visible(int[] pids) { var all = new List<string>(); EnumWindows((w, l) => { uint p; GetWindowThreadProcessId(w, out p); if (IsWindowVisible(w) && Array.IndexOf(pids, (int)p) >= 0) { var t = new StringBuilder(99); GetWindowText(w, t, 99); all.Add("'" + t + "'"); } return true; }, IntPtr.Zero); return string.Join(",", all.ToArray()); }
  // As Windows' timed task does: the package's COM class, then Run.
  public static void RunTask() { ((ITask)Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("B0A3E5C7-0F4D-4E5B-8E52-6C1A7F0D2E94")))).Run(IntPtr.Zero); }
}
'@
function Shot($n) { $b = [Windows.Forms.Screen]::PrimaryScreen.Bounds; $i = New-Object Drawing.Bitmap $b.Width, $b.Height; $g = [Drawing.Graphics]::FromImage($i); try { $g.CopyFromScreen(0, 0, 0, 0, $i.Size); $i.Save("$Out\$n.png") } catch { "no picture: $_" } }
function Runs { @(Get-Process 'Studium Autopilot' -ErrorAction SilentlyContinue) }
function Time { (Get-Date).ToUniversalTime().ToString('HH:mm:ss') }
$stamp = "$env:LOCALAPPDATA\Packages\$family\LocalCache\Roaming\Studium Autopilot\data\windows-refresh.txt"
Add-Type 'using System; using System.Text; using System.Runtime.InteropServices; public class Pack { [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern int GetPackageFamilyName(IntPtr p, ref uint n, StringBuilder s); public static string Of(IntPtr p) { uint n = 200; var s = new StringBuilder(200); int r = GetPackageFamilyName(p, ref n, s); return r == 0 ? "package" : "no package " + r; } }'
$wide = [Windows.Forms.Screen]::PrimaryScreen.Bounds.Width
function Windows-Of { $now = @(Runs | % Id); if ($now) { [Hand]::Visible([int[]]$now) } else { '' } }
function Wait-Window($s = 30) { $t = Get-Date; while (-not (Windows-Of) -and ((Get-Date) - $t).TotalSeconds -lt $s) { Start-Sleep -Milliseconds 50 }; [int]((Get-Date) - $t).TotalMilliseconds }
# The student's click on the window's cross, until the window is gone.
function Close-It { $n = 0; while ((Windows-Of) -and $n++ -lt 400) { if ($n % 50 -eq 1) { Runs | ? { $_.MainWindowHandle -ne 0 } | % { [void]$_.CloseMainWindow() } }; Start-Sleep -Milliseconds 20 }; "window gone $(-not (Windows-Of))" }
function Mains { @(Get-CimInstance Win32_Process -Filter "Name='Studium Autopilot.exe'" | ? { $_.CommandLine -notmatch '--type=' }) }
function Word-Of { (Mains | % { ($_.CommandLine -replace '^.*?\.exe"?\s*', '').Trim() }) -join ' ; ' }
function Identity { (Mains | % { [Pack]::Of((Get-Process -Id $_.ProcessId).Handle) }) -join ' ; ' }
function End-All { Runs | Stop-Process -Force -ErrorAction SilentlyContinue; Get-Process reminders -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue; Start-Sleep 2 }
function Centre { foreach ($k in 0x5B, 0x4E) { [Hand]::keybd_event($k, 0, 0, [IntPtr]::Zero) }; foreach ($k in 0x4E, 0x5B) { [Hand]::keybd_event($k, 0, 2, [IntPtr]::Zero) } }
# The newest notification in the open centre.
function Press { [void][Hand]::SetCursorPos($wide - 234, 275); Start-Sleep -Milliseconds 100; [Hand]::mouse_event(2, 0, 0, 0, [IntPtr]::Zero); [Hand]::mouse_event(4, 0, 0, 0, [IntPtr]::Zero) }
function Hand2 { & C:\probe\node.exe C:\probe\review2.mjs @args }
$mutex = New-Object Threading.Mutex $false, 'Local\StudiumAutopilotReminders'
function Hold { try { [void]$mutex.WaitOne(20000) } catch { } }
"screen $wide"
if ($What -eq 'release') {
  "the release's first start"; [void][Start]::App($id, ''); "window after $(Wait-Window) ms"; Start-Sleep 6; Shot 'release'; Close-It; Start-Sleep 7; "processes $(@(Mains).Count)"
  foreach ($try in 1..2) { Hold; [void][Start]::App($id, ''); [void](Wait-Window); Start-Sleep 3; Close-It; Start-Sleep -Milliseconds 700; "app still runs $([bool](Runs))"; [void][Start]::App($id, ''); Start-Sleep 1; $mutex.ReleaseMutex(); "window again after $(Wait-Window) ms"; Start-Sleep 4; "[$(Windows-Of)] main processes $(@(Mains).Count), started with '$(Word-Of)', $(Identity)"; Shot "release-again-$try"; End-All }
  foreach ($arg in 'page:/termine/ilias%3Agrp%2F4711%2Fregistration', 'page:/termine/a%7Cb', "page:/termine/own%3A(x)!'y'", 'page:/termine/ab"c', 'page:/termine/a%7Cb"c', 'page:/termine/ilias%3Agrp%2F4711%2Fregistration') { [void][Start]::App($id, $arg); $ms = Wait-Window 12; Start-Sleep 3; "started with $arg : windows [$(Windows-Of)] after $ms ms, main processes $(@(Mains).Count), '$(Word-Of)'"; End-All }
  exit 0
}
# One of the demo's own dates, as its reminders name it: with characters an address writes as %3A and %2F.
Open-App '/'; Start-Sleep 20; $real = @([Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($id).GetScheduledToastNotifications() | % { $_.Content.DocumentElement.GetAttribute('launch') } | ? { $_ -match '%' } | Select-Object -Unique -First 3); "routes: $($real -join ' ; ')"; Close-It; Start-Sleep 7; End-All
$k = 0; foreach ($one in $real) { $k++; $route = $one.Substring(5); Open-App '/' | Out-Null; Start-Sleep 7; Wipe | Out-Null; Hand2 toast 'Frist morgen' $route; [void](Close-It); Start-Sleep 7; End-All; Hold; [void][Start]::App($id, ''); [void](Wait-Window); Start-Sleep 4; Centre; Start-Sleep 3; Runs | ? { $_.MainWindowHandle -ne 0 } | % { [void]$_.CloseMainWindow() }; Start-Sleep -Milliseconds 1200; $there = [bool](Runs); $w = Windows-Of; Press; Start-Sleep -Milliseconds 400; $mutex.ReleaseMutex()
  Start-Sleep 13; "${route}: app still ran $there without a window $(-not $w); now [$(Windows-Of)], main processes $(@(Mains).Count), '$(Word-Of)'"; Shot "route-$k"; End-All }
exit 0
Open-App '/'; Hand2 count; Start-Sleep 8; Drive quit; Start-Sleep 7; "app runs: $([bool](Runs))"; Wipe

'--- R1a: the app minimised, its own notification clicked'
foreach ($try in 1..2) { Open-App '/' | Out-Null; Start-Sleep 6; Hand2 count; Wipe; Hand2 toast 'Neue Unterlagen' '/einstellungen/mitteilungen'; Start-Sleep 7
  (New-Object -ComObject Shell.Application).MinimizeAll(); Start-Sleep 2; "minimised: $(@(Runs | ? { $_.MainWindowHandle -ne 0 }).Count)"; Centre; Start-Sleep 4; Press; Start-Sleep 5; Shot "r1a-$try"; Hand2 counted; Hand2 back; Hand2 counted; Close-It; Start-Sleep 7; End-All }
'--- R1b: two notifications, clicked one after the other; the app on another page'
Open-App '/' | Out-Null; Start-Sleep 6; Hand2 count; Wipe; Hand2 toast 'Zweite' '/termine' 'Erste' '/einstellungen/mitteilungen'; Start-Sleep 7
Centre; Start-Sleep 4; Shot 'r1b-centre'; Press; Start-Sleep 5; Hand2 counted; Centre; Start-Sleep 4; Press; Start-Sleep 5; Shot 'r1b'; Hand2 counted; Close-It; Start-Sleep 7; End-All
'--- R1c: a notification of an earlier run, clicked while the app runs again'
Open-App '/' | Out-Null; Start-Sleep 6; Wipe; Hand2 toast 'Von gestern' '/einstellungen/mitteilungen'; Close-It; Start-Sleep 7; "app runs: $([bool](Runs))"; Open-App '/' | Out-Null; Start-Sleep 6; Hand2 count; Centre; Start-Sleep 4; Shot 'r1c-centre'; Press; Start-Sleep 5; Hand2 counted; Shot 'r1c'; Close-It; Start-Sleep 7; End-All

'--- R2: closed and started again while reminders.exe is held, for a while or longer than the app waits'
foreach ($case in @(300, 1500, 1), @(1500, 3000, 1), @(4500, 9000, 1), @(800, 3000, 3), @(100, 0, 1)) { $wait, $held, $starts = $case
  Hold; [void][Start]::App($id, ''); [void](Wait-Window); Start-Sleep 3; $gone = Close-It; $t = Get-Date; if (-not $held) { $mutex.ReleaseMutex() }; Start-Sleep -Milliseconds $wait; $ran = [bool](Runs)
  foreach ($s in 1..$starts) { [void][Start]::App($id, ''); Start-Sleep -Milliseconds 200 }
  $seen = @(); $freed = -not $held; $first = 0; while (((Get-Date) - $t).TotalSeconds -lt 16) { $ms = ((Get-Date) - $t).TotalMilliseconds; if (-not $freed -and $ms -gt $held) { $mutex.ReleaseMutex(); $freed = $true }; $w = Windows-Of; if ($w) { $seen += $w; if (-not $first) { $first = [int]$ms } }; Start-Sleep -Milliseconds 100 }
  "$gone; started $starts x after $wait ms, held $held ms, app still ran $ran; window $first ms after closing, seen [$(($seen | Select-Object -Unique) -join ' ')], main processes $(@(Mains).Count), '$(Word-Of)', $(Identity)"
  if ($starts -eq 3) { Shot 'r2-three-starts' }; "  closed once more: $(Close-It)"; Start-Sleep 12; "  12 s later main processes $(@(Mains).Count), windows [$(Windows-Of)]"; End-All }

function Two-Notes { Open-App '/' | Out-Null; Start-Sleep 7; Wipe | Out-Null; Hand2 toast 'Zweite' '/termine' 'Erste' '/einstellungen/mitteilungen' }
'--- R3a: a refresh without a window quits, reminders.exe held; a click, then a second one in the app that came'
foreach ($wait in 300, 1500, 3000) { Two-Notes; [void](Close-It); Start-Sleep 7; Set-Content $stamp 0 -NoNewline; Centre; Start-Sleep 4; [Hand]::RunTask(); $n = 0; while (-not (Runs) -and $n++ -lt 500) { Start-Sleep -Milliseconds 20 }; $hidden = @(Mains | % ProcessId)[0]; Hold
  $n = 0; while ((Runs).Count -lt 3 -and $n++ -lt 100) { Start-Sleep -Milliseconds 50 }; $n = 0; while ((Runs).Count -ge 3 -and $n++ -lt 600) { Start-Sleep -Milliseconds 20 }; Start-Sleep -Milliseconds $wait; $there = @(Mains | % ProcessId) -contains $hidden; Press; Start-Sleep -Milliseconds 500; $mutex.ReleaseMutex()
  Start-Sleep 12; "clicked $wait ms after its page was gone, that app still ran $there; now [$(Windows-Of)], the same app $(@(Mains | % ProcessId) -contains $hidden), main processes $(@(Mains).Count), '$(Word-Of)', $(Identity)"; Shot "r3a-$wait-first"; Centre; Start-Sleep 4; Press; Start-Sleep 6; Shot "r3a-$wait-second"; End-All }
'--- R3b: the student closed the app, reminders.exe held; a click; with a start before or after it'
foreach ($order in 'click', 'click start', 'start click') { Two-Notes; [void](Close-It); Start-Sleep 7; End-All; Hold; [void][Start]::App($id, ''); [void](Wait-Window); Start-Sleep 4; Centre; Start-Sleep 3; Runs | ? { $_.MainWindowHandle -ne 0 } | % { [void]$_.CloseMainWindow() }; Start-Sleep -Milliseconds 1200; $there = [bool](Runs); $w = Windows-Of
  foreach ($do in $order.Split(' ')) { if ($do -eq 'click') { Press } else { [void][Start]::App($id, '') }; Start-Sleep -Milliseconds 400 }; $mutex.ReleaseMutex()
  Start-Sleep 13; "${order}: app still ran $there without a window $(-not $w); now [$(Windows-Of)], main processes $(@(Mains).Count), '$(Word-Of)', $(Identity)"; Shot "r3b-$($order.Replace(' ', '-'))"; End-All }
'--- the refresh itself, still without a window'
foreach ($try in 1..2) { Set-Content $stamp 0 -NoNewline; [Hand]::RunTask(); $seen = @(); $t = Get-Date; $n = 0; while (-not (Runs) -and $n++ -lt 500) { Start-Sleep -Milliseconds 20 }; "started $([bool](Runs))"; while ((Runs) -and ((Get-Date) - $t).TotalSeconds -lt 60) { $w = Windows-Of; if ($w) { $seen += $w }; Start-Sleep -Milliseconds 50 }; "ended after $([int]((Get-Date) - $t).TotalSeconds) s, windows seen [$($seen -join ' ')]"; Start-Sleep 5; "main processes $(@(Mains).Count)" }
Copy-Item "$d\*.log" $Out
