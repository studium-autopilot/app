. "$PSScriptRoot\screen.ps1"
$all = [Windows.Automation.Condition]::TrueCondition
function Board { foreach ($w in [Windows.Automation.AutomationElement]::RootElement.FindAll('Children', $all)) { $p = (Get-Process -Id $w.Current.ProcessId -ErrorAction SilentlyContinue).ProcessName; if (($p -match 'widget' -or ($p -eq 'msedgewebview2' -and $w.Current.Name -match 'Widget')) -and $w.Current.BoundingRectangle.Width -gt 200) { return $w } } }
function Elements($in) { foreach ($one in @($in)) { foreach ($e in $one.FindAll('Descendants', $all)) { if ($e.Current.Name -and -not $e.Current.BoundingRectangle.IsEmpty) { $e } } } }
function Boards { foreach ($w in [Windows.Automation.AutomationElement]::RootElement.FindAll('Children', $all)) { $p = (Get-Process -Id $w.Current.ProcessId -ErrorAction SilentlyContinue).ProcessName; if ($p -match 'widget' -or ($p -eq 'msedgewebview2' -and $w.Current.Name -match 'Widget')) { $w } } }
function Names($in = (Boards)) { if (-not $in) { 'no board window' }; Elements $in | % { "  $($_.Current.ControlType.ProgrammaticName -replace 'ControlType.') '$($_.Current.Name)' $($_.Current.BoundingRectangle)" } }
function Press($pattern, $in = (Boards)) { foreach ($e in (Elements $in)) { if ($e.Current.Name -match $pattern) { $r = $e.Current.BoundingRectangle; "press '$($e.Current.Name)' $r"; Click ([int]($r.X + $r.Width / 2)) ([int]($r.Y + $r.Height / 2)); return } }; "nothing matches $pattern" }
function Until($pattern, $seconds = 20) { $t = [Diagnostics.Stopwatch]::StartNew(); while ($t.Elapsed.TotalSeconds -lt $seconds) { if ((Names) -match $pattern) { return "'$pattern' after $([int]$t.Elapsed.TotalSeconds) s" }; Start-Sleep 1 }; "no '$pattern' in $seconds s" }
function Open { if (-not (Board)) { Keys 0x5B, 0x57; Start-Sleep 3 } }
function Log { Get-Content C:\ProgramData\sa-probe\provider.log -ErrorAction SilentlyContinue | % { $_.Substring(0, [Math]::Min(300, $_.Length)) } }
Add-Type -Namespace Probe -Name Win -MemberDefinition '[DllImport("user32.dll")] public static extern bool ShowWindow(System.IntPtr w, int how); [DllImport("user32.dll")] public static extern System.IntPtr FindWindow(string c, string t); [DllImport("user32.dll")] public static extern System.IntPtr FindWindowEx(System.IntPtr p, System.IntPtr a, string c, string t);'
# The console this runs in would lie in front of things and take clicks.
function Clear-Desk { $w = [Probe.Win]::FindWindow('ConsoleWindowClass', $null); if ($w -ne [IntPtr]::Zero) { [void][Probe.Win]::ShowWindow($w, 6) }; Start-Sleep 1 }
function Show-Board { if (-not (Board)) { Clear-Desk; Keys 0x5B, 0x57; Start-Sleep 5 } }
Add-Type -Namespace Probe -Name Mouse -MemberDefinition '[DllImport("user32.dll")] public static extern void mouse_event(uint f, int x, int y, int d, int e); [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);'
function Wheel($x, $y, $steps) { [void][Probe.Mouse]::SetCursorPos($x, $y); [Probe.Mouse]::mouse_event(0x800, 0, 0, 120 * $steps, 0); Start-Sleep 1 }
function Tool { $f = (Get-AppxPackage Probe.Widgets).PackageFamilyName; Invoke-CommandInDesktopPackage -PackageFamilyName $f -AppId App -Command C:\fx\app\tool.exe -Args ($args -join ' '); Start-Sleep 2 }
