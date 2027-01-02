/*
 * Shows the student's widgets in Windows 11's widget board while the app is closed (docs/desktop.md › Widgets). Only in the Store package:
 * the board takes a provider from an app with a package identity. The app writes every card ahead (`data\windows-widgets.json`); this
 * program picks the one for now. It computes nothing of the student's, and never uses the network.
 *
 *   widgets.exe -Embedding   Windows, for the board: serves it and ends once it has been quiet for a while
 *   widgets.exe check        answers the cases of scripts/widgetsCheck.mjs
 */
using System;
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

  /// <summary>The last entry whose time has come; after `until` what the widget says instead of keeping an old one.</summary>
  public static Card At(string json, string widget, long now) {
    JsonObject all;
    if (!JsonObject.TryParse(json, out all) || !all.ContainsKey(widget)) return None(widget);
    var one = all.GetNamedObject(widget);
    var entries = one.GetNamedArray("entries").Select(entry => entry.GetObject()).ToList();
    // A clock set back shows the first.
    var current = entries.LastOrDefault(entry => (long)entry.GetNamedNumber("at") <= now) ?? entries.First();
    var data = now < (long)one.GetNamedNumber("until") ? current.GetNamedObject("data") : one.GetNamedObject("outdated");
    return new Card { Template = one.GetNamedObject("template").Stringify(), Data = data.Stringify() };
  }
}

// The class `WIDGETS_CLASS_ID` of scripts/storeExtensions.mjs.
[ComVisible(true), ClassInterface(ClassInterfaceType.None), Guid("3E9C1F52-6B7A-4D0C-A8E4-91D5C2B7F036"), ComDefaultInterface(typeof(IWidgetProvider))]
public sealed class Provider : IWidgetProvider {
  static long lastCall = DateTime.UtcNow.Ticks;
  public static TimeSpan Quiet { get { return TimeSpan.FromTicks(DateTime.UtcNow.Ticks - Interlocked.Read(ref lastCall)); } }
  static void Called() { Interlocked.Exchange(ref lastCall, DateTime.UtcNow.Ticks); }

  public void CreateWidget(IWidgetContext widget) { Show(widget); }
  public void Activate(IWidgetContext widget) { Show(widget); }
  public void OnWidgetContextChanged(IWidgetContextChangedArgs change) { Show(change.GetContext()); }
  public void DeleteWidget(string id, string state) { Called(); }
  public void Deactivate(string id) { Called(); }

  /// <summary>A tap opens its page through the app's own link type, and nothing else.</summary>
  public void OnActionInvoked(IWidgetActionInvokedArgs tap) {
    Called();
    JsonObject data;
    string link = JsonObject.TryParse(tap.GetData(), out data) ? data.GetNamedString("link", "") : "";
    if (link.StartsWith("studiumautopilot://", StringComparison.Ordinal)) using (Process.Start(link)) { }
  }

  static void Show(IWidgetContext widget) {
    Called();
    var card = Cards.At(Cards.Load(), widget.GetDefinitionId(), DateTimeOffset.UtcNow.ToUnixTimeMilliseconds());
    Board.Show(widget.GetId(), card.Template, card.Data);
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
    while (Provider.Quiet < Linger) Thread.Sleep(1000);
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
