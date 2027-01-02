# Pictures, keys and clicks on the runner's own desktop.
Add-Type -AssemblyName System.Windows.Forms, System.Drawing, UIAutomationClient, UIAutomationTypes
Add-Type 'using System; using System.Runtime.InteropServices; public class Hand { [DllImport("user32.dll")] public static extern bool SetProcessDPIAware(); [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y); [DllImport("user32.dll")] public static extern void mouse_event(uint f, int x, int y, uint d, IntPtr e); [DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, uint f, IntPtr e); }'
[void][Hand]::SetProcessDPIAware()
function Shot($n) { $b = [Windows.Forms.Screen]::PrimaryScreen.Bounds; $i = New-Object Drawing.Bitmap $b.Width, $b.Height; $g = [Drawing.Graphics]::FromImage($i); try { $g.CopyFromScreen(0, 0, 0, 0, $i.Size); $i.Save("$Out\$n.png") } catch { "no picture: $_" } }
function Keys([byte[]]$k) { foreach ($x in $k) { [Hand]::keybd_event($x, 0, 0, [IntPtr]::Zero) }; [array]::Reverse($k); foreach ($x in $k) { [Hand]::keybd_event($x, 0, 2, [IntPtr]::Zero) } }
function Click($x, $y) { [void][Hand]::SetCursorPos($x, $y); Start-Sleep -Milliseconds 400; [Hand]::mouse_event(2, 0, 0, 0, [IntPtr]::Zero); [Hand]::mouse_event(4, 0, 0, 0, [IntPtr]::Zero) }
function Windows { foreach ($w in [Windows.Automation.AutomationElement]::RootElement.FindAll('Children', [Windows.Automation.Condition]::TrueCondition)) { "window '$($w.Current.Name)' $($w.Current.ClassName) $($w.Current.BoundingRectangle)" } }
