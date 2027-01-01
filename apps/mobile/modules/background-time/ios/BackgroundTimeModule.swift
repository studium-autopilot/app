import ExpoModulesCore
import UIKit

/// The time iOS gives an app to finish what it began when the student leaves it (about half a minute). Asked for as the work
/// starts, not on leaving: by then iOS may already be suspending the app. JavaScript reads `remaining` on leaving and stops its
/// work before the time is up; an expiry only ends the hold, since iOS kills an app that keeps one past it.
public final class BackgroundTimeModule: Module {
  private var holds: [Int: UIBackgroundTaskIdentifier] = [:]
  private var next = 0

  public func definition() -> ModuleDefinition {
    Name("BackgroundTime")

    // All on the main queue, where iOS calls the expiration handler: `holds` needs no lock.
    AsyncFunction("begin") { () -> Int in
      self.next += 1
      let id = self.next
      let task = UIApplication.shared.beginBackgroundTask(withName: "refresh") { [weak self] in
        self?.end(id)
      }
      if task != .invalid { self.holds[id] = task }
      return id
    }.runOnQueue(.main)

    AsyncFunction("end") { (id: Int) in
      self.end(id)
    }.runOnQueue(.main)

    /// Seconds left in the background; null in front, where iOS sets no limit.
    AsyncFunction("remaining") { () -> Double? in
      let left = UIApplication.shared.backgroundTimeRemaining
      return left > 24 * 60 * 60 ? nil : left
    }.runOnQueue(.main)

    /// Whether the background task runs in iOS's short app refresh (`AppRefreshSubscriber`) and not in a processing task.
    Function("isAppRefresh") { AppRefreshSubscriber.running }

    OnDestroy {
      // A reload may release the module on another thread. The block keeps the module until its holds are given back.
      DispatchQueue.main.async {
        self.holds.values.forEach { UIApplication.shared.endBackgroundTask($0) }
        self.holds.removeAll()
      }
    }
  }

  private func end(_ id: Int) {
    guard let task = holds.removeValue(forKey: id) else { return }
    UIApplication.shared.endBackgroundTask(task)
  }
}
