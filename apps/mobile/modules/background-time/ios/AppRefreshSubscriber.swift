import BackgroundTasks
import ExpoModulesCore
import UIKit

/// A second way iOS runs the background refresh. expo-background-task asks only for a processing task, which runs while the device
/// lies idle (at night, on the charger). An app refresh task also runs during the day, before the times the student usually opens
/// the app, for at most 30 seconds. Both run the same JavaScript task (`services/backgroundTask.ts`) through Expo's task service;
/// `running` tells it to keep to the short time.
public final class AppRefreshSubscriber: ExpoAppDelegateSubscriber {
  /// Also in Info.plist, `BGTaskSchedulerPermittedIdentifiers` (`app.config.ts`): registering any other ends the app.
  private static let identifier = "io.github.pdotwalt.studiumautopilot.refresh"
  /// The earliest start, not a schedule: iOS decides, by when and how often the student opens the app.
  private static let interval: TimeInterval = 30 * 60
  /// What expo-background-task sends JavaScript as its expiry event. It posts this itself only for its own processing task.
  private static let expired = Notification.Name("onTasksExpired")
  /// Read from JavaScript's thread, written on the main one.
  private static let lock = NSLock()
  private static var current = false

  static var running: Bool {
    lock.lock()
    defer { lock.unlock() }
    return current
  }

  private static func set(running: Bool) {
    lock.lock()
    current = running
    lock.unlock()
  }

  // iOS wants the handler registered before the launch ends.
  public func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    let permitted = Bundle.main.object(forInfoDictionaryKey: "BGTaskSchedulerPermittedIdentifiers") as? [String]
    guard permitted?.contains(Self.identifier) == true else { return true }
    BGTaskScheduler.shared.register(forTaskWithIdentifier: Self.identifier, using: .main) { Self.run($0) }
    return true
  }

  public func applicationDidEnterBackground(_ application: UIApplication) {
    Self.schedule()
  }

  /// Replaces a request that still waits. One iOS refuses (Background App Refresh off, a simulator) only means no such run.
  private static func schedule() {
    let request = BGAppRefreshTaskRequest(identifier: identifier)
    request.earliestBeginDate = Date(timeIntervalSinceNow: interval)
    try? BGTaskScheduler.shared.submit(request)
  }

  private static func run(_ task: BGTask) {
    schedule()
    // Completed once: by the work's end or by the expiry, whichever comes first. Both on the main queue.
    var done = false
    let finish = { (success: Bool) in
      guard !done else { return }
      done = true
      set(running: false)
      task.setTaskCompleted(success: success)
    }
    task.expirationHandler = {
      DispatchQueue.main.async {
        // The running refresh stops its downloads and starts nothing more; before the task is given back, after which iOS may
        // suspend the app.
        if !done { NotificationCenter.default.post(name: expired, object: nil) }
        finish(false)
      }
    }
    guard let service = taskService() else { return finish(false) }
    set(running: true)
    service.runTasks(with: EXTaskLaunchReasonBackgroundTask, userInfo: nil) { _ in
      DispatchQueue.main.async { finish(true) }
    }
  }

  /// Expo's task service, found by name as expo-background-task finds it: its class isn't in a public header.
  private static func taskService() -> EXTaskServiceInterface? {
    let shared = NSSelectorFromString("shared")
    guard let type = NSClassFromString("EXTaskService") as? NSObject.Type, type.responds(to: shared) else { return nil }
    return type.perform(shared)?.takeUnretainedValue() as? EXTaskServiceInterface
  }
}
