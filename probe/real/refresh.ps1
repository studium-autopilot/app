# The refresh while the app is closed, with the real app's package and its demo. refresh.ps1 act | review | film | timed | never
param([string]$Package, [string]$Out, [string]$What)
New-Item -ItemType Directory -Force $Out, C:\share | Out-Null
# On GitHub's Windows Server the runner itself lives in the terminal.
if ($What -notin 'act', 'review') { Stop-Process -Name WWAHost, wsl, WindowsTerminal -Force -ErrorAction SilentlyContinue }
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
# Watches one run without a window: seconds until it ended, every window seen, and the most memory.
function Watch-Run($seconds) { $t = Get-Date; while (-not (Runs) -and ((Get-Date) - $t).TotalSeconds -lt 20) { Start-Sleep -Milliseconds 50 }; "started: $([bool](Runs))"; $t = Get-Date; $seen = @(); $most = 0
  while (((Get-Date) - $t).TotalSeconds -lt $seconds) { $r = Runs; if (-not $r) { break }; $w = [Hand]::Visible([int[]]$r.Id); if ($w) { $seen += $w }; $m = ($r | Measure-Object PrivateMemorySize64 -Sum).Sum / 1MB; if ($m -gt $most) { $most = $m }; Start-Sleep -Milliseconds 500 }
  "$(Time) ran $([int]((Get-Date) - $t).TotalSeconds) s, windows seen: [$(($seen | Select-Object -Unique) -join ' ')], at most $([int]$most) MB, still runs: $([bool](Runs))" }
function Say($t) { Set-Content C:\film\caption.txt $t; "$(Time) $t" }
function Keys([byte[]]$k) { foreach ($x in $k) { [Hand]::keybd_event($x, 0, 0, [IntPtr]::Zero) }; [array]::Reverse($k); foreach ($x in $k) { [Hand]::keybd_event($x, 0, 2, [IntPtr]::Zero) } }
function Press($x, $y) { [void][Hand]::SetCursorPos($x, $y); Start-Sleep -Milliseconds 600; [Hand]::mouse_event(2, 0, 0, 0, [IntPtr]::Zero); [Hand]::mouse_event(4, 0, 0, 0, [IntPtr]::Zero) }
function Clear-Desk { Get-Process wsl -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue; Get-Process | ? MainWindowTitle -eq 'System Properties' | Stop-Process -Force -ErrorAction SilentlyContinue; (New-Object -ComObject Shell.Application).MinimizeAll() }
function Film { New-Item -ItemType Directory -Force C:\film | Out-Null; [void](Start-Process conhost.exe 'powershell -NoProfile -STA -WindowStyle Hidden -ExecutionPolicy Bypass -File C:\probe\camera.ps1' -WindowStyle Hidden); Start-Sleep 3 }
function End-Film { New-Item C:\film\stop -ItemType File | Out-Null; Start-Sleep 2; "$(@(Get-ChildItem C:\film\*.jpg).Count) pictures"; tar -cf "$Out\film.tar" -C C:\film . }
Open-App '/'; Drive state | Out-Null; Start-Sleep 5; "file after the first start: $(Test-Path $stamp)"; Drive quit; Start-Sleep 6; "app runs: $([bool](Runs))"
if ($What -eq 'act') {
  '--- too early'; [Hand]::RunTask(); Start-Sleep 5; "started within the hour: $([bool](Runs))"
  '--- due'; Set-Content $stamp 0 -NoNewline; Start-Sleep 2; "$(Time) task"; [Hand]::RunTask(); Watch-Run 240; "stamp $(Get-Content $stamp)"
  '--- the log in the app'; Open-App '/einstellungen/daten'; Drive log; Drive shot "$Out\after-refresh.png"; Drive quit; Start-Sleep 6
  '--- opened while it starts and refreshes'; foreach ($wait in 0, 200, 400, 600, 800, 1000, 1300, 1600) { Set-Content $stamp 0 -NoNewline; Start-Sleep 1; [Hand]::RunTask(); while (-not (Runs)) { Start-Sleep -Milliseconds 20 }; Start-Sleep -Milliseconds $wait
    $hidden = @(Runs | Sort-Object StartTime | % Id)[0]; $t = Get-Date; [void][Start]::App($id, ''); $w = ''; while (-not $w -and ((Get-Date) - $t).TotalSeconds -lt 20) { Start-Sleep -Milliseconds 50; $now = @(Runs | % Id); if ($now) { $w = [Hand]::Visible([int[]]$now) } }; $ms = [int]((Get-Date) - $t).TotalMilliseconds
    Start-Sleep 8; $now = @(Runs | % Id); "opened $wait ms after its start: window after $ms ms, the same app: $($now -contains $hidden), 8 s later [$(if ($now) { [Hand]::Visible([int[]]$now) })]"; if ($wait -eq 600) { Shot 'opened-meanwhile' }; Runs | Stop-Process -Force -ErrorAction SilentlyContinue; Start-Sleep 2 }
  '--- opened while it quits, 8 tries'; foreach ($wait in 0, 50, 100, 200, 300, 500, 800, 1200) { Set-Content $stamp 0 -NoNewline; Start-Sleep 1; [Hand]::RunTask(); $n = 0; while ((Runs).Count -lt 3 -and $n++ -lt 100) { Start-Sleep -Milliseconds 100 }
    while ((Runs).Count -ge 3) { Start-Sleep -Milliseconds 20 }; Start-Sleep -Milliseconds $wait; [void][Start]::App($id, ''); Start-Sleep 9; "after $wait ms: window [$([Hand]::Visible([int[]](@(Runs | % Id) + 0)))]"; Runs | Stop-Process -Force -ErrorAction SilentlyContinue; Start-Sleep 2 }
  '--- click on news after the app quit'; Open-App '/'; Drive present '/einstellungen/mitteilungen'; Start-Sleep 5; "app runs: $([bool](Runs))"
  foreach ($k in 0x5B, 0x4E) { [Hand]::keybd_event($k, 0, 0, [IntPtr]::Zero) }; foreach ($k in 0x4E, 0x5B) { [Hand]::keybd_event($k, 0, 2, [IntPtr]::Zero) }; Start-Sleep 5; Shot 'news'
  [void][Hand]::SetCursorPos(790, 275); Start-Sleep -Milliseconds 500; [Hand]::mouse_event(2, 0, 0, 0, [IntPtr]::Zero); [Hand]::mouse_event(4, 0, 0, 0, [IntPtr]::Zero); Start-Sleep 25; Shot 'news-clicked'; "app runs: $([bool](Runs))"
} elseif ($What -eq 'review') {
  function Windows-Of { $now = @(Get-Process 'Studium Autopilot' -ErrorAction SilentlyContinue | % Id); if ($now) { [Hand]::Visible([int[]]$now) } else { '' } }
  function Wait-Window { $t = Get-Date; while (-not (Windows-Of) -and ((Get-Date) - $t).TotalSeconds -lt 30) { Start-Sleep -Milliseconds 50 } }
  function Close-It { Runs | ? { $_.MainWindowHandle -ne 0 } | % { [void]$_.CloseMainWindow() } }
  function End-All { Runs | Stop-Process -Force -ErrorAction SilentlyContinue; Get-Process reminders -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue; Start-Sleep 2 }
  function Centre { foreach ($k in 0x5B, 0x4E) { [Hand]::keybd_event($k, 0, 0, [IntPtr]::Zero) }; foreach ($k in 0x4E, 0x5B) { [Hand]::keybd_event($k, 0, 2, [IntPtr]::Zero) } }
  function Press { [void][Hand]::SetCursorPos(790, 275); Start-Sleep -Milliseconds 100; [Hand]::mouse_event(2, 0, 0, 0, [IntPtr]::Zero); [Hand]::mouse_event(4, 0, 0, 0, [IntPtr]::Zero) }
  '--- A: the student closes the app soon after its start and starts it again at once'
  foreach ($wait in 200, 500, 900, 1400, 2000, 2800, 4000) { [void][Start]::App($id, ''); Wait-Window; Start-Sleep -Milliseconds $wait; $t = Get-Date; $n = 0
    while ((Windows-Of) -and $n++ -lt 100) { if ($n % 20 -eq 1) { Close-It }; Start-Sleep -Milliseconds 20 }; $gone = -not (Windows-Of); $busy = [bool](Get-Process reminders -ErrorAction SilentlyContinue); $ran = [bool](Runs); [void][Start]::App($id, ''); $seen = @()
    foreach ($s in 1..16) { Start-Sleep -Milliseconds 500; $seen += (Windows-Of) }; "closed $wait ms after its window: window gone $gone, reminders.exe runs $busy, app still ran $ran; then windows [$(($seen | ? { $_ } | Select-Object -Unique) -join ' ')], at the end [$(Windows-Of)]"; End-All }
  '--- B: the same, reminders.exe held back for 4 s by another run of itself'
  $mutex = New-Object Threading.Mutex $false, 'Local\StudiumAutopilotReminders'
  foreach ($try in 1..2) { [void]$mutex.WaitOne(20000); [void][Start]::App($id, ''); Wait-Window; Start-Sleep 3; Close-It; $n = 0; while ((Windows-Of) -and $n++ -lt 200) { Start-Sleep -Milliseconds 10 }; Start-Sleep -Milliseconds 500; "try ${try}: app runs without a window: $([bool](Runs))"; [void][Start]::App($id, ''); Start-Sleep 3; $mutex.ReleaseMutex()
    "  after 3 s windows [$(Windows-Of)]"; Shot "again-held-$try"; Start-Sleep 7; "  after 10 s windows [$(Windows-Of)], app runs $([bool](Runs))"; End-All }
  '--- C: click on a notification while the app is open'
  foreach ($try in 1..3) { Open-App '/'; Drive tell '/einstellungen/mitteilungen'; Start-Sleep 9; Centre; Start-Sleep 4; if ($try -eq 1) { Shot 'live' }; Press; Start-Sleep 6; if ($try -eq 1) { Shot 'live-clicked' }; Drive where; Drive quit; Start-Sleep 6; End-All }
  if (Test-Path $stamp) {
  '--- D: click on a notification at a moment of a refresh without a window'
  foreach ($wait in 200, 600, 1000, 1200, 1400, 1700) { Open-App '/' | Out-Null; Drive present '/einstellungen/mitteilungen' | Out-Null; Start-Sleep 7; Set-Content $stamp 0 -NoNewline; Centre; Start-Sleep 4; [Hand]::RunTask(); $n = 0; while (-not (Runs) -and $n++ -lt 500) { Start-Sleep -Milliseconds 20 }
    $hidden = @(Runs | Sort-Object StartTime | % Id)[0]; Start-Sleep -Milliseconds $wait; $there = [bool](Runs); Press; Start-Sleep 14; "clicked $wait ms after its start, app ran: $there, the same app: $(@(Runs | % Id) -contains $hidden), windows [$(Windows-Of)]"; Shot "click-$wait"; End-All } }
} elseif ($What -eq 'share') {
  Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
  function Helper { "reminders.exe runs: $([bool](Get-Process reminders -ErrorAction SilentlyContinue))" }
  # The real mouse, so that the app is in front as with a student.
  function Tap($name) { $at = Drive place $name; if ($at -notmatch '^(\d+) (\d+)$') { return "no $name" }; Press 300 15; Start-Sleep 1; Press ([int]$Matches[1]) ([int]$Matches[2]); "clicked $name at $at" }
  # Clicks something in Windows' share window by its name.
  function Pick($name) { $all = [Windows.Automation.Condition]::TrueCondition
    foreach ($w in [Windows.Automation.AutomationElement]::RootElement.FindAll('Children', $all)) { if ($w.Current.Name -notmatch '^Share') { continue }
      foreach ($e in $w.FindAll('Descendants', $all)) { if ($e.Current.Name -eq $name) { $r = $e.Current.BoundingRectangle; Press ([int]($r.X + $r.Width / 2)) ([int]($r.Y + $r.Height / 2)); return "clicked $name in '$($w.Current.Name)'" } } }; "no $name in the share window" }
  New-Item -ItemType Directory -Force C:\film | Out-Null; Clear-Desk; Say 'Demo data. New documents of a module.'; Film; Open-App '/unterlagen/neu'; Drive state; Start-Sleep 3
  function Helpers { "helpers: $(@(Get-Process reminders -ErrorAction SilentlyContinue).Count)" }
  . "$Package\win.ps1"; $at = Drive place 'Alle teilen'; "button at $at"; $x, $y = [int[]]($at -split ' ')
  # Where Windows put its share window.
  function In-Share($dx, $dy) { $w = [Win]::All() | ? { $_ -match "^\d+ \[ApplicationFrameWindow\] '[^']*' explorer (\d+),(\d+) (\d+)x(\d+)" } | Select-Object -First 1; if (-not $w) { return 'no share window' }; $null = $w -match "explorer (\d+),(\d+) (\d+)x"; $left = [int]$Matches[1]; $top = [int]$Matches[2]; $px = if ($dx -lt 0) { $left + [int]$Matches[3] + $dx } else { $left + $dx }; Press $px ($top + $dy); "clicked $px,$($top + $dy)" }
  function Look($n) { "  helpers: $(@(Get-Process reminders -ErrorAction SilentlyContinue).Count), Explorer: $([bool]([Win]::All() -match 'Organisatorisches')), share window: $([bool]([Win]::All() -match "ApplicationFrameWindow\] '[^']*' explorer"))"; "  in front: $([Win]::One([Win]::GetForegroundWindow()))"; Shot $n }
  Clear-Desk; Press 650 58; Start-Sleep 1
  Say 'Alle teilen: the share window of Windows has every file.'; Press $x $y; Start-Sleep 7; Look '1-share-all'
  Say 'Closed with its X.'; In-Share -25 25; Start-Sleep 3; Look '2-closed'
  Say 'Again, and then a click in the app.'; Press $x $y; Start-Sleep 5; Press 650 58; Start-Sleep 2; Look '3-click-in-the-app'
  Say 'Shared again: a new share window.'; Press $x $y; Start-Sleep 8; Look '4-shared-again'
  Say 'And once more, with that one in front.'; Press $x $y; Start-Sleep 8; Look '5-once-more'
  Say 'Notepad picked.'; In-Share 456 297; Start-Sleep 8; Look '6-program'; Get-Process Notepad -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep 1; Look '6-notepad-closed'
  $one = Get-ChildItem "$([Environment]::GetFolderPath('MyDocuments'))\Studium Autopilot" -Recurse -Filter *.pdf | Select-Object -First 1
  Say 'One file.'; Press 650 58; Start-Sleep 1; Drive share ([uri]$one.FullName).AbsoluteUri; Start-Sleep 6; Look '7-share-one'; In-Share -25 25; Start-Sleep 3; Look '8-closed'; End-Film
} elseif ($What -eq 'again') {
  . "$Package\win.ps1"; New-Item -ItemType Directory -Force C:\film | Out-Null; Clear-Desk; Say 'again'; Open-App '/unterlagen/neu'; Drive state | Out-Null; Start-Sleep 3
  $at = Drive place 'Alle teilen'; "button at $at"; $x, $y = [int[]]($at -split ' ')
  function Look($n) { Start-Sleep 1; "  helpers: $(@(Get-Process reminders -ErrorAction SilentlyContinue).Count), Explorer: $([bool]([Win]::All() -match 'Organisatorisches'))"; "  in front: $([Win]::One([Win]::GetForegroundWindow()))"; [Win]::All() | ? { $_ -match "reminders|Share|Studium" } | % { "    $_" }; Shot $n }
  Say 'first share'; Press $x $y; Start-Sleep 7; Look 'a1-first'
  Say 'a click in the app'; Press 650 58; Start-Sleep 2; Look 'a2-clicked'
  Say 'second share'; Press $x $y; Start-Sleep 9; Look 'a3-second'
  Say 'third share, with the second in front'; Press $x $y; Start-Sleep 9; Look 'a4-third'; Start-Sleep 8; Look 'a4-later'
  Say 'Notepad picked'; Press 771 410; Start-Sleep 7; Look 'a5-picked'; Get-Process Notepad -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep 1
  Say 'fourth share, closed with its X'; Press 650 58; Start-Sleep 1; Press $x $y; Start-Sleep 7; Look 'a6-fourth'; Press 818 138; Start-Sleep 3; Look 'a7-closed'
  '--- what the helper saw'; Get-Content C:\share\share-trace.txt
} elseif ($What -eq 'film') {
  $wide = [Windows.Forms.Screen]::PrimaryScreen.Bounds.Width; "screen $wide"
  Keys 0x1B; Keys 0x5B, 0x4D; Start-Sleep 2
  # A fresh Windows holds banners back ("Do not disturb"): its bell in the notification centre turns that off.
  Keys 0x5B, 0x4E; Start-Sleep 4; Shot 'centre-before'; Press ($wide - 112) 33; Start-Sleep 2; Press ($wide - 62) 33; Start-Sleep 2; Shot 'centre-after'; Keys 0x5B, 0x4E; Start-Sleep 2; Wipe
  New-Item -ItemType Directory -Force C:\film | Out-Null; Clear-Desk; Say 'Demo data. The app is open.'
  $camera = Start-Process conhost.exe 'powershell -NoProfile -STA -WindowStyle Hidden -ExecutionPolicy Bypass -File C:\probe\camera.ps1' -WindowStyle Hidden -PassThru; Start-Sleep 3
  Open-App '/einstellungen/mitteilungen'; Drive state | Out-Null; Start-Sleep 7
  if (Test-Path $stamp) {
    Say 'The student closes the app.'; Drive quit; Clear-Desk; Start-Sleep 5; Wipe; Set-Content $stamp 0 -NoNewline
    Say 'An hour later Windows starts the refresh: no window.'; [Hand]::RunTask(); Watch-Run 60; Start-Sleep 5
    Say 'The app opened by hand: its log names the refresh.'; Open-App '/einstellungen/daten'; Drive log; Start-Sleep 7
    Say 'News, and the app is closed again.'; Drive present '/einstellungen/mitteilungen'; Clear-Desk; Start-Sleep 9
  } else {
    Say 'The app is closed. A reminder is due in 20 seconds.'; Drive plan 'A=20'; Clear-Desk; Start-Sleep 16; Say 'Windows shows the reminder.'; Start-Sleep 9 }
  Say 'A click in the notification centre opens its page.'; Keys 0x5B, 0x4E; Start-Sleep 4; Shot 'centre-news'; Press ($wide - 234) 160; Start-Sleep 14; Shot 'opened'
  New-Item C:\film\stop -ItemType File | Out-Null; Start-Sleep 2; "$(@(Get-ChildItem C:\film\*.jpg).Count) pictures"; tar -cf "$Out\film.tar" -C C:\film .
} else {
  if ($What -eq 'never') { Set-ItemProperty "HKCU:\Software\Microsoft\Windows\CurrentVersion\BackgroundAccessApplications\$family" -Name Disabled -Value 1 -Type DWord; foreach ($n in 'DisabledByUser', 'SleepDisabled') { Set-ItemProperty "HKCU:\Software\Microsoft\Windows\CurrentVersion\BackgroundAccessApplications\$family" -Name $n -Value 1 -Type DWord }; 'set to Never, as the switch in Windows writes it' }
  Set-Content $stamp 0 -NoNewline; "$(Time) waiting for Windows"; $t = Get-Date
  while (-not (Runs) -and ((Get-Date) - $t).TotalMinutes -lt 34) { Start-Sleep 1 }; "$(Time) started by Windows: $([bool](Runs))"; if (Runs) { Watch-Run 240 } }
Copy-Item "$d\*.log" $Out; '--- watch.log'; Get-Content "$d\watch.log" | % { $_.Substring(0, [Math]::Min(300, $_.Length)) }
