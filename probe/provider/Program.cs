// The probe's widget provider. widgets.exe -Embedding: started by Windows for the board. widgets.exe write <file>: plays the app, writes the entries and is gone.
using System.Diagnostics; using System.Runtime.InteropServices; using System.Runtime.InteropServices.Marshalling; using System.Text.Json;
using Microsoft.Windows.Widgets.Providers; using WinRT;

static partial class Program {
  public static readonly Guid Clsid = new("5C0B7C1E-6E2F-4B0E-9D57-3A1C2E8F4D60");
  public static readonly string Entries = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "Widget Probe", "widgets.json");
  const string Log = @"C:\ProgramData\sa-probe\provider.log";
  public static void Say(string line) { try { Directory.CreateDirectory(Path.GetDirectoryName(Log)!); File.AppendAllText(Log, $"{DateTime.UtcNow:HH:mm:ss.fff} [{Environment.ProcessId}] {line}\n"); } catch { } }
  [LibraryImport("ole32.dll")] private static partial int CoRegisterClassObject(in Guid clsid, nint factory, uint context, uint flags, out uint cookie);

  [MTAThread] static int Main(string[] args) {
    try {
      if (args is ["write", var from]) { Directory.CreateDirectory(Path.GetDirectoryName(Entries)!); File.Copy(from, Entries, true); Say($"app wrote {Entries}"); return 0; }
      if (args is not ["-Embedding", ..]) { Say("app started: " + string.Join(" ", args)); return 0; }
      var started = Stopwatch.StartNew();
      var factory = new StrategyBasedComWrappers().GetOrCreateComInterfaceForObject(new Factory(), CreateComInterfaceFlags.None);
      Marshal.ThrowExceptionForHR(CoRegisterClassObject(Clsid, factory, 4, 1, out _));
      Say($"provider up after {started.ElapsedMilliseconds} ms");
      while (!Provider.Idle(TimeSpan.FromSeconds(20))) Thread.Sleep(1000);
      Say($"nobody looks: exit, peak {Process.GetCurrentProcess().PeakWorkingSet64 >> 20} MB"); return 0;
    } catch (Exception e) { Say("failed: " + e); return 1; }
  }
}

[GeneratedComInterface, Guid("00000001-0000-0000-C000-000000000046")]
internal partial interface IClassFactory { void CreateInstance(nint outer, in Guid iid, out nint made); void LockServer([MarshalAs(UnmanagedType.Bool)] bool locked); }

[GeneratedComClass] internal partial class Factory : IClassFactory {
  public void CreateInstance(nint outer, in Guid iid, out nint made) {
    var inspectable = MarshalInspectable<IWidgetProvider>.FromManaged(new Provider());
    try { Marshal.ThrowExceptionForHR(Marshal.QueryInterface(inspectable, in iid, out made)); } finally { Marshal.Release(inspectable); }
  }
  public void LockServer(bool locked) { }
}

internal sealed partial class Provider : IWidgetProvider {
  static readonly HashSet<string> Active = []; static DateTime last = DateTime.UtcNow;
  public static bool Idle(TimeSpan limit) { lock (Active) return Active.Count == 0 && DateTime.UtcNow - last > limit; }
  static void Touch(string id, bool on) { lock (Active) { last = DateTime.UtcNow; if (on) Active.Add(id); else Active.Remove(id); } }
  public void CreateWidget(WidgetContext w) { Program.Say($"create {w.DefinitionId} {w.Size}"); Touch(w.Id, true); Show(w); }
  public void DeleteWidget(string id, string state) { Program.Say("delete"); Touch(id, false); }
  public void Activate(WidgetContext w) { Program.Say($"activate {w.DefinitionId} {w.Size}"); Touch(w.Id, true); Show(w); }
  public void Deactivate(string id) { Program.Say("deactivate"); Touch(id, false); }
  public void OnWidgetContextChanged(WidgetContextChangedArgs a) { Program.Say($"size {a.WidgetContext.DefinitionId} {a.WidgetContext.Size}"); Show(a.WidgetContext); }
  public void OnActionInvoked(WidgetActionInvokedArgs a) {
    Program.Say($"action {a.Verb} {a.Data}");
    try { Process.Start(new ProcessStartInfo("saprobe:///from-provider") { UseShellExecute = true }); Program.Say("opened the link"); } catch (Exception e) { Program.Say("link failed: " + e.Message); }
  }
  static void Show(WidgetContext w) {
    try {
      using var file = JsonDocument.Parse(File.ReadAllText(Program.Entries));
      var one = file.RootElement.GetProperty(w.DefinitionId); var now = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
      var data = one.GetProperty("stale");
      if (now < one.GetProperty("until").GetInt64()) foreach (var e in one.GetProperty("entries").EnumerateArray()) if (e.GetProperty("from").GetInt64() <= now) data = e.GetProperty("data");
      WidgetManager.GetDefault().UpdateWidget(new WidgetUpdateRequestOptions(w.Id) { Template = one.GetProperty("template").GetRawText(), Data = data.GetRawText() });
      Program.Say($"showed {w.DefinitionId} {data.GetRawText()}");
    } catch (Exception e) { Program.Say("show failed: " + e); }
  }
}
