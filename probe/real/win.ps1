# Every window on the screen, front to back, with its owner and program.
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
