// Hands reminders to Windows, so that Windows shows them with no process of ours running, and answers as a background task.
//   reminders.exe <app id or -> schedule <tag> <unix seconds> <quiet|loud> <title> <body> <route>
//   reminders.exe <app id or -> list | clear | identity | register-task <minutes>
//   reminders.exe -Embedding / -task   started by Windows for the background task
using System; using System.IO; using System.Linq; using System.Runtime.InteropServices; using System.Threading;
using Windows.ApplicationModel.Background; using Windows.Data.Xml.Dom; using Windows.UI.Notifications;

[ComVisible(true), ClassInterface(ClassInterfaceType.None), Guid("6B1D3C0E-5F0B-4C57-9B62-2A6F4E1C7D10"), ComSourceInterfaces(typeof(IBackgroundTask))]
public class Tick : IBackgroundTask {
  [MTAThread] public void Run(IBackgroundTaskInstance task) { Program.Log("task ran: " + task.Task.Name);
    // The refresh: the app without a window, a process of its own, so that the task itself is over at once.
    try { System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "Probe.exe"), "--refresh") { UseShellExecute = false }); Program.Log("started the app without a window"); }
    catch (Exception e) { Program.Log("could not start the app: " + e.Message); }
    Program.Done.Set(); }
}
static class Program {
  public static readonly ManualResetEvent Done = new ManualResetEvent(false);
  static string LogFile { get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData), "sa-probe", "task.log"); } }
  public static void Log(string line) { Directory.CreateDirectory(Path.GetDirectoryName(LogFile)); File.AppendAllText(LogFile, DateTime.Now.ToString("HH:mm:ss ") + line + Environment.NewLine); }
  static ToastNotifier Notifier(string id) { return id == "-" ? ToastNotificationManager.CreateToastNotifier() : ToastNotificationManager.CreateToastNotifier(id); }
  [MTAThread] static int Main(string[] a) {
    try {
      if (a.Length > 0 && a[0].StartsWith("-") && a[0].Length > 1) {
        var services = new RegistrationServices();
        int cookie = services.RegisterTypeForComClients(typeof(Tick), RegistrationClassContext.LocalServer, RegistrationConnectionType.MultipleUse);
        bool ran = Done.WaitOne(20000); Thread.Sleep(300); services.UnregisterTypeForComClients(cookie); return ran ? 0 : 3;
      }
      string id = a[0];
      switch (a[1]) {
        case "identity": Console.WriteLine(Windows.ApplicationModel.Package.Current.Id.FullName); break;
        case "schedule": {
          var xml = new XmlDocument();
          xml.LoadXml("<toast><visual><binding template=\"ToastGeneric\"><text/><text/></binding></visual></toast>");
          ((XmlElement)xml.SelectSingleNode("/toast")).SetAttribute("launch", a[7]);
          var texts = xml.GetElementsByTagName("text"); texts.Item(0).AppendChild(xml.CreateTextNode(a[5])); texts.Item(1).AppendChild(xml.CreateTextNode(a[6]));
          var toast = new ScheduledToastNotification(xml, DateTimeOffset.FromUnixTimeSeconds(long.Parse(a[3]))) { Tag = a[2], Group = "reminders", SuppressPopup = a[4] == "quiet" };
          Notifier(id).AddToSchedule(toast); Console.WriteLine("scheduled " + a[2] + " " + toast.DeliveryTime.ToLocalTime().ToString("HH:mm:ss")); break; }
        case "list": {
          var n = Notifier(id); try { Console.WriteLine("setting " + n.Setting); } catch (Exception e) { Console.WriteLine("setting 0x" + e.HResult.ToString("X8")); }
          Console.WriteLine("waiting: " + string.Join(" ", n.GetScheduledToastNotifications().Select(t => t.Tag + "@" + t.DeliveryTime.ToLocalTime().ToString("HH:mm:ss"))));
          var shown = id == "-" ? ToastNotificationManager.History.GetHistory() : ToastNotificationManager.History.GetHistory(id);
          Console.WriteLine("shown: " + string.Join(" ", shown.Select(t => t.Tag))); break; }
        case "cancel": {
          var n = Notifier(id); foreach (var t in n.GetScheduledToastNotifications()) if (t.Tag == a[2]) n.RemoveFromSchedule(t);
          if (id == "-") ToastNotificationManager.History.Remove(a[2], "reminders"); else ToastNotificationManager.History.Remove(a[2], "reminders", id); Console.WriteLine("cancelled " + a[2]); break; }
        case "clear": {
          var n = Notifier(id); foreach (var t in n.GetScheduledToastNotifications()) n.RemoveFromSchedule(t);
          if (id == "-") ToastNotificationManager.History.Clear(); else ToastNotificationManager.History.Clear(id); Console.WriteLine("cleared"); break; }
        case "register-task": {
          foreach (var t in BackgroundTaskRegistration.AllTasks.Values) t.Unregister(true);
          foreach (var kind in new[] { "time", "present" }) {
            var b = new BackgroundTaskBuilder { Name = kind }; b.SetTaskEntryPointClsid(typeof(Tick).GUID);
            b.SetTrigger(kind == "time" ? (IBackgroundTrigger)new TimeTrigger(uint.Parse(a[2]), false) : new SystemTrigger(SystemTriggerType.UserPresent, false));
            try { b.Register(); Console.WriteLine("registered " + kind); } catch (Exception e) { Console.WriteLine("refused " + kind + ": " + e.Message); }
          } break; }
        default: return 2;
      }
      return 0;
    } catch (Exception e) { Console.WriteLine("error 0x" + e.HResult.ToString("X8") + " " + e.Message.Trim()); return 1; }
  }
}
