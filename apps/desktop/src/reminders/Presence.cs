using System;
using System.Collections.Generic;
using System.Diagnostics.Eventing.Reader;
using System.Linq;
using System.Security.Principal;

/// <summary>Something Windows wrote down about this account or the PC.</summary>
enum Mark { SignIn, SignOut, Start, Stop, Sleep, Wake }

/// <summary>
/// Whether the student was signed in and the PC awake at a time in the past: then Windows showed a reminder due at that time, also one the
/// student has wiped away since. Otherwise Windows dropped it.
/// </summary>
static class Presence {
  /// <summary>`marks` are those after `at`, oldest first: the first of each sort tells what was before it.</summary>
  public static bool At(IEnumerable<Mark> marks) {
    var all = marks.ToList();
    var session = all.Where(mark => mark != Mark.Sleep && mark != Mark.Wake).Take(1).ToList();
    var power = all.Where(mark => mark == Mark.Sleep || mark == Mark.Wake).Take(1).ToList();
    bool signedIn = session.Count == 0 || session[0] == Mark.SignOut || session[0] == Mark.Stop;
    bool awake = power.Count == 0 || power[0] == Mark.Sleep;
    return signedIn && awake;
  }

  /// <summary>Windows' own record after `at` (Unix ms), from the System log, which every account may read.</summary>
  public static IEnumerable<Mark> Since(long at) {
    string after = DateTimeOffset.FromUnixTimeMilliseconds(at).UtcDateTime.ToString("o");
    string query = "*[System[TimeCreated[@SystemTime>'" + after + "'] and ("
      + "(Provider[@Name='Microsoft-Windows-Winlogon'] and (EventID=7001 or EventID=7002)) or "
      + "(Provider[@Name='Microsoft-Windows-Kernel-General'] and (EventID=12 or EventID=13)) or "
      + "(Provider[@Name='Microsoft-Windows-Kernel-Power'] and (EventID=42 or EventID=107 or EventID=506 or EventID=507)))]]";
    var me = WindowsIdentity.GetCurrent().User;
    using (var reader = new EventLogReader(new EventLogQuery("System", PathType.LogName, query))) {
      for (var entry = reader.ReadEvent(); entry != null; entry = reader.ReadEvent()) {
        using (entry) {
          switch (entry.Id) {
            case 7001: case 7002:
              // Another account on this PC signing in or out says nothing about this one.
              if (entry.Properties.Any(property => me.Equals(property.Value))) yield return entry.Id == 7001 ? Mark.SignIn : Mark.SignOut;
              break;
            case 12: yield return Mark.Start; break;
            case 13: yield return Mark.Stop; break;
            case 42: case 506: yield return Mark.Sleep; break;
            default: yield return Mark.Wake; break;
          }
        }
      }
    }
  }
}
