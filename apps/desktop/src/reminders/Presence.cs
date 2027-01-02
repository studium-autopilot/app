using System;
using System.Collections.Generic;
using System.Diagnostics.Eventing.Reader;
using System.Linq;
using System.Security.Principal;

/// <summary>Something Windows wrote down about this account or the PC. `Ran`: anything at all, a sign that the PC was still on.</summary>
enum Mark { SignIn, SignOut, Start, Stop, Ran }

class Note {
  public readonly long Time;
  public readonly Mark What;
  public Note(long time, Mark what) { Time = time; What = what; }
}

/// <summary>
/// Whether the student was signed in and the PC on at a time in the past: then Windows showed a reminder due at that time, also one the
/// student has wiped away since. Otherwise Windows dropped it. Sleep doesn't matter: what Windows doesn't show on waking it still holds (`Plan.HeldMs`).
/// </summary>
static class Presence {
  /// <summary>`notes`: oldest first.</summary>
  public static bool At(long at, IEnumerable<Note> notes) {
    var all = notes.ToList();
    var last = all.LastOrDefault(note => note.Time <= at && note.What != Mark.Ran);
    var next = all.FirstOrDefault(note => note.Time > at && note.What != Mark.Ran);
    // The log no longer reaches back: what came next tells what was before it.
    bool signedIn = last != null ? last.What == Mark.SignIn : next == null || next.What == Mark.SignOut || next.What == Mark.Stop;
    // A start with no end before it: the power was cut, a little before the time or after it.
    return signedIn && (next == null || next.What != Mark.Start || all.Any(note => note.What == Mark.Ran && note.Time > at && note.Time < next.Time));
  }

  /// <summary>Windows' own record around `at` (Unix ms), from the System log, which every account may read.</summary>
  public static List<Note> Around(long at, long now) {
    // None from the future: a clock that was wrong for a while leaves such entries.
    var notes = Read("TimeCreated[@SystemTime<='" + Iso(now) + "'] and ("
      + "(Provider[@Name='Microsoft-Windows-Winlogon'] and (EventID=7001 or EventID=7002)) or "
      + "(Provider[@Name='Microsoft-Windows-Kernel-General'] and (EventID=12 or EventID=13)))", int.MaxValue);
    var start = notes.FirstOrDefault(note => note.Time > at && note.What == Mark.Start);
    if (start != null) notes.AddRange(Read("TimeCreated[@SystemTime>'" + Iso(at) + "' and @SystemTime<'" + Iso(start.Time) + "']", 1).Select(note => new Note(note.Time, Mark.Ran)));
    return notes.OrderBy(note => note.Time).ToList();
  }

  static string Iso(long time) { return DateTimeOffset.FromUnixTimeMilliseconds(time).UtcDateTime.ToString("o"); }

  static List<Note> Read(string which, int most) {
    var me = WindowsIdentity.GetCurrent().User;
    var notes = new List<Note>();
    using (var reader = new EventLogReader(new EventLogQuery("System", PathType.LogName, "*[System[" + which + "]]"))) {
      for (var entry = reader.ReadEvent(); entry != null && notes.Count < most; entry = reader.ReadEvent()) {
        using (entry) {
          bool account = entry.Id == 7001 || entry.Id == 7002;
          // Another account on this PC signing in or out says nothing about this one.
          if (entry.TimeCreated == null || account && most > 1 && !entry.Properties.Any(property => me.Equals(property.Value))) continue;
          var what = entry.Id == 7001 ? Mark.SignIn : entry.Id == 7002 ? Mark.SignOut : entry.Id == 12 ? Mark.Start : entry.Id == 13 ? Mark.Stop : Mark.Ran;
          notes.Add(new Note(new DateTimeOffset(entry.TimeCreated.Value).ToUnixTimeMilliseconds(), what));
        }
      }
    }
    return notes;
  }
}
