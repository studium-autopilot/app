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
using Microsoft.Windows.Widgets.Providers;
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
  /// <summary>The widgets the board asked for since this program started, by their id: which one each is.</summary>
  static readonly Dictionary<string, string> known = new Dictionary<string, string>();
  /// <summary>Those of them the board has in view.</summary>
  static readonly HashSet<string> open = new HashSet<string>();
  static DateTime lastCall = DateTime.UtcNow;
  static bool settling; public static string Tag = "A"; static readonly string Way = System.IO.File.ReadAllText(@"C:\out\delay.txt").Trim();
  static void Called() { lock (known) { lastCall = DateTime.UtcNow; settling = true; } }

  /// <summary>Whether the board is open, or called within `linger`.</summary>
  public static bool Needed(TimeSpan linger) { lock (known) return open.Count > 0 || DateTime.UtcNow - lastCall < linger; }

  /// <summary>
  /// True once after the board's last call. An opening board asks for every widget and at once takes that back for those below its edge:
  /// it drops the card they just got, and doesn't ask again when the student scrolls to them. A card sent a moment later it shows.
  /// </summary>
  public static bool Settled() {
    lock (known) {
      if (true || !settling || DateTime.UtcNow - lastCall < TimeSpan.FromSeconds(1)) return false;
      settling = false;
      return true;
    }
  }

  /// <summary>A board that stays open gets the cards as their time comes.</summary>
  public static void Refresh() {
    KeyValuePair<string, string>[] widgets;
    lock (known) widgets = known.ToArray();
    try { foreach (var widget in widgets) Show(widget.Key, widget.Value); }
    catch (COMException) { lock (known) { known.Clear(); open.Clear(); } } // The board is gone.
  }

  public void CreateWidget(WidgetContext widget) { Show(widget); }
  public void Activate(WidgetContext widget) {
    lock (known) open.Add(widget.Id);
    Show(widget); if (Way == "sleep") Thread.Sleep(400); System.IO.File.AppendAllText(@"C:\out\prov.log", DateTime.Now.ToString("HH:mm:ss.fff") + " activated " + widget.DefinitionId + "\r\n");
  }
  public void OnWidgetContextChanged(WidgetContextChangedArgs change) { Show(change.WidgetContext); }
  public void DeleteWidget(string id, string state) {
    Deactivate(id);
    lock (known) known.Remove(id);
  }
  public void Deactivate(string id) {
    Called(); string was; lock (known) known.TryGetValue(id, out was); if (Way == "late" && was != null) { Tag = "X"; Show(id, was); Tag = "A"; }
    lock (known) open.Remove(id); System.IO.File.AppendAllText(@"C:\out\prov.log", DateTime.Now.ToString("HH:mm:ss.fff") + " deactivated " + was + "\r\n");
  }

  /// <summary>A tap opens its page through the app's own link type, and nothing else.</summary>
  public void OnActionInvoked(WidgetActionInvokedArgs tap) {
    Called();
    JsonObject data;
    string link = JsonObject.TryParse(tap.Data, out data) ? data.GetNamedString("link", "") : "";
    if (link.StartsWith("studiumautopilot://", StringComparison.Ordinal)) {
      Front.Yield();
      using (Process.Start(link)) { }
    }
  }

  static void Show(WidgetContext widget) {
    Called();
    lock (known) known[widget.Id] = widget.DefinitionId;
    Show(widget.Id, widget.DefinitionId);
  }

  static void Show(string id, string widget) {
    var card = Cards.At(Cards.Load(), widget, DateTimeOffset.UtcNow.ToUnixTimeMilliseconds());
    WidgetManager.GetDefault().UpdateWidget(new WidgetUpdateRequestOptions(id) { Template = card.Template, Data = card.Data.Replace("Neu vier", Way + Tag + " " + DateTime.Now.ToString("mm:ss.f")) });
  }
}

/// <summary>The board lies over every window and stays open after a tap, and Windows lets no program it started come to the front.</summary>
static class Front {
  /// <summary>`INPUT` of winuser.h, as a key.</summary>
  [StructLayout(LayoutKind.Explicit, Size = 40)]
  struct Key { [FieldOffset(0)] public int Type; [FieldOffset(8)] public short Code; [FieldOffset(12)] public int Flags; }
  [DllImport("user32.dll")] static extern uint SendInput(uint count, Key[] keys, int size);
  [DllImport("user32.dll")] static extern bool AllowSetForegroundWindow(int process);

  /// <summary>Esc closes the board the student just tapped; who pressed the last key may say who comes to the front: any program.</summary>
  public static void Yield() {
    const int Keyboard = 1, Up = 2, Any = -1;
    SendInput(2, new[] { new Key { Type = Keyboard, Code = 0x1B }, new Key { Type = Keyboard, Code = 0x1B, Flags = Up } }, Marshal.SizeOf(typeof(Key)));
    AllowSetForegroundWindow(Any);
  }
}

static class Program {
  /// <summary>The board starts the program again when it needs it.</summary>
  static readonly TimeSpan Linger = TimeSpan.FromSeconds(30);

  [MTAThread] static int Main(string[] args) {
    switch (args.Length == 1 ? args[0] : "") {
      case "-Embedding": Serve(); return 0;
      case "check": Check(); return 0;
      default: return 2;
    }
  }

  static void Serve() {
    var services = new RegistrationServices();
    int cookie = services.RegisterTypeForComClients(typeof(Provider), RegistrationClassContext.LocalServer, RegistrationConnectionType.MultipleUse);
    for (int second = 1; Provider.Needed(Linger); second++) {
      Thread.Sleep(1000);
      if (Provider.Settled() || second % 60 == 0) Provider.Refresh();
    }
    services.UnregisterTypeForComClients(cookie);
  }

  /// <summary>Standard input: the app's file as text and the cases; a line with the card's data for each.</summary>
  static void Check() {
    JsonObject input;
    using (var reader = new StreamReader(Console.OpenStandardInput(), new System.Text.UTF8Encoding(false))) input = JsonObject.Parse(reader.ReadToEnd());
    // Not through `Console.OutputEncoding`: a program without a console has none to set.
    using (var writer = new StreamWriter(Console.OpenStandardOutput(), new System.Text.UTF8Encoding(false)))
      foreach (var one in input.GetNamedArray("cases").Select(value => value.GetObject()))
        writer.WriteLine(Cards.At(input.GetNamedString("file"), one.GetNamedString("widget"), (long)one.GetNamedNumber("now")).Data);
  }
}
