# Clicks the probe's newest notification with the real mouse: the banner if there is one, otherwise the one in the notification centre (Win+N).
param([string]$Text = 'Abgabe')
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
Add-Type 'using System; using System.Runtime.InteropServices; public class Hand { [DllImport("user32.dll")] public static extern bool SetProcessDPIAware(); [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y); [DllImport("user32.dll")] public static extern void mouse_event(uint f, int x, int y, uint d, IntPtr e); [DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, uint f, IntPtr e); }'
[void][Hand]::SetProcessDPIAware()
function Find {
  $root = [Windows.Automation.AutomationElement]::RootElement
  foreach ($w in $root.FindAll('Children', [Windows.Automation.Condition]::TrueCondition)) {
    if ($w.Current.ClassName -notmatch 'CoreWindow|XamlExplorerHost|ControlCenter|ApplicationFrame') { continue }
    foreach ($e in $w.FindAll('Descendants', [Windows.Automation.Condition]::TrueCondition)) { if ($e.Current.Name -like "*$Text*" -and -not $e.Current.BoundingRectangle.IsEmpty -and $e.Current.BoundingRectangle.Width -gt 20) { return $e } }
  }
}
$hit = Find; $where = 'banner'
if (-not $hit) { $where = 'notification centre'
  foreach ($k in 0x5B, 0x4E) { [Hand]::keybd_event($k, 0, 0, [IntPtr]::Zero) }; foreach ($k in 0x4E, 0x5B) { [Hand]::keybd_event($k, 0, 2, [IntPtr]::Zero) }
  for ($i = 0; $i -lt 10 -and -not $hit; $i++) { Start-Sleep 1; $hit = Find } }
# Not found by its name: where the newest one lies in the open notification centre of the virtual machine's 1280 x 800 screen.
if (-not $hit) { 'not found by name, clicking its place'; $x = 1040; $y = 275 } else {
$r = $hit.Current.BoundingRectangle; $x = [int]($r.X + $r.Width / 2); $y = [int]($r.Y + $r.Height / 2)
"clicking '$($hit.Current.Name)' ($($hit.Current.ClassName)) in the $where at $x,$y" }
[void][Hand]::SetCursorPos($x, $y); Start-Sleep -Milliseconds 500; [Hand]::mouse_event(2, 0, 0, 0, [IntPtr]::Zero); [Hand]::mouse_event(4, 0, 0, 0, [IntPtr]::Zero)
