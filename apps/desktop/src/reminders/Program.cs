/*
 * Hands the student's reminders to Windows, which shows them while the app is closed (docs/desktop.md › Reminders). Only in the Store
 * package: Windows takes them from an app with a package identity. It has no words and no time zone of its own and never uses the network; the app's refresh (`Refresh.cs`) does.
 *
 *   reminders.exe sync      the app's whole plan from standard input instead of the one before
 *   reminders.exe settle    shows what Windows didn't because the PC was off or asleep, marked as missed
 *   reminders.exe refresh   "on" or "off" from standard input: whether the task below also starts the app to refresh
 *   reminders.exe network   prints what the network costs the student (`Network.cs`)
 *   reminders.exe share     Windows' share window with the files named on standard input (`Share.cs`)
 *   reminders.exe check     answers the cases of scripts/remindersCheck.mjs
 *   reminders.exe -Embedding   Windows' timed task: settle, and the app's refresh when one is due
 *
 * A failure ends with 1 and its code on standard error, never with a reminder's words.
 */
using System;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
using Windows.ApplicationModel.Background;
using Windows.Data.Json;
using Windows.Data.Xml.Dom;
using Windows.UI.Notifications;

[assembly: AssemblyTitle("Studium Autopilot: Erinnerungen")]
[assembly: AssemblyProduct("Studium Autopilot")]

// The class `TASK_CLASS_ID` of scripts/storeExtensions.mjs.
[ComVisible(true), ClassInterface(ClassInterfaceType.None), Guid("B0A3E5C7-0F4D-4E5B-8E52-6C1A7F0D2E94"), ComSourceInterfaces(typeof(IBackgroundTask))]
public class SettleTask : IBackgroundTask {
  public static readonly ManualResetEvent Over = new ManualResetEvent(false);
  [MTAThread] public void Run(IBackgroundTaskInstance instance) {
    // A log that can't be read is no reason to go without the refresh.
    try { Program.Alone(Program.Settle); } finally { try { Program.Alone(() => Refresh.StartWhenDue(Program.Now)); } finally { Over.Set(); } }
  }
}

static class Program {
  const string Group = "reminders";
  /// <summary>The shortest interval Windows allows.</summary>
  const uint TaskMinutes = 15;

  [MTAThread] static int Main(string[] args) {
    try {
      switch (args.Length == 1 ? args[0] : "") {
        case "sync": string plan = Input(); Alone(() => Sync(Plan.Parse(plan))); return 0;
        case "settle": Alone(Settle); return 0;
        case "refresh": bool on = Input() == "on"; Alone(() => { Refresh.Keep(on, Now); WatchFor(on || Plan.Load().Count > 0); }); return 0;
        case "network": Console.Write(Network.DataUse); return 0;
        case "share": Share.Files(JsonObject.Parse(Input())); return 0;
        case "check": Check(JsonArray.Parse(Input())); return 0;
        case "-Embedding": return Serve();
        default: return 2;
      }
    } catch (Exception error) {
      Console.Error.Write("0x" + error.HResult.ToString("X8"));
      return 1;
    }
  }

  static string Input() {
    using (var reader = new System.IO.StreamReader(Console.OpenStandardInput(), new System.Text.UTF8Encoding(false))) return reader.ReadToEnd();
  }

  /// <summary>The task and the app can want the plan at the same time.</summary>
  public static void Alone(Action act) {
    using (var mutex = new Mutex(false, "Local\\StudiumAutopilotReminders")) {
      try { if (!mutex.WaitOne(20000)) throw new TimeoutException(); } catch (AbandonedMutexException) { }
      try { act(); } finally { mutex.ReleaseMutex(); }
    }
  }

  public static long Now { get { return DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(); } }

  static int Serve() {
    var services = new RegistrationServices();
    int cookie = services.RegisterTypeForComClients(typeof(SettleTask), RegistrationClassContext.LocalServer, RegistrationConnectionType.MultipleUse);
    bool ran = SettleTask.Over.WaitOne(60000);
    Thread.Sleep(200); // The call from Windows returns first.
    services.UnregisterTypeForComClients(cookie);
    return ran ? 0 : 1;
  }

  static void Sync(List<Reminder> next) {
    Exception unsettled = null;
    // What was missed is the lesser half: the new plan must reach Windows even when its log can't be read.
    try { Settle(); } catch (Exception error) { unsettled = error; }
    var before = Plan.Load();
    long now = Now;
    var ahead = next.Where(one => one.At > now).ToList();
    // Due, but Windows hasn't said yet whether it showed them. With the switch off nothing may ring any more.
    var open = next.Count == 0 ? new List<Reminder>() : before.Where(one => one.At <= now).ToList();
    // Saved first: a reminder Windows holds that the file doesn't know could ring after the student switched them off.
    Plan.Save(open.Concat(ahead));
    var notifier = ToastNotificationManager.CreateToastNotifier();
    var keep = new HashSet<string>(ahead.Concat(open).Select(one => one.Tag));
    var there = notifier.GetScheduledToastNotifications();
    var held = new HashSet<string>(there.Select(toast => toast.Tag));
    var refused = Plan.Exchange(ahead.Where(one => !held.Contains(one.Tag)), there.Where(toast => !keep.Contains(toast.Tag)), one => {
      var xml = Toast(one.Json, one.Json);
      // Windows refuses a time that has passed when the call arrives.
      if (one.At < Now + 2000) notifier.Show(new ToastNotification(xml) { Tag = one.Tag, Group = Group });
      else notifier.AddToSchedule(new ScheduledToastNotification(xml, DateTimeOffset.FromUnixTimeMilliseconds(one.At)) { Tag = one.Tag, Group = Group });
    }, notifier.RemoveFromSchedule);
    WatchFor(ahead.Count + open.Count > 0 || Refresh.Wanted);
    if ((unsettled ?? refused) != null) throw unsettled ?? refused;
  }

  public static void Settle() {
    var plan = Plan.Load();
    long now = Now;
    if (!plan.Any(one => one.At <= now)) return;
    var notifier = ToastNotificationManager.CreateToastNotifier();
    var held = notifier.GetScheduledToastNotifications();
    var waiting = new HashSet<string>(held.Select(toast => toast.Tag));
    var listed = new HashSet<string>(ToastNotificationManager.History.GetHistory().Select(toast => toast.Tag));
    var left = new List<Reminder>(); var missed = new List<Reminder>();
    foreach (var one in plan) {
      var outcome = one.At > now ? Outcome.Wait : one.Settle(now, waiting.Contains(one.Tag), listed.Contains(one.Tag), () => Presence.At(one.At, Presence.Around(one.At, now)));
      if (outcome == Outcome.Wait) left.Add(one);
      if (outcome == Outcome.Missed) missed.Add(one);
    }
    // Saved before they show: a crash between the two loses one rather than ringing it every quarter of an hour.
    if (left.Count < plan.Count) Plan.Save(left);
    // What is settled must not come from Windows as well.
    var wait = new HashSet<string>(left.Select(one => one.Tag));
    foreach (var toast in held) if (!wait.Contains(toast.Tag)) notifier.RemoveFromSchedule(toast);
    foreach (var one in missed) notifier.Show(new ToastNotification(Toast(one.LateAt(now), one.Json)) { Tag = one.Tag, Group = Group });
  }

  /// <summary>Two lines and the page a click opens, without a sound, as the app's own notifications (`toasts.ts`).</summary>
  static XmlDocument Toast(JsonObject words, JsonObject reminder) {
    var xml = new XmlDocument();
    xml.LoadXml("<toast><visual><binding template=\"ToastGeneric\"><text/><text/></binding></visual><audio silent=\"true\"/></toast>");
    ((XmlElement)xml.SelectSingleNode("/toast")).SetAttribute("launch", reminder.GetNamedString("launch"));
    var texts = xml.GetElementsByTagName("text");
    texts.Item(0).AppendChild(xml.CreateTextNode(words.GetNamedString("title")));
    texts.Item(1).AppendChild(xml.CreateTextNode(words.GetNamedString("body")));
    return xml;
  }

  /// <summary>Windows starts the task only while there are reminders or refreshes to come. Registered anew after an update, and otherwise left alone: that would start its interval again.</summary>
  static void WatchFor(bool wanted) {
    var version = Windows.ApplicationModel.Package.Current.Id.Version;
    string name = "reminders " + version.Major + "." + version.Minor + "." + version.Build;
    bool there = false;
    foreach (var task in BackgroundTaskRegistration.AllTasks.Values) if (wanted && task.Name == name) there = true; else task.Unregister(true);
    if (!wanted || there) return;
    var builder = new BackgroundTaskBuilder { Name = name };
    builder.SetTaskEntryPointClsid(typeof(SettleTask).GUID);
    builder.SetTrigger(new TimeTrigger(TaskMinutes, false));
    builder.Register();
  }

  /// <summary>What an exchange did, in its order, where Windows refuses what starts with "refused".</summary>
  static string Exchanged(JsonObject one) {
    Func<string, IEnumerable<string>> names = list => one.GetNamedArray(list).Select(name => name.GetString());
    var done = new List<string>();
    Func<string, Action<string>> act = what => name => { if (name.StartsWith("refused")) throw new InvalidOperationException(); done.Add(what + name); };
    var refused = Plan.Exchange(names("add"), names("remove"), act("+"), act("-"));
    return string.Join(" ", done) + (refused == null ? "" : " failed");
  }

  static void Check(JsonArray cases) {
    foreach (var one in cases.Select(value => value.GetObject())) {
      if (one.ContainsKey("add")) { Console.WriteLine(Exchanged(one)); continue; }
      var notes = one.GetNamedArray("notes").Select(note => note.GetObject()).Select(note => new Note((long)note.GetNamedNumber("time"), (Mark)Enum.Parse(typeof(Mark), note.GetNamedString("what"), true))).ToList();
      var reminder = new Reminder(one.GetNamedObject("reminder"));
      var outcome = reminder.Settle((long)one.GetNamedNumber("now"), one.GetNamedBoolean("waiting"), one.GetNamedBoolean("listed"), () => Presence.At(reminder.At, notes));
      Console.WriteLine(outcome.ToString().ToLowerInvariant());
    }
  }
}
