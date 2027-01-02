// Stands in for the program a student shares to: writes down which files Windows hands over, whole or not. With C:\t\hold it takes 20 s.
using System; using System.IO; using System.Linq; using System.Threading; using System.Runtime.InteropServices.WindowsRuntime;
using Windows.ApplicationModel; using Windows.ApplicationModel.Activation; using Windows.ApplicationModel.DataTransfer; using Windows.ApplicationModel.DataTransfer.ShareTarget; using Windows.Storage; using Windows.Foundation;
static class Recv {
  static void Say(string s) { File.AppendAllText(@"C:\t\recv.log", DateTime.Now.ToString("HH:mm:ss.fff ") + s + "\r\n"); }
  static T Wait<T>(IAsyncOperation<T> o) { while (o.Status == AsyncStatus.Started) Thread.Sleep(5); return o.GetResults(); }
  [MTAThread] static void Main() {
    try {
      var a = AppInstance.GetActivatedEventArgs() as ShareTargetActivatedEventArgs; if (a == null) { Say("started without files"); return; }
      var op = a.ShareOperation; Say("title '" + op.Data.Properties.Title + "' formats " + string.Join(",", op.Data.AvailableFormats)); op.ReportStarted();
      foreach (var item in Wait(op.Data.GetStorageItemsAsync())) { string got; try { got = new FileInfo(item.Path).Length + " bytes, read " + File.ReadAllBytes(item.Path).Length; } catch (Exception e) { got = e.GetType().Name + " " + e.Message; } Say("file '" + item.Name + "' name length " + item.Name.Length + " path length " + item.Path.Length + ": " + got); }
      if (File.Exists(@"C:\t\hold")) Thread.Sleep(20000); op.ReportDataRetrieved(); op.ReportCompleted(); Say("completed");
    } catch (Exception e) { Say("failed " + e); }
  }
}
