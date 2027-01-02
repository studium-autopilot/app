using Windows.Networking.Connectivity;

/// <summary>The PC's way to the internet, and what it costs the student (`services/dataUse.ts`).</summary>
static class Network {
  static ConnectionProfile Profile { get { return NetworkInformation.GetInternetConnectionProfile(); } }

  public static bool Online { get {
    var profile = Profile;
    return profile != null && profile.GetNetworkConnectivityLevel() == NetworkConnectivityLevel.InternetAccess;
  } }

  /// <summary>"metered": by volume, as mobile data and a network the student marked so, or past the limit they set in Windows. "saving": Windows limits data in the background as well.</summary>
  public static string DataUse { get {
    var profile = Profile;
    if (profile == null) return "free";
    var cost = profile.GetConnectionCost();
    if (cost.BackgroundDataUsageRestricted) return "saving";
    return cost.OverDataLimit || cost.NetworkCostType == NetworkCostType.Fixed || cost.NetworkCostType == NetworkCostType.Variable ? "metered" : "free";
  } }
}
