using System;
using System.Collections.Generic;
using System.Drawing;
using System.Linq;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.WindowsRuntime;
using System.Threading;
using System.Windows.Forms;
using Windows.ApplicationModel.DataTransfer;
using Windows.Data.Json;
using Windows.Foundation;
using Windows.Storage;

/// <summary>Windows' interface for a desktop program's share window (shobjidl_core.h).</summary>
[ComImport, Guid("3A3DCD6C-3EAB-43DC-BCDE-45671CE800C8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IDataTransferManagerInterop {
  DataTransferManager GetForWindow([In] IntPtr window, [In] ref Guid id);
  void ShowShareUIForWindow(IntPtr window);
}

/// <summary>
/// The unseen window that carries the share window. Windows 11 needs only one pixel of it, which leaves the app to the student. Windows 10
/// draws the share window inside it, so there it is as large as the app's, and at least as large as the share window.
/// </summary>
class Carrier : Form {
  const int ToolWindow = 0x80, AppWindow = 0x40000;
  /// <summary>Of Windows 10's share window, at 100 % scaling.</summary>
  const int NeededWidth = 420, NeededHeight = 680;
  readonly Rectangle bounds;

  public Carrier(Rectangle app) {
    FormBorderStyle = FormBorderStyle.None;
    StartPosition = FormStartPosition.Manual;
    bool eleven = Windows.Foundation.Metadata.ApiInformation.IsApiContractPresent("Windows.Foundation.UniversalApiContract", 14);
    float scale;
    using (var screen = Graphics.FromHwnd(IntPtr.Zero)) scale = screen.DpiX / 96;
    // Windows puts the share window in the middle of this one, so that has to be on the screen.
    var screenArea = Screen.FromRectangle(app).WorkingArea;
    var seen = Rectangle.Intersect(app, screenArea);
    int width = eleven ? 1 : Math.Max(seen.Width, (int)(NeededWidth * scale)), height = eleven ? 1 : Math.Max(seen.Height, (int)(NeededHeight * scale));
    bounds = new Rectangle(Within(seen.Left + (seen.Width - width) / 2, screenArea.Left, screenArea.Right - width), Within(seen.Top + (seen.Height - height) / 2, screenArea.Top, screenArea.Bottom - height), width, height);
    if (!eleven) Opacity = 0.01;
  }

  static int Within(int at, int least, int most) { return Math.Max(least, Math.Min(at, most)); }

  /// <summary>
  /// Keeps it out of the taskbar. `ShowInTaskbar = false` would as well, but gives it an unseen owner, and Windows 10 makes the share
  /// window as small as that one.
  /// </summary>
  protected override CreateParams CreateParams {
    get { var made = base.CreateParams; made.ExStyle = (made.ExStyle | ToolWindow) & ~AppWindow; return made; }
  }

  /// <summary>Only now: a window is made no smaller than one with a title bar.</summary>
  protected override void OnLoad(EventArgs e) { base.OnLoad(e); Bounds = bounds; }
}

/// <summary>
/// Windows' share window with the files the student chose, over the app's window. Windows opens it only for a window of the process that
/// asks, so an unseen one of this program lies over the app's and carries it. Ends when the files were shared or the student closed it.
/// </summary>
static class Share {
  /// <summary>A mail that stays open in the program the student picked: that one has the files long before.</summary>
  const int LongestMs = 10 * 60000;
  /// <summary>Windows asks for the files as its window opens, about a second after the call.</summary>
  const int OpensWithinMs = 15000;
  static Guid managerId = new Guid("A5CAEE9B-8708-49D1-8D36-67D25A8DA00C");

  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr window, out Edges edges);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr window);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  struct Edges { public int Left, Top, Right, Bottom; }

  /// <summary>`window`: the app's. `title`: what the share window calls the files. `files`: their full paths.</summary>
  public static void Files(JsonObject what) {
    Exception failure = null;
    var thread = new Thread(() => { try { Open(what); } catch (Exception error) { failure = error; } });
    thread.SetApartmentState(ApartmentState.STA);
    thread.Start();
    thread.Join();
    if (failure != null) throw failure;
  }

  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  static void Trace(string what) { System.IO.File.AppendAllText(@"C:\share\share-trace.txt", DateTime.UtcNow.ToString("HH:mm:ss.fff") + " " + System.Diagnostics.Process.GetCurrentProcess().Id + " " + what + "\r\n"); }

  static void Open(JsonObject what) {
    SetProcessDPIAware();
    var files = what.GetNamedArray("files").Select(path => (IStorageItem)Wait(StorageFile.GetFileFromPathAsync(path.GetString()))).ToList();
    Edges app;
    GetWindowRect(new IntPtr(long.Parse(what.GetNamedString("window"))), out app);
    Exception failure = null; int asks = 0;
    using (var cover = new Carrier(Rectangle.FromLTRB(app.Left, app.Top, app.Right, app.Bottom)))
    using (var longest = new System.Windows.Forms.Timer { Interval = LongestMs })
    using (var opens = new System.Windows.Forms.Timer { Interval = OpensWithinMs }) {
      Action end = () => cover.BeginInvoke(new Action(cover.Close));
      longest.Tick += delegate { cover.Close(); };
      longest.Start();
      opens.Tick += delegate { Trace("never asked"); failure = new TimeoutException(); cover.Close(); };
      // A click beside the share window closes that one; the app must never lie under this one without it.
      cover.MouseDown += delegate { cover.Close(); };
      cover.Shown += delegate {
        try {
          Trace("foreground given: " + SetForegroundWindow(cover.Handle) + ", is it: " + (GetForegroundWindow() == cover.Handle));
          var windows = (IDataTransferManagerInterop)WindowsRuntimeMarshal.GetActivationFactory(typeof(DataTransferManager));
          var manager = windows.GetForWindow(cover.Handle, ref managerId);
          manager.DataRequested += (sender, asked) => {
            cover.BeginInvoke(new Action(opens.Stop));
            asks++; Trace("asked for the files");
            Console.Write("open");
            var data = asked.Request.Data;
            data.Properties.Title = what.GetNamedString("title");
            data.SetStorageItems(files);
            data.ShareCompleted += delegate { Trace("completed"); end(); };
            data.ShareCanceled += delegate { Trace("canceled"); end(); };
          };
          // The app is the student's again while the program they picked takes the files.
          manager.TargetApplicationChosen += delegate { cover.BeginInvoke(new Action(() => cover.Size = new System.Drawing.Size(1, 1))); };
          opens.Start();
          var again = new System.Windows.Forms.Timer { Interval = 3000 };
          again.Tick += delegate { again.Stop(); if (asks == 0) { Trace("again, foreground: " + SetForegroundWindow(cover.Handle)); windows.ShowShareUIForWindow(cover.Handle); } };
          again.Start();
          windows.ShowShareUIForWindow(cover.Handle); Trace("shown");
        } catch (Exception error) { failure = error; cover.Close(); }
      };
      Application.Run(cover);
    }
    if (failure != null) throw failure;
  }

  static T Wait<T>(IAsyncOperation<T> running) {
    while (running.Status == AsyncStatus.Started) Thread.Sleep(5);
    return running.GetResults();
  }
}
