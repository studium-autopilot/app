// Hands cards to Microsoft's library again and again, as the widget program does, while no board runs.
using System; using System.Diagnostics; using System.IO; using System.Linq; using System.Threading; using Microsoft.Windows.Widgets.Providers; using Windows.Data.Json;
static class Alone { [MTAThread] static void Main(string[] a) {
  var log = new StreamWriter(@"C:\net\alone.log", true) { AutoFlush = true }; var until = DateTime.UtcNow.AddSeconds(int.Parse(a[0])); int sent = 0, failed = 0; string last = "";
  var file = JsonObject.Parse(File.ReadAllText(@"C:\net\words-0.json"));
  while (DateTime.UtcNow < until) {
    try { var manager = WidgetManager.GetDefault(); var all = manager.GetWidgetInfos();
      foreach (var one in all) { var mine = file.GetNamedObject(one.WidgetContext.DefinitionId);
        manager.UpdateWidget(new WidgetUpdateRequestOptions(one.WidgetContext.Id) { Template = mine.GetNamedObject("template").Stringify(), Data = mine.GetNamedArray("entries").GetObjectAt(0).GetNamedObject("data").Stringify(), CustomState = "Quarzlibelle" }); sent++; }
      last = all.Length + " widgets"; } catch (Exception e) { failed++; last = e.Message; }
    Thread.Sleep(3000); }
  log.WriteLine("cards handed over: " + sent + ", failed: " + failed + ", last: " + last + ", library loaded: " + Process.GetCurrentProcess().Modules.Cast<ProcessModule>().Any(m => m.ModuleName == "Microsoft.Windows.Widgets.dll")); } }
