// The same probe provider for the compiler every Windows has (.NET Framework, C# 5): no SDK, no runtime beside it.
using System; using System.Collections.Generic; using System.Diagnostics; using System.IO; using System.Runtime.InteropServices; using System.Threading;
using Microsoft.Windows.Widgets.Providers; using Windows.Data.Json;

[ComVisible(true), ClassInterface(ClassInterfaceType.None), Guid("5C0B7C1E-6E2F-4B0E-9D57-3A1C2E8F4D60"), ComDefaultInterface(typeof(IWidgetProvider))]
public sealed class Provider : IWidgetProvider {
  static readonly HashSet<string> Active = new HashSet<string>(); static DateTime last = DateTime.UtcNow;
  public static bool Idle(int seconds) { lock (Active) return Active.Count == 0 && (DateTime.UtcNow - last).TotalSeconds > seconds; }
  static void Touch(string id, bool on) { lock (Active) { last = DateTime.UtcNow; if (on) Active.Add(id); else Active.Remove(id); } }
  public void CreateWidget(WidgetContext w) { Program.Say("create " + w.DefinitionId + " " + w.Size); Touch(w.Id, true); Show(w); }
  public void DeleteWidget(string id, string state) { Program.Say("delete"); Touch(id, false); }
  public void Activate(WidgetContext w) { Program.Say("activate " + w.DefinitionId + " " + w.Size); Touch(w.Id, true); Show(w); }
  public void Deactivate(string id) { Program.Say("deactivate"); Touch(id, false); }
  public void OnWidgetContextChanged(WidgetContextChangedArgs a) { Program.Say("size " + a.WidgetContext.DefinitionId + " " + a.WidgetContext.Size); Show(a.WidgetContext); }
  public void OnActionInvoked(WidgetActionInvokedArgs a) {
    Program.Say("action " + a.Verb + " " + a.Data);
    try { Process.Start(new ProcessStartInfo("saprobe:///from-provider") { UseShellExecute = true }); Program.Say("opened the link"); } catch (Exception e) { Program.Say("link failed: " + e.Message); }
  }
  static void Show(WidgetContext w) {
    try {
      var one = JsonObject.Parse(File.ReadAllText(Program.Entries)).GetNamedObject(w.DefinitionId); double now = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
      var data = one.GetNamedObject("stale");
      if (now < one.GetNamedNumber("until")) foreach (var e in one.GetNamedArray("entries")) if (e.GetObject().GetNamedNumber("from") <= now) data = e.GetObject().GetNamedObject("data");
      WidgetManager.GetDefault().UpdateWidget(new WidgetUpdateRequestOptions(w.Id) { Template = one.GetNamedObject("template").Stringify(), Data = data.Stringify() });
      Program.Say("showed " + w.DefinitionId + " " + data.GetNamedString("title"));
    } catch (Exception e) { Program.Say("show failed: " + e); }
  }
}
static class Program {
  [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.NoInlining)] static void Serve() {
      var services = new RegistrationServices();
      int cookie = services.RegisterTypeForComClients(typeof(Provider), RegistrationClassContext.LocalServer, RegistrationConnectionType.MultipleUse);
      Say("provider up");
      while (!Provider.Idle(20)) Thread.Sleep(1000);
      services.UnregisterTypeForComClients(cookie); Say("nobody looks: exit, peak " + (Process.GetCurrentProcess().PeakWorkingSet64 >> 20) + " MB");
  }
  // Without a board: do Microsoft's types load, can our class be served, do their classes start?
  static void Check() {
    Try("provider type", () => { new RegistrationServices().UnregisterTypeForComClients(new RegistrationServices().RegisterTypeForComClients(typeof(Provider), RegistrationClassContext.LocalServer, RegistrationConnectionType.MultipleUse)); });
    Try("update options", () => { var o = new WidgetUpdateRequestOptions("x"); o.Data = "{}"; });
    Try("widget manager", () => { var m = WidgetManager.GetDefault(); Say("  manager " + (m != null)); });
  }
  // What the widget service holds for each pinned widget, and a card sent to one from outside.
  [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.NoInlining)] static void Infos() {
    foreach (var i in WidgetManager.GetDefault().GetWidgetInfos()) Say("info " + i.WidgetContext.DefinitionId + " " + i.WidgetContext.Size + " active " + i.WidgetContext.IsActive + " template " + i.Template.Length + " data " + i.Data.Length + " " + i.LastUpdateTime.ToString("HH:mm:ss") + " " + i.Template.Substring(0, Math.Min(90, i.Template.Length)));
  }
  [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.NoInlining)] static void Card(string id, string template, string data) {
    foreach (var i in WidgetManager.GetDefault().GetWidgetInfos()) if (i.WidgetContext.DefinitionId == id) { WidgetManager.GetDefault().UpdateWidget(new WidgetUpdateRequestOptions(i.WidgetContext.Id) { Template = File.ReadAllText(template), Data = File.ReadAllText(data) }); Say("sent " + template + " to " + id); }
  }
  static void Try(string what, Action run) { try { run(); Say(what + ": ok"); } catch (Exception e) { Say(what + ": " + e.GetType().Name + " " + e.Message.Trim()); } }
  public static readonly string Entries = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "Widget Probe", "widgets.json");
  const string Log = @"C:\ProgramData\sa-probe\provider.log";
  public static void Say(string line) { try { Directory.CreateDirectory(Path.GetDirectoryName(Log)); File.AppendAllText(Log, DateTime.UtcNow.ToString("HH:mm:ss.fff") + " [" + Process.GetCurrentProcess().Id + " fx] " + line + "\n"); } catch { } }
  [MTAThread] static int Main(string[] a) {
    try {
      if (a.Length == 2 && a[0] == "write") { Directory.CreateDirectory(Path.GetDirectoryName(Entries)); File.Copy(a[1], Entries, true); Say("app wrote " + Entries); return 0; }
      if (a.Length == 1 && a[0] == "check") { Check(); return 0; }
      if (a.Length == 1 && a[0] == "infos") { Infos(); return 0; }
      if (a.Length == 4 && a[0] == "card") { Card(a[1], a[2], a[3]); return 0; }
      if (a.Length == 0 || a[0] != "-Embedding") { Say("app started: " + string.Join(" ", a)); return 0; }
      Serve(); return 0;
    } catch (Exception e) { Say("failed: " + e); return 1; }
  }
}
