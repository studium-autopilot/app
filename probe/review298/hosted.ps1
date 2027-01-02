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
$T = [Windows.UI.Notifications.ToastNotificationManager]
function Shot($n) { $b = [Windows.Forms.Screen]::PrimaryScreen.Bounds; $i = New-Object Drawing.Bitmap $b.Width, $b.Height; $g = [Drawing.Graphics]::FromImage($i); try { $g.CopyFromScreen(0, 0, 0, 0, $i.Size); $i.Save("$Out\$n.png") } catch { "no picture: $_" } }
function Waiting { @($T::CreateToastNotifier($id).GetScheduledToastNotifications()).Count }
function Shown { (@($T::History.GetHistory($id) | % { $_.Content.GetElementsByTagName('text').Item(0).InnerText + ' / ' + ($_.Content.GetElementsByTagName('text').Item(1).InnerText -replace "`n", ' / ') }) | Sort-Object) -join ' | ' }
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

'1: switched off in the app and closed at once, reminders.exe free'
Open-App $settings; Page where; "reminders with Windows $(Until 60 { (Waiting) -gt 0 }): $(Waiting)"
Page switch-close; "app gone $(Until 20 { -not (Runs) })"; Start-Sleep 2; "waiting $(Waiting), $(Kept), app runs $(Runs)"
'2: on again; off and closed at once while another run has the plan for 12 s: the app may wait 5 s at most, the plan must arrive all the same'
Open-App $settings; Page switch; "on: $(Until 60 { (Waiting) -gt 0 }): $(Waiting)"; Start-Sleep 2; Hold 12
Page switch-close; "app gone $(Until 20 { -not (Runs) }); reminders.exe still runs $(Runs reminders); waiting $(Waiting)"; "none waits $(Until 25 { (Waiting) -eq 0 }); reminders.exe gone $(Until 10 { -not (Runs reminders) }); $(Kept)"
'3: a click while the app closes, through the class Windows calls'
Open-App $settings; Page switch; "on: $(Until 60 { (Waiting) -gt 0 }): $(Waiting)"; Start-Sleep 2; Hold 4
Page switch-close; Start-Sleep -Milliseconds 700; "before the click: app runs $(Runs), window '$(Windows-Of)'"
try { [Com]::Click($id, "page:$settings"); 'clicked' } catch { "click: $_" }
"a window $(Until 25 { Windows-Of })"; Start-Sleep 8; Shot '3-clicked-while-closing'; "waiting $(Waiting), windows '$(Windows-Of)', main processes $(@(Get-CimInstance Win32_Process -Filter "Name='Studium Autopilot.exe'" | ? CommandLine -notmatch '--type=').Count)"
(Get-CimInstance Win32_Process -Filter "Name='Studium Autopilot.exe'" | ? CommandLine -notmatch '--type=').CommandLine -replace '^.*Autopilot.exe"?', 'started with:'
Kill-App
'4: the same with the mouse on the banner'
Open-App '/'; & C:\probe\node.exe C:\probe\drive.mjs state | Out-Null
$js = "studiumDesktop.notifications.replace([{ id: 'M', at: Date.now() + 15000, title: 'Frist morgen', body: 'Abgabe M in S100 morgen, 12:00', route: '$settings' }])"
Set-Content C:\probe\say.mjs (((Get-Content C:\probe\page.mjs -Raw) -replace 'process\.exit\(0\);\s*$', '') + "if (what === 'say') { await run(``$js``); }`nif (what === 'off-close') { await Promise.race([run(`"studiumDesktop.notifications.replace([]); window.close()`"), sleep(300)]); }`nprocess.exit(0);")
& C:\probe\node.exe C:\probe\say.mjs say; "banner due; shown $(Until 40 { (Shown) -match 'Abgabe M' })"
function Find { foreach ($w in [Windows.Automation.AutomationElement]::RootElement.FindAll('Children', [Windows.Automation.Condition]::TrueCondition)) { if ($w.Current.ClassName -notmatch 'CoreWindow|XamlExplorerHost|ControlCenter') { continue }; foreach ($e in $w.FindAll('Descendants', [Windows.Automation.Condition]::TrueCondition)) { if ($e.Current.Name -like '*Abgabe M*' -and $e.Current.BoundingRectangle.Width -gt 20) { return $e.Current.BoundingRectangle } } } }
$r = $null; for ($i = 0; $i -lt 10 -and -not $r; $i++) { $r = Find; if (-not $r) { Start-Sleep 1 } }; Shot '4-banner'
if (-not $r) { 'no banner found by name' } else { $x = [int]($r.X + $r.Width / 2); $y = [int]($r.Y + $r.Height / 2); "banner at $x,$y"; Hold 4
  & C:\probe\node.exe C:\probe\say.mjs off-close; Start-Sleep -Milliseconds 300; "before the click: app runs $(Runs), window '$(Windows-Of)'"
  [void][Com]::SetCursorPos($x, $y); Start-Sleep -Milliseconds 200; [Com]::mouse_event(2, 0, 0, 0, [IntPtr]::Zero); [Com]::mouse_event(4, 0, 0, 0, [IntPtr]::Zero)
  "a window $(Until 25 { Windows-Of })"; Start-Sleep 8; Shot '4-clicked-while-closing'
  (Get-CimInstance Win32_Process -Filter "Name='Studium Autopilot.exe'" | ? CommandLine -notmatch '--type=').CommandLine -replace '^.*Autopilot.exe"?', 'started with:' }
Kill-App; $T::History.Clear($id)
'5: shown with the app closed, one wiped away; the timed task runs again and again'
Open-App $settings; Drive plan A=15 C=20 | Out-Null; "both shown $(Until 60 { (Shown) -match 'Abgabe A' -and (Shown) -match 'Abgabe C' })"
foreach ($t in @($T::History.GetHistory($id))) { if ($t.Content.GetXml() -match 'Abgabe C') { $T::History.Remove($t.Tag, $t.Group, $id); 'C wiped away' } }
try { [Com]::RunTask() } catch { "task: $_" }; Start-Sleep 2; "task at once: $(Shown); $(Kept)"
Start-Sleep 70; foreach ($i in 1..3) { try { [Com]::RunTask() } catch { "task: $_" }; Start-Sleep 2; "task ${i}: $(Shown); $(Kept)" }
Open-App $settings; Start-Sleep 20; "app opened: $(Shown)"; Shot '5-app-opened'
'--- watch.log'; Get-Content "$d\watch.log" | % { $_.Substring(0, [Math]::Min(260, $_.Length)) }; Copy-Item "$d\*.log" $Out
