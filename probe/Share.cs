// Opens Windows' share window with files, from a process beside the app.   share.exe <app | own> <the app's window handle> <files…>
// "app": for the app's window, which belongs to another process. "own": for a small window of this process, placed over the app's.
using System; using System.Collections.Generic; using System.Drawing; using System.Runtime.InteropServices; using System.Runtime.InteropServices.WindowsRuntime; using System.Windows.Forms;
using Windows.ApplicationModel.DataTransfer; using Windows.Storage;
[ComImport, Guid("3A3DCD6C-3EAB-43DC-BCDE-45671CE800C8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IShareInterop { DataTransferManager GetForWindow([In] IntPtr window, [In] ref Guid id); void ShowShareUIForWindow(IntPtr window); }
static class Share {
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr w, out Rect r); [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr w);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  struct Rect { public int L, T, R, B; }
  static void Log(string t) { System.IO.File.AppendAllText(@"C:\ProgramData\sa-probe\share.log", DateTime.Now.ToString("HH:mm:ss.fff ") + t + Environment.NewLine); }
  [STAThread] static void Main(string[] a) {
    SetProcessDPIAware(); string mode = a[0]; var app = new IntPtr(long.Parse(a[1])); var files = new List<IStorageItem>();
    try {
      for (int i = 2; i < a.Length; i++) { var get = StorageFile.GetFileFromPathAsync(a[i]); while (get.Status == Windows.Foundation.AsyncStatus.Started) { Application.DoEvents(); System.Threading.Thread.Sleep(5); } files.Add(get.GetResults()); }
      Log(mode + ": " + files.Count + " files");
      Rect r; GetWindowRect(app, out r);
      var form = new Form { FormBorderStyle = FormBorderStyle.None, ShowInTaskbar = false, StartPosition = FormStartPosition.Manual, Opacity = mode == "own" ? 0.01 : 0, Bounds = new Rectangle(r.L, r.T, r.R - r.L, r.B - r.T) };
      var end = new Timer { Interval = 25000 }; end.Tick += delegate { Log(mode + ": over"); Application.Exit(); };
      form.Shown += delegate {
        try {
          var window = mode == "own" ? form.Handle : app; if (mode == "own") SetForegroundWindow(window);
          var interop = (IShareInterop)WindowsRuntimeMarshal.GetActivationFactory(typeof(DataTransferManager)); var id = new Guid("A5CAEE9B-8708-49D1-8D36-67D25A8DA00C");
          var manager = interop.GetForWindow(window, ref id); Log(mode + ": manager ok");
          manager.DataRequested += (s, e) => { e.Request.Data.Properties.Title = files.Count == 1 ? files[0].Name : files.Count + " Dateien"; e.Request.Data.SetStorageItems(files); Log(mode + ": Windows asked for the files"); };
          manager.TargetApplicationChosen += (s, e) => Log(mode + ": chosen " + e.ApplicationName);
          interop.ShowShareUIForWindow(window); Log(mode + ": share window asked for");
        } catch (Exception x) { Log(mode + ": failed 0x" + x.HResult.ToString("X8") + " " + x.Message.Trim()); Application.Exit(); }
      };
      end.Start(); Application.Run(form);
    } catch (Exception x) { Log(mode + ": failed 0x" + x.HResult.ToString("X8") + " " + (x.InnerException ?? x).Message.Trim()); }
  }
}
