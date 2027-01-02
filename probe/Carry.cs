// The share call from one carrier window after the other kind: carry.exe <kind> <x,y,w,h> <log> <file>...
// kinds: titled, plain (borderless, opaque), cutX,Y,W,H (plain, cut to that part), noredirect, glass, key (layered by a transparent colour), cloak
using System; using System.Collections.Generic; using System.Drawing; using System.IO; using System.Linq; using System.Runtime.InteropServices; using System.Runtime.InteropServices.WindowsRuntime; using System.Threading; using System.Windows.Forms;
using Windows.ApplicationModel.DataTransfer; using Windows.Foundation; using Windows.Storage;
[ComImport, Guid("3A3DCD6C-3EAB-43DC-BCDE-45671CE800C8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IInterop { DataTransferManager GetForWindow([In] IntPtr window, [In] ref Guid id); void ShowShareUIForWindow(IntPtr window); }
class Carrier : Form { public static string Kind; protected override CreateParams CreateParams { get { var c = base.CreateParams; if (Kind == "noredirect") c.ExStyle |= 0x00200000; return c; } }
  protected override void OnPaintBackground(PaintEventArgs e) { if (Kind == "glass") e.Graphics.Clear(Color.Black); else base.OnPaintBackground(e); } }
static class Carry { static string log; static void Say(string s) { File.AppendAllText(log, DateTime.Now.ToString("HH:mm:ss.fff ") + s + "\r\n"); } static Guid id = new Guid("A5CAEE9B-8708-49D1-8D36-67D25A8DA00C");
  [StructLayout(LayoutKind.Sequential)] struct M { public int L, R, T, B; } [DllImport("dwmapi.dll")] static extern int DwmExtendFrameIntoClientArea(IntPtr h, ref M m); [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr h, int a, ref int v, int n);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h); [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow(); [DllImport("user32.dll")] static extern void keybd_event(byte k, byte s, uint f, IntPtr e);
  static T Wait<T>(IAsyncOperation<T> o) { while (o.Status == AsyncStatus.Started) Thread.Sleep(5); return o.GetResults(); }
  static Rectangle Box(string s) { var n = Array.ConvertAll(s.Split(','), int.Parse); return new Rectangle(n[0], n[1], n[2], n[3]); }
  [STAThread] static void Main(string[] a) { log = a[2]; Carrier.Kind = a[0]; var files = new List<IStorageItem>(); foreach (var p in a.Skip(3)) files.Add(Wait(StorageFile.GetFileFromPathAsync(p)));
    var f = new Carrier { Text = "carrier", StartPosition = FormStartPosition.Manual, BackColor = Color.FromArgb(240, 240, 240) }; if (a[0] != "titled") { f.FormBorderStyle = FormBorderStyle.None; f.ShowInTaskbar = false; } f.Bounds = Box(a[1]);
    if (a[0].StartsWith("cut")) f.Region = new Region(Box(a[0].Substring(3))); if (a[0] == "key") { f.BackColor = Color.Magenta; f.TransparencyKey = Color.Magenta; }
    var t = new System.Windows.Forms.Timer { Interval = 40000 }; t.Tick += delegate { Say("over"); f.Close(); }; t.Start();
    f.Shown += delegate { try { if (a[0] == "glass") { var m = new M { L = -1, R = -1, T = -1, B = -1 }; DwmExtendFrameIntoClientArea(f.Handle, ref m); } if (a[0] == "cloak") { int on = 1; Say("cloak " + DwmSetWindowAttribute(f.Handle, 13, ref on, 4)); }
      keybd_event(0x87, 0, 0, IntPtr.Zero); keybd_event(0x87, 0, 2, IntPtr.Zero); SetForegroundWindow(f.Handle); f.Activate(); Say("in front " + (GetForegroundWindow() == f.Handle));
      var w = (IInterop)WindowsRuntimeMarshal.GetActivationFactory(typeof(DataTransferManager)); var mgr = w.GetForWindow(f.Handle, ref id);
      mgr.DataRequested += (s, e) => { Say("data requested"); var d = e.Request.Data; d.Properties.Title = "carrier"; d.SetStorageItems(files); d.ShareCompleted += delegate { Say("completed"); f.BeginInvoke(new Action(f.Close)); }; d.ShareCanceled += delegate { Say("canceled"); f.BeginInvoke(new Action(f.Close)); }; };
      mgr.TargetApplicationChosen += (s, e) => Say("chosen " + e.ApplicationName); w.ShowShareUIForWindow(f.Handle); Say("shown"); } catch (Exception e) { Say("failed " + e); } };
    Application.Run(f); Say("gone"); } }
