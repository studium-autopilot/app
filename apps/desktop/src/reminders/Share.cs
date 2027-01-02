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
using Windows.Foundation.Metadata;
using Windows.Storage;

/// <summary>Windows' interface for a desktop program's share window (shobjidl_core.h).</summary>
[ComImport, Guid("3A3DCD6C-3EAB-43DC-BCDE-45671CE800C8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IDataTransferManagerInterop {
  DataTransferManager GetForWindow([In] IntPtr window, [In] ref Guid id);
  void ShowShareUIForWindow(IntPtr window);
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

  static void Open(JsonObject what) {
    SetProcessDPIAware();
    var files = what.GetNamedArray("files").Select(path => (IStorageItem)Wait(StorageFile.GetFileFromPathAsync(path.GetString()))).ToList();
    Edges app;
    GetWindowRect(new IntPtr(long.Parse(what.GetNamedString("window"))), out app);
    Exception failure = null;
    using (var cover = Carrier(Rectangle.FromLTRB(app.Left, app.Top, app.Right, app.Bottom)))
    using (var longest = new System.Windows.Forms.Timer { Interval = LongestMs })
    using (var opens = new System.Windows.Forms.Timer { Interval = OpensWithinMs }) {
      Action end = () => cover.BeginInvoke(new Action(cover.Close));
      longest.Tick += delegate { cover.Close(); };
      longest.Start();
      opens.Tick += delegate { failure = new TimeoutException(); cover.Close(); };
      // A click beside the share window closes that one; the app must never lie under this one without it.
      cover.MouseDown += delegate { cover.Close(); };
      cover.Shown += delegate {
        try {
          SetForegroundWindow(cover.Handle);
          var windows = (IDataTransferManagerInterop)WindowsRuntimeMarshal.GetActivationFactory(typeof(DataTransferManager));
          var manager = windows.GetForWindow(cover.Handle, ref managerId);
          manager.DataRequested += (sender, asked) => {
            cover.BeginInvoke(new Action(opens.Stop));
            Console.Write("open");
            var data = asked.Request.Data;
            data.Properties.Title = what.GetNamedString("title");
            data.SetStorageItems(files);
            data.ShareCompleted += delegate { end(); };
            data.ShareCanceled += delegate { end(); };
          };
          // The app is the student's again while the program they picked takes the files.
          manager.TargetApplicationChosen += delegate { cover.BeginInvoke(new Action(() => cover.Size = new System.Drawing.Size(1, 1))); };
          opens.Start();
          windows.ShowShareUIForWindow(cover.Handle);
        } catch (Exception error) { failure = error; cover.Close(); }
      };
      Application.Run(cover);
    }
    if (failure != null) throw failure;
  }

  /// <summary>Windows 11 places its share window over a window of one pixel as well, which leaves the app to the student.</summary>
  static Form Carrier(Rectangle app) {
    var carrier = new Form { FormBorderStyle = FormBorderStyle.None, ShowInTaskbar = false, StartPosition = FormStartPosition.Manual };
    if (ApiInformation.IsApiContractPresent("Windows.Foundation.UniversalApiContract", 14)) carrier.Bounds = new Rectangle(app.Left + app.Width / 2, app.Top + app.Height / 2, 1, 1);
    else { carrier.Opacity = 0.01; carrier.Bounds = app; }
    return carrier;
  }

  static T Wait<T>(IAsyncOperation<T> running) {
    while (running.Status == AsyncStatus.Started) Thread.Sleep(5);
    return running.GetResults();
  }
}
