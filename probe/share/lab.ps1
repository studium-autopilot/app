# Which way of ending an open share window lets Windows open the next one. The helper alone, without the app; two invented files.
param([string]$Exe, [string]$Out)
$ErrorActionPreference = 'Continue'; New-Item -ItemType Directory -Force $Out, C:\lab | Out-Null
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type @'
using System; using System.Collections.Generic; using System.Diagnostics; using System.Runtime.InteropServices; using System.Text;
public static class Win {
  delegate bool Each(IntPtr w, IntPtr p);
  [DllImport("user32.dll")] static extern bool EnumWindows(Each e, IntPtr p);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr w, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr w, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr w);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr w, out uint p);
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr w, uint c);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr w, out R r);
  [DllImport("user32.dll")] static extern bool PostMessage(IntPtr w, uint m, IntPtr a, IntPtr b);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr w);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint x, uint y, uint d, IntPtr e);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  struct R { public int L, T, Rr, B; }
  public static string One(IntPtr w) { var t = new StringBuilder(200); var c = new StringBuilder(200); uint p; R r; GetWindowText(w, t, 200); GetClassName(w, c, 200); GetWindowThreadProcessId(w, out p); GetWindowRect(w, out r); string n = "?"; try { n = Process.GetProcessById((int)p).ProcessName; } catch {}
    return string.Format("{0} [{1}] '{2}' {3} {4},{5} {6}x{7} owner {8}", w, c, t, n, r.L, r.T, r.Rr - r.L, r.B - r.T, GetWindow(w, 4)); }
  public static List<string> All() { var l = new List<string>(); EnumWindows((w, p) => { if (IsWindowVisible(w)) l.Add(One(w)); return true; }, IntPtr.Zero); return l; }
  public static IntPtr Find(string process, string title) { var found = IntPtr.Zero; EnumWindows((w, p) => { if (!IsWindowVisible(w)) return true; var s = One(w); if (s.Contains("' " + process + " ") && (title == "" || s.Contains("'" + title + "'"))) { found = w; return false; } return true; }, IntPtr.Zero); return found; }
  public static void Close(IntPtr w) { PostMessage(w, 0x10, IntPtr.Zero, IntPtr.Zero); }
}
'@
# The runner's own first-start screens lie over everything.
function Clear-Desk { Stop-Process -Name WWAHost, wsl, WindowsTerminal -Force -ErrorAction SilentlyContinue }
Clear-Desk; Start-Sleep 2; [void][Win]::SetProcessDPIAware(); (New-Object -ComObject Shell.Application).MinimizeAll(); Start-Sleep 1
'x' * 2000 | Set-Content C:\lab\a.txt; 'y' * 2000 | Set-Content C:\lab\b.txt
# Stands for the app.
$app = Start-Process notepad -PassThru; Start-Sleep 4; $front = [Win]::Find('Notepad', ''); if ($front -eq [IntPtr]::Zero) { $front = [Win]::Find('notepad', '') }; "the app's stand-in: $([Win]::One($front))"
$before = [Win]::All()
function Shot($n) { $b = [Windows.Forms.Screen]::PrimaryScreen.Bounds; $i = New-Object Drawing.Bitmap $b.Width, $b.Height; $g = [Drawing.Graphics]::FromImage($i); try { $g.CopyFromScreen(0, 0, 0, 0, $i.Size); $i.Save("$Out\$n.png") } catch { "no picture: $_" } }
function Share($file) { $s = New-Object Diagnostics.ProcessStartInfo $Exe, 'share'; $s.UseShellExecute = $false; $s.RedirectStandardInput = $true; $s.RedirectStandardOutput = $true
  $p = [Diagnostics.Process]::Start($s); $p.StandardInput.Write((@{ title = 'two'; files = @($file); window = "$front" } | ConvertTo-Json -Compress)); $p.StandardInput.Close()
  $buffer = New-Object char[] 4; $read = $p.StandardOutput.ReadAsync($buffer, 0, 4); $t = Get-Date; $ok = $read.Wait(9000) -and $read.Result -gt 0
  [pscustomobject]@{ P = $p; Open = $ok; Ms = [int]((Get-Date) - $t).TotalMilliseconds } }
function New-Windows { [Win]::All() | ? { ($_ -split ' ')[0] -notin ($before | % { ($_ -split ' ')[0] }) } | % { "    $_" } }
function Share-Window { foreach ($n in 'ShellHost', 'ShareHost', 'ShellExperienceHost', 'explorer', 'svchost') { foreach ($l in (New-Windows)) { if ($l -match "' $n ") { return [IntPtr][long](($l.Trim() -split ' ')[0]) } } }; [IntPtr]::Zero }
function Clean { Get-Process reminders -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep -Milliseconds 500; for ($i = 0; $i -lt 3; $i++) { $w = Share-Window; if ($w -eq [IntPtr]::Zero) { break }; [Win]::Close($w); Start-Sleep 1 }; $left = @(New-Windows); if ($left) { "  left after cleaning:"; $left }; [void][Win]::SetForegroundWindow($front); Start-Sleep 2 }
$tries = [ordered]@{
  'nothing between' = { }
  'the app clicked between' = { $null = [Win]::SetForegroundWindow($front); Start-Sleep 2 }
  'the first helper killed, 4 s' = { Stop-Process -Id $one.P.Id -Force; Start-Sleep 4 }
  'the share window asked to close (WM_CLOSE)' = { [Win]::Close((Share-Window)); Start-Sleep 1; "  the first helper ended by itself: $($one.P.HasExited)" }
  'the unseen window asked to close' = { [Win]::Close([Win]::Find('reminders', '')); Start-Sleep 1; "  the first helper ended by itself: $($one.P.HasExited)" }
  'the app clicked, then WM_CLOSE' = { $null = [Win]::SetForegroundWindow($front); Start-Sleep 1; [Win]::Close((Share-Window)); Start-Sleep 1; "  the first helper ended by itself: $($one.P.HasExited)" }
}
$n = 0
foreach ($name in $tries.Keys) { $n++; "--- $n $name"; Clear-Desk; Start-Sleep 1; [void][Win]::SetForegroundWindow($front); $one = Share 'C:\lab\a.txt'; "  first: open $($one.Open) after $($one.Ms) ms"; Start-Sleep 3; if ($n -eq 1) { New-Windows; Shot '0-first' }
  . $tries[$name]; '  windows before the second:'; New-Windows; $two = Share 'C:\lab\b.txt'; "  SECOND: open $($two.Open) after $($two.Ms) ms"; Start-Sleep 2; New-Windows; "  in front: $([Win]::One([Win]::GetForegroundWindow()))"; Shot "$n-second"
  if (-not $two.Open) { $three = Share 'C:\lab\b.txt'; "  THIRD: open $($three.Open) after $($three.Ms) ms"; Start-Sleep 1; New-Windows; Shot "$n-third" }; Clean }
Stop-Process -Name notepad, Notepad -Force -ErrorAction SilentlyContinue
