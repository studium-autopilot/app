# The reviewer's own steps on the built package of the head.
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
$settings = '/einstellungen/mitteilungen'

'5: shown with the app closed, one wiped away; the timed task runs again and again'
Open-App $settings; Drive plan A=15 C=20 | Out-Null; "both shown $(Until 60 { (Shown) -match 'Abgabe A' -and (Shown) -match 'Abgabe C' })"
foreach ($t in @((Hist).GetHistory($id))) { if ($t.Content.GetXml() -match 'Abgabe C') { (Hist).Remove($t.Tag, $t.Group, $id); 'C wiped away' } }
try { [Com]::RunTask() } catch { "task: $_" }; Start-Sleep 2; "task at once: $(Shown); $(Kept)"
Start-Sleep 70; foreach ($i in 1..3) { try { [Com]::RunTask() } catch { "task: $_" }; Start-Sleep 2; "task ${i}: $(Shown); $(Kept)" }
Open-App $settings; Start-Sleep 20; "app opened: $(Shown)"; Shot '5-app-opened'
Kill-App; (Hist).Clear($id)
'6: one that came due before this Windows started, put into the plan by hand: dropped, so once as missed'
Open-App $settings; Drive plan X=3000 | Out-Null; Start-Sleep 2
$f = @(Get-ChildItem "$env:LOCALAPPDATA\Packages\$family" -Recurse -Filter windows-reminders.json)[0].FullName
$all = @(Get-Content $f -Raw | ConvertFrom-Json | % { $_ }); $up = (Get-CimInstance Win32_OperatingSystem).LastBootUpTime
$off = [DateTimeOffset]::new($up.AddMinutes(-3)).ToUnixTimeMilliseconds()
$one = $all[0] | ConvertTo-Json -Depth 5 | ConvertFrom-Json; $one.at = $off; $one.tag = 'byhand1'; $one.body = 'Abgabe Y in S100 morgen, 12:00'; foreach ($l in $one.late) { $l.until = $off + 86400000; $l.body = "Frist morgen`nAbgabe Y in S100 morgen, 12:00" }
$two = $one | ConvertTo-Json -Depth 5 | ConvertFrom-Json; $two.at = $off - 90000000; $two.tag = 'byhand2'; foreach ($l in $two.late) { $l.until = $two.at + 86400000; $l.body = 'Abgabe OLD' }
$three = $one | ConvertTo-Json -Depth 5 | ConvertFrom-Json; $three.at = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() - 120000; $three.tag = 'byhand3'; foreach ($l in $three.late) { $l.body = 'Abgabe WIPED' }
[IO.File]::WriteAllText($f, (ConvertTo-Json @($all + $one + $two + $three) -Depth 5)); Kept
foreach ($i in 1..3) { $w = [Diagnostics.Stopwatch]::StartNew(); try { [Com]::RunTask() } catch { "task: $_" }; "task took $($w.ElapsedMilliseconds) ms"; Start-Sleep 2; "task ${i}: $(Shown); $(Kept)"; if ($i -eq 1) { Shot '6-missed'; @((Hist).GetHistory($id) | % { $_.Content.GetXml() }); (Hist).Clear($id); 'wiped away' } }
Open-App $settings; Start-Sleep 20; "app opened: $(Shown); $(Kept)"
Get-WinEvent -FilterHashtable @{LogName='System'; Id=12,13,7001,7002; ProviderName='Microsoft-Windows-Kernel-General','Microsoft-Windows-Winlogon'} -MaxEvents 12 | % { $_.TimeCreated.ToUniversalTime().ToString('MM-dd HH:mm:ss') + ' ' + $_.Id }
'--- watch.log'; Get-Content "$d\watch.log" | % { $_.Substring(0, [Math]::Min(260, $_.Length)) }; Copy-Item "$d\*.log" $Out
