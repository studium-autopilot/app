/*
 * Shows the student's widgets in Windows 11's widget board while the app is closed (docs/desktop.md › Widgets). Only in the Store package:
 * the board takes a provider from an app with a package identity. The app writes every card ahead (`data\windows-widgets.json`); this
 * program picks the one for now. It computes nothing of the student's, and never uses the network.
 *
 *   widgets.exe -Embedding   Windows, for the board: serves it and ends once it has been quiet for a while
 *   widgets.exe check        answers the cases of scripts/widgetsCheck.mjs
 */
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
using Windows.Data.Json;

[assembly: AssemblyTitle("Studium Autopilot: Widgets")]
[assembly: AssemblyProduct("Studium Autopilot")]

/// <summary>A widget's card.</summary>
struct Card { public string Template; public string Data; }

static class Cards {
  /// <summary>Before the app wrote any: the words the phones' widgets have then.</summary>
  static Card None(string widget) {
    string words = widget == "learn" ? "Noch nichts geplant" : "Noch keine Termine";
    return new Card {
      Template = "{\"type\":\"AdaptiveCard\",\"version\":\"1.5\",\"body\":[{\"type\":\"TextBlock\",\"text\":\"" + words + "\",\"isSubtle\":true,\"wrap\":true}]}",
      Data = "{}"
    };
  }

  public static string File { get {
    return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "Studium Autopilot", "data", "windows-widgets.json");
  } }

  /// <summary>Empty before the app wrote any. The app may replace the file meanwhile.</summary>
  public static string Load() {
    try {
      using (var file = new FileStream(File, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
      using (var reader = new StreamReader(file)) return reader.ReadToEnd();
    } catch (IOException) { return ""; }
  }

  /// <summary>A clock the network corrects by less leaves the first entry right.</summary>
  const long ClockSlack = 10 * 60000;

  /// <summary>The last entry whose time has come; after `until`, or with the clock set back before the first, that the app has to be opened.</summary>
  public static Card At(string json, string widget, long now) {
    JsonObject all;
    if (!JsonObject.TryParse(json, out all) || !all.ContainsKey(widget)) return None(widget);
    var one = all.GetNamedObject(widget);
    var entries = one.GetNamedArray("entries").Select(entry => entry.GetObject()).ToList();
    bool right = now < (long)one.GetNamedNumber("until") && now >= (long)entries.First().GetNamedNumber("at") - ClockSlack;
    var current = entries.LastOrDefault(entry => (long)entry.GetNamedNumber("at") <= now) ?? entries.First();
    var data = right ? current.GetNamedObject("data") : one.GetNamedObject("outdated");
    return new Card { Template = one.GetNamedObject("template").Stringify(), Data = data.Stringify() };
  }
}

// The class `WIDGETS_CLASS_ID` of scripts/storeExtensions.mjs.
[ComVisible(true), ClassInterface(ClassInterfaceType.None), Guid("3E9C1F52-6B7A-4D0C-A8E4-91D5C2B7F036"), ComDefaultInterface(typeof(IWidgetProvider))]
public sealed class Provider : IWidgetProvider {
  /// <summary>The widgets on an open board, by their id: which one each is.</summary>
  static readonly Dictionary<string, string> open = new Dictionary<string, string>();
  static DateTime lastCall = DateTime.UtcNow;
  static void Called() { lock (open) lastCall = DateTime.UtcNow; }

  /// <summary>Whether the board is open, or called within `linger`.</summary>
  public static bool Needed(TimeSpan linger) { lock (open) return open.Count > 0 || DateTime.UtcNow - lastCall < linger; }

  /// <summary>A board that stays open gets the cards as their time comes.</summary>
  public static void Refresh() {
    KeyValuePair<string, string>[] widgets;
    lock (open) widgets = open.ToArray();
    try { foreach (var widget in widgets) Show(widget.Key, widget.Value); }
    catch (COMException) { lock (open) open.Clear(); } // The board is gone.
  }

  public void CreateWidget(IWidgetContext widget) { Dbg.Say("CreateWidget"); Show(widget); }
  public void Activate(IWidgetContext widget) { Dbg.Say("Activate");
    lock (open) open[widget.GetId()] = widget.GetDefinitionId();
    Show(widget);
  }
  public void OnWidgetContextChanged(IWidgetContextChangedArgs change) { Dbg.Say("OnWidgetContextChanged"); Show(change.GetContext()); }
  public void DeleteWidget(string id, string state) { Dbg.Say("DeleteWidget"); Deactivate(id); }
  public void Deactivate(string id) { Dbg.Say("Deactivate");
    Called();
    lock (open) open.Remove(id);
  }

  /// <summary>A tap opens its page through the app's own link type, and nothing else.</summary>
  public void OnActionInvoked(IWidgetActionInvokedArgs tap) { Dbg.Say("OnActionInvoked");
    Called();
    JsonObject data;
    string link = JsonObject.TryParse(tap.GetData(), out data) ? data.GetNamedString("link", "") : "";
    if (link.StartsWith("studiumautopilot://", StringComparison.Ordinal)) using (Process.Start(link)) { }
  }

  static void Show(IWidgetContext widget) {
    Called();
    Show(widget.GetId(), widget.GetDefinitionId());
  }

  static void Show(string id, string widget) {
    Dbg.Say("show " + widget + " " + id);
    var card = Cards.At(Cards.Load(), widget, DateTimeOffset.UtcNow.ToUnixTimeMilliseconds());
    Dbg.Say("card " + card.Template.Length + " " + card.Data.Length); Board.Show(id, card.Template, card.Data); Dbg.Say("shown " + widget);
  }
}

static class Program {
  /// <summary>The board starts the program again when it needs it.</summary>
  static readonly TimeSpan Linger = TimeSpan.FromSeconds(30);

  [MTAThread] static int Main(string[] args) {
    Dbg.Say("start " + string.Join("|", args)); AppDomain.CurrentDomain.FirstChanceException += (o, e) => Dbg.Say("ERROR " + e.Exception.GetType().Name + " " + e.Exception.HResult.ToString("x8") + " " + e.Exception.Message + " " + e.Exception.StackTrace);
    switch (args.Length == 1 ? args[0] : "") {
      case "-Embedding": Serve(); return 0;
      case "check": Check(); return 0;
      case "self": Self(); return 0;
      default: return 2;
    }
  }

  [DllImport("ole32.dll")] static extern int CreateStreamOnHGlobal(IntPtr g, bool free, out System.Runtime.InteropServices.ComTypes.IStream s);
  [DllImport("ole32.dll")] static extern int CoMarshalInterface(System.Runtime.InteropServices.ComTypes.IStream s, [MarshalAs(UnmanagedType.LPStruct)] Guid iid, IntPtr o, uint where, IntPtr x, uint flags);
  [DllImport("api-ms-win-ro-typeresolution-l1-1-0.dll", CharSet = CharSet.Unicode)] static extern int RoGetMetaDataFile([MarshalAs(UnmanagedType.HString)] string name, IntPtr d, [MarshalAs(UnmanagedType.HString)] out string file, out IntPtr import, out uint token);
  static void Self() {
    try { string file; IntPtr i; uint t; int h = RoGetMetaDataFile("Microsoft.Windows.Widgets.Providers.IWidgetProvider", IntPtr.Zero, out file, out i, out t); Dbg.Say("metadata " + h.ToString("x8") + " " + file); } catch (Exception e) { Dbg.Say("metadata " + e); }
    var unknown = Marshal.GetIUnknownForObject(new Provider());
    foreach (var type in new[] { typeof(IWidgetProvider) }) {
      var iid = type.GUID; IntPtr face; int q = Marshal.QueryInterface(unknown, ref iid, out face); Dbg.Say("asked for " + type.Name + " " + iid + ": " + q.ToString("x8"));
      System.Runtime.InteropServices.ComTypes.IStream stream; CreateStreamOnHGlobal(IntPtr.Zero, true, out stream);
      Dbg.Say("packed for another process: " + CoMarshalInterface(stream, iid, unknown, 0, IntPtr.Zero, 0).ToString("x8"));
    }
  }

  static void Serve() {
    var services = new RegistrationServices();
    int cookie = services.RegisterTypeForComClients(typeof(Provider), RegistrationClassContext.LocalServer, RegistrationConnectionType.MultipleUse);
    for (int second = 1; Provider.Needed(Linger); second++) {
      Thread.Sleep(1000);
      if (second % 60 == 0) Provider.Refresh();
    }
    services.UnregisterTypeForComClients(cookie);
  }

  /// <summary>Standard input: the app's file as text and the cases; a line with the card's data for each.</summary>
  static void Check() {
    JsonObject input;
    using (var reader = new StreamReader(Console.OpenStandardInput(), new System.Text.UTF8Encoding(false))) input = JsonObject.Parse(reader.ReadToEnd());
    Console.OutputEncoding = new System.Text.UTF8Encoding(false);
    foreach (var one in input.GetNamedArray("cases").Select(value => value.GetObject())) {
      var card = Cards.At(input.GetNamedString("file"), one.GetNamedString("widget"), (long)one.GetNamedNumber("now"));
      Console.WriteLine(card.Data);
    }
  }
}

static class Dbg { public static void Say(string text) { lock (typeof(Dbg)) System.IO.File.AppendAllText(@"C:\ProgramData\sa-probe\real.log", DateTime.Now.ToString("HH:mm:ss.fff") + " " + text.Replace("\r\n", " / ") + "\r\n"); } }
