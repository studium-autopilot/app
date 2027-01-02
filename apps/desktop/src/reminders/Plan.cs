using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using Windows.Data.Json;

/// <summary>What became of a reminder that was due.</summary>
enum Outcome { Wait, Done, Missed }

/// <summary>A reminder as the app handed it over (`handover.ts`), all its words included.</summary>
class Reminder {
  /// <summary>Windows' name for it: another time or other words give another tag.</summary>
  public readonly string Tag;
  public readonly long At;
  public readonly JsonObject Json;

  public Reminder(JsonObject json) { Json = json; Tag = json.GetNamedString("tag"); At = (long)json.GetNamedNumber("at"); }

  /// <summary>Its words once it was missed, at `now`; null when that is too long ago.</summary>
  public JsonObject LateAt(long now) {
    return Json.GetNamedArray("late").Select(one => one.GetObject()).FirstOrDefault(one => now < (long)one.GetNamedNumber("until"));
  }

  /// <summary>`waiting`: Windows still holds it. `listed`: it lies in the notification centre. `present` is asked only when neither tells.</summary>
  public Outcome Settle(long now, bool waiting, bool listed, Func<bool> present) {
    if (now - At < (waiting ? Plan.HeldMs : Plan.GraceMs)) return Outcome.Wait;
    if (LateAt(now) == null) return Outcome.Done;
    return !waiting && (listed || present()) ? Outcome.Done : Outcome.Missed;
  }
}

/// <summary>The reminders Windows holds for the app and those whose time has come but isn't settled, in the app's data folder.</summary>
static class Plan {
  /// <summary>Windows needs a moment at the due time.</summary>
  public const long GraceMs = 60000;
  /// <summary>On waking, Windows shows what came due in the last few minutes of the PC's sleep. Older ones it holds on to and never shows.</summary>
  public const long HeldMs = 600000;

  public static string Folder { get {
    return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "Studium Autopilot", "data");
  } }
  static string File { get { return Path.Combine(Folder, "windows-reminders.json"); } }

  /// <summary>
  /// The new reminders go in before the old ones go: one that changed is never missing in between. One Windows refuses holds up no other;
  /// the first refusal comes back.
  /// </summary>
  public static Exception Exchange<New, Old>(IEnumerable<New> added, IEnumerable<Old> removed, Action<New> add, Action<Old> remove) {
    Exception first = null;
    Action<Action> attempt = act => { try { act(); } catch (Exception error) { first = first ?? error; } };
    foreach (var one in added) attempt(() => add(one));
    foreach (var one in removed) attempt(() => remove(one));
    return first;
  }

  public static List<Reminder> Parse(string json) {
    return JsonArray.Parse(json).Select(one => new Reminder(one.GetObject())).ToList();
  }

  /// <summary>Empty when there is none or it can't be read: the app hands over a new one after its next refresh.</summary>
  public static List<Reminder> Load() {
    try { return Parse(System.IO.File.ReadAllText(File)); } catch (Exception) { return new List<Reminder>(); }
  }

  public static void Save(IEnumerable<Reminder> plan) {
    var all = new JsonArray();
    foreach (var one in plan) all.Add(one.Json);
    Directory.CreateDirectory(Folder);
    System.IO.File.WriteAllText(File + ".new", all.Stringify());
    if (System.IO.File.Exists(File)) System.IO.File.Replace(File + ".new", File, null); else System.IO.File.Move(File + ".new", File);
  }
}
