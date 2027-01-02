using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using Windows.Networking.Connectivity;

/// <summary>
/// The refresh while the app is closed: the timed task starts the app without a window, which quits when it is done. A file in the app's
/// data folder says since when none was started; without it the student has set nothing up, and none starts.
/// </summary>
static class Refresh {
  /// <summary>The phones' interval (`services/backgroundTask.ts`).</summary>
  const long EveryMs = 60 * 60000;
  const string App = "Studium Autopilot";

  static string File { get { return Path.Combine(Plan.Folder, "windows-refresh.txt"); } }

  public static bool Wanted { get { return System.IO.File.Exists(File); } }

  /// <summary>Called at each start of the app, which refreshes then itself: the hour starts anew.</summary>
  public static void Keep(bool on, long now) {
    if (on) { Directory.CreateDirectory(Plan.Folder); System.IO.File.WriteAllText(File, now.ToString()); } else System.IO.File.Delete(File);
  }

  public static void StartWhenDue(long now) {
    long last;
    if (!Wanted || long.TryParse(System.IO.File.ReadAllText(File), out last) && now >= last && now - last < EveryMs || Runs() || !Online()) return;
    Keep(true, now);
    Process.Start(new ProcessStartInfo(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, App + ".exe"), "refresh") { UseShellExecute = false });
  }

  static bool Runs() {
    int session = Process.GetCurrentProcess().SessionId;
    return Process.GetProcessesByName(App).Any(one => one.SessionId == session);
  }

  /// <summary>On the internet, and not through one that costs by volume: the app can't hold big files back there yet.</summary>
  static bool Online() {
    var profile = NetworkInformation.GetInternetConnectionProfile();
    if (profile == null || profile.GetNetworkConnectivityLevel() != NetworkConnectivityLevel.InternetAccess) return false;
    var cost = profile.GetConnectionCost().NetworkCostType;
    return cost == NetworkCostType.Unrestricted || cost == NetworkCostType.Unknown;
  }
}
