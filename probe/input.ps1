# Real input as Windows gives it to a window: a mouse click or a finger's tap at a point of the screen, or a key.
param([string]$What, [int]$X = 0, [int]$Y = 0, [int]$Times = 1)
Add-Type @'
using System; using System.Runtime.InteropServices;
public static class In {
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint x, uint y, uint d, UIntPtr e);
  [DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, uint f, UIntPtr e);
  [StructLayout(LayoutKind.Sequential)] public struct P { public int x, y; }
  [StructLayout(LayoutKind.Sequential)] public struct R { public int l, t, r, b; }
  [StructLayout(LayoutKind.Sequential)] public struct Pointer { public uint type, id, frame, flags; public IntPtr dev, hwnd; public P px, hm, pxr, hmr; public uint time, hist; public int data; public uint keys; public ulong perf; public uint change; }
  [StructLayout(LayoutKind.Sequential)] public struct Touch { public Pointer p; public uint flags, mask; public R c, cr; public uint o, pr; }
  [DllImport("user32.dll", SetLastError = true)] public static extern bool InitializeTouchInjection(uint n, uint mode);
  [DllImport("user32.dll", SetLastError = true)] public static extern bool InjectTouchInput(uint n, [In] Touch[] t);
  public static string Tap(int x, int y) {
    if (!InitializeTouchInjection(1, 1)) return "no touch: " + Marshal.GetLastWin32Error();
    var t = new Touch[1]; t[0].p.type = 2; t[0].p.px.x = x; t[0].p.px.y = y; t[0].mask = 7; t[0].o = 90; t[0].pr = 32000;
    t[0].c.l = x - 2; t[0].c.r = x + 2; t[0].c.t = y - 2; t[0].c.b = y + 2;
    t[0].p.flags = 0x10000 | 2 | 4; if (!InjectTouchInput(1, t)) return "down: " + Marshal.GetLastWin32Error();
    System.Threading.Thread.Sleep(60); t[0].p.flags = 0x40000; if (!InjectTouchInput(1, t)) return "up: " + Marshal.GetLastWin32Error();
    return "tapped"; }
}
'@
foreach ($i in 1..$Times) {
  if ($What -eq 'click') { [In]::SetCursorPos($X, $Y) | Out-Null; Start-Sleep -Milliseconds 150; [In]::mouse_event(2, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 60; [In]::mouse_event(4, 0, 0, 0, [UIntPtr]::Zero); 'clicked' }
  if ($What -eq 'f5') { [In]::keybd_event(0x74, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 60; [In]::keybd_event(0x74, 0, 2, [UIntPtr]::Zero); 'F5' }
  if ($What -eq 'tap') { [In]::Tap($X, $Y) }
  Start-Sleep -Milliseconds 300
}
