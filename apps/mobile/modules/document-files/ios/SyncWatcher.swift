import Foundation

/**
 * Tells JS while the app runs that sync files changed (another device wrote one, iCloud brought it, or an upload moved on) and
 * whose folders they are in: a live metadata query over the container outside `Documents/`. JS ignores this device's own
 * folder (its uploads report progress about once a second), waits a moment and syncs.
 *
 * The device folders come from the container's name, looked up off the main thread and the module's queue (the first lookup may
 * take a while), and again when the iCloud account changes or iCloud is turned on while the app runs: until then an update names
 * no folder, which JS takes as "sync", so own uploads would sync once a second. The query starts again with the account, so it
 * covers the container iCloud has now.
 */
final class SyncWatcher {
  private var query: NSMetadataQuery?
  private var updates: NSObjectProtocol?
  private var identity: NSObjectProtocol?
  private var changed: (([String]) -> Void)?
  /** The container's folder name; main thread only. */
  private var container: String?
  /** Counts the lookups, so one that ends after a later one never sets the container. */
  private var lookups = 0

  /** `changed` gets the device folders of the changed files, empty when the update named none. */
  func start(changed: @escaping ([String]) -> Void) {
    DispatchQueue.main.async {
      guard self.changed == nil else { return }
      self.changed = changed
      self.identity = NotificationCenter.default.addObserver(
        forName: .NSUbiquityIdentityDidChange, object: nil, queue: .main
      ) { [weak self] _ in self?.watch() }
      self.watch()
    }
  }

  func stop() {
    DispatchQueue.main.async {
      self.unwatch()
      if let identity = self.identity { NotificationCenter.default.removeObserver(identity) }
      self.identity = nil
      self.changed = nil
    }
  }

  /** On the main thread: a new query, and the container looked up for it. */
  private func watch() {
    unwatch()
    guard let changed else { return }
    lookUpContainer()
    let query = syncQuery()
    updates = NotificationCenter.default.addObserver(
      forName: .NSMetadataQueryDidUpdate, object: query, queue: .main
    ) { [weak self] note in changed(changedSyncDevices(note, container: self?.container)) }
    self.query = query
    if !query.start() { unwatch() }
  }

  private func unwatch() {
    query?.stop()
    query = nil
    if let updates { NotificationCenter.default.removeObserver(updates) }
    updates = nil
  }

  private func lookUpContainer() {
    lookups += 1
    let lookup = lookups
    container = nil
    DispatchQueue.global(qos: .utility).async {
      let container = syncFolder()?.url.deletingLastPathComponent().lastPathComponent
      DispatchQueue.main.async { [weak self] in
        guard let self, self.lookups == lookup, self.changed != nil else { return }
        self.container = container
      }
    }
  }
}
