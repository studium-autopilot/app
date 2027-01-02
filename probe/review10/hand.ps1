# The student's own hand, by mouse and keys. hand.ps1 click <text> [centre] | clear
param([string]$What, [string]$Text = 'Abgabe', [string]$Where = '')
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
Add-Type 'using System; using System.Runtime.InteropServices; public class Hand { [DllImport("user32.dll")] public static extern bool SetProcessDPIAware(); [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y); [DllImport("user32.dll")] public static extern void mouse_event(uint f, int x, int y, uint d, IntPtr e); [DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, uint f, IntPtr e); [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow(); }'
[void][Hand]::SetProcessDPIAware(); $any = [Windows.Automation.Condition]::TrueCondition
function Find($pattern) { $tops = @([Windows.Automation.AutomationElement]::RootElement.FindAll('Children', $any)); try { $tops = @([Windows.Automation.AutomationElement]::FromHandle([Hand]::GetForegroundWindow())) + $tops } catch { }
  foreach ($w in $tops) { if ($w.Current.ClassName -notmatch 'CoreWindow|XamlExplorerHost|ControlCenter|ApplicationFrame') { continue }
    foreach ($e in $w.FindAll('Descendants', $any)) { if ($e.Current.Name -match $pattern -and $e.Current.BoundingRectangle.Width -gt 20) { return $e } } } }
function Press($e) { $r = $e.Current.BoundingRectangle; $x = [int]($r.X + $r.Width / 2); $y = [int]($r.Y + $r.Height / 2); [void][Hand]::SetCursorPos($x, $y); Start-Sleep -Milliseconds 600; [Hand]::mouse_event(2, 0, 0, 0, [IntPtr]::Zero); [Hand]::mouse_event(4, 0, 0, 0, [IntPtr]::Zero); "pressed '$($e.Current.Name)' ($($e.Current.ClassName)) at $x,$y" }
function Centre { $k = if ([Environment]::OSVersion.Version.Build -lt 22000) { 0x41 } else { 0x4E }; [Hand]::keybd_event(0x5B, 0, 0, [IntPtr]::Zero); [Hand]::keybd_event($k, 0, 0, [IntPtr]::Zero); [Hand]::keybd_event($k, 0, 2, [IntPtr]::Zero); [Hand]::keybd_event(0x5B, 0, 2, [IntPtr]::Zero); Start-Sleep 3 }
if ($What -eq 'clear' -or $Where) { Centre }; $pattern = if ($What -eq 'clear') { '^Clear all' } else { $Text }
for ($i = 0; $i -lt 8; $i++) { $hit = Find $pattern; if ($hit) { break }; Start-Sleep 1 }
if ($hit) { Press $hit } else { "nothing to press matches $pattern; windows: $(([Windows.Automation.AutomationElement]::RootElement.FindAll('Children', $any) | % { $_.Current.ClassName + ' ' + $_.Current.Name }) -join ', ')" }
if ($What -eq 'clear') { Start-Sleep 2; Centre }
