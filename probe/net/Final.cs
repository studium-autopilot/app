/*
 * Shows the student's widgets in Windows 11's widget board while the app is closed (docs/desktop.md › Widgets). Only in the Store package:
 * the board takes a provider from an app with a package identity. The app writes the cards (`data\windows-widgets.json`), each for a
 * week ahead; this program hands them over. It computes nothing of the student's, and never uses the network.
 *
 *   widgets.exe -Embedding   Windows, for the board: serves it and ends once it has been quiet for a while
 *   widgets.exe renew        the app, once it wrote new cards: hands them to the board, open or not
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

  /// <summary>As the app wrote it, for its whole week ahead: the card picks the entry for now when the board draws it.</summary>
  public static Card Of(string json, string widget) {
    JsonObject all;
    if (!JsonObject.TryParse(json, out all) || !all.ContainsKey(widget)) return None(widget);
    var one = all.GetNamedObject(widget);
    return new Card { Template = one.GetNamedObject("template").Stringify(), Data = one.GetNamedObject("data").Stringify() };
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

  /// <summary>A board that stays open draws the cards again, so that each picks anew.</summary>
  public static void Redraw() {
    KeyValuePair<string, string>[] widgets;
    lock (open) widgets = open.ToArray();
    try { foreach (var widget in widgets) Show(widget.Key, widget.Value); }
    catch (COMException) { lock (open) open.Clear(); } // The board is gone.
  }

  /// <summary>
  /// The app wrote new cards. A closed board takes them too, and has to: a card that only peeks in at the edge of an opening board shows
  /// what the board had before, and the board never asks for it.
  /// </summary>
  public static void Renew() {
    foreach (var widget in WidgetManager.GetDefault().GetWidgetInfos() ?? new WidgetInfo[0])
      Show(widget.WidgetContext.Id, widget.WidgetContext.DefinitionId);
  }

  public void CreateWidget(WidgetContext widget) { Show(widget); }
  public void Activate(WidgetContext widget) {
    lock (open) open[widget.Id] = widget.DefinitionId;
    Show(widget);
  }
  public void OnWidgetContextChanged(WidgetContextChangedArgs change) { Show(change.WidgetContext); }
  public void DeleteWidget(string id, string state) { Deactivate(id); }
  public void Deactivate(string id) {
    Called();
    lock (open) open.Remove(id);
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
    Show(widget.Id, widget.DefinitionId);
  }

  static void Show(string id, string widget) {
    var card = Cards.Of(Cards.Load(), widget);
    WidgetManager.GetDefault().UpdateWidget(new WidgetUpdateRequestOptions(id) { Template = card.Template, Data = card.Data });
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
      case "renew": Provider.Renew(); return 0;
      case "check": Check(); return 0;
      default: return 2;
    }
  }

  static void Serve() {
    var services = new RegistrationServices();
    int cookie = services.RegisterTypeForComClients(typeof(Provider), RegistrationClassContext.LocalServer, RegistrationConnectionType.MultipleUse);
    for (int second = 1; Provider.Needed(Linger); second++) {
      Thread.Sleep(1000);
      if (second % 60 == 0) Provider.Redraw();
    }
    services.UnregisterTypeForComClients(cookie);
  }

  /// <summary>Standard input: `file`, the app's file as text, and `widget`; standard output: the data its card gets.</summary>
  static void Check() {
    JsonObject input;
    using (var reader = new StreamReader(Console.OpenStandardInput(), new System.Text.UTF8Encoding(false))) input = JsonObject.Parse(reader.ReadToEnd());
    // Not through `Console.OutputEncoding`: a program without a console has none to set.
    using (var writer = new StreamWriter(Console.OpenStandardOutput(), new System.Text.UTF8Encoding(false)))
      writer.Write(Cards.Of(input.GetNamedString("file"), input.GetNamedString("widget")).Data);
  }
}
