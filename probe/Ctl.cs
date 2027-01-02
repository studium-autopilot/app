// The same share call from a window of this program, seen or unseen, with every event written down: ctl.exe <opacity> <log> <file>...
using System; using System.Collections.Generic; using System.Drawing; using System.IO; using System.Linq; using System.Runtime.InteropServices; using System.Runtime.InteropServices.WindowsRuntime; using System.Threading; using System.Windows.Forms;
using Windows.ApplicationModel.DataTransfer; using Windows.Foundation; using Windows.Storage;
[ComImport, Guid("3A3DCD6C-3EAB-43DC-BCDE-45671CE800C8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IInterop { DataTransferManager GetForWindow([In] IntPtr window, [In] ref Guid id); void ShowShareUIForWindow(IntPtr window); }
static class Ctl { static string log; static void Say(string s) { File.AppendAllText(log, DateTime.Now.ToString("HH:mm:ss.fff ") + s + "\r\n"); } static Guid id = new Guid("A5CAEE9B-8708-49D1-8D36-67D25A8DA00C");
  static T Wait<T>(IAsyncOperation<T> o) { while (o.Status == AsyncStatus.Started) Thread.Sleep(5); return o.GetResults(); }
  [STAThread] static void Main(string[] a) { log = a[1]; var how = a[0].Split('@'); a[0] = how[0]; var b = how.Length > 1 ? Array.ConvertAll(how[1].Split(','), int.Parse) : new[] { 500, 200, 900, 800 }; var files = a.Skip(2).Select(p => (IStorageItem)Wait(StorageFile.GetFileFromPathAsync(p))).ToList(); if (how.Length > 2) Say("cut to nothing"); Say("supported " + DataTransferManager.IsSupported());
    var f = new Form { Text = "control", StartPosition = FormStartPosition.Manual, Bounds = new Rectangle(b[0], b[1], b[2], b[3]), Opacity = double.Parse(a[0], System.Globalization.CultureInfo.InvariantCulture) };
    if (a[0] != "1") { f.FormBorderStyle = FormBorderStyle.None; f.ShowInTaskbar = false; }
    if (how.Length > 2) f.Region = new Region(how[2] == "mid" ? new Rectangle(b[2] / 2, b[3] / 2, 1, 1) : new Rectangle(0, 0, 1, 1)); var t = new System.Windows.Forms.Timer { Interval = 25000 }; t.Tick += delegate { Say("over"); f.Close(); }; t.Start();
    f.Shown += delegate { try { f.Activate(); var w = (IInterop)WindowsRuntimeMarshal.GetActivationFactory(typeof(DataTransferManager)); var m = w.GetForWindow(f.Handle, ref id);
      m.DataRequested += (s, e) => { Say("data requested"); var d = e.Request.Data; d.Properties.Title = "control"; d.SetStorageItems(files); d.ShareCompleted += delegate { Say("completed"); }; d.ShareCanceled += delegate { Say("canceled"); }; d.Destroyed += delegate { Say("destroyed"); }; };
      m.TargetApplicationChosen += (s, e) => Say("chosen " + e.ApplicationName); w.ShowShareUIForWindow(f.Handle); Say("shown"); } catch (Exception e) { Say("failed " + e); } };
    Application.Run(f); } }
