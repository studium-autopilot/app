import Foundation

/**
 * The files the student's devices sync their data through (docs/sync.md › Files): `<container>/Sync/<device>/state.json` and
 * `learning-YYYY-MM.jsonl` in the app's iCloud container, but outside `Documents/`, the part the student sees as "iCloud Drive ›
 * Studium Autopilot". So the Files app never shows them, and the documents' code, which works only under `Documents/`
 * (`iCloudDocuments`, its listing scope, `uploadProblem` of that folder), never lists, moves or deletes them. Each device writes
 * only its own folder. Two devices with one id (a transfer that carried the container) write one folder, and iCloud may keep the
 * other's write of a file as a conflict version; each device takes in what the current version holds and writes the union
 * again (docs/sync.md › One id on two devices), so `writeSyncFile` removes the other versions after each write.
 */

private let syncFolderName = "Sync"

/**
 * The container's Sync folder and a key for the iCloud account, or nil while nobody is signed in or iCloud Drive is off for the
 * app. Not on the main thread: the first container lookup may take a while.
 */
func syncFolder() -> (url: URL, account: String)? {
  let manager = FileManager.default
  guard let token = manager.ubiquityIdentityToken,
        let container = manager.url(forUbiquityContainerIdentifier: nil) else { return nil }
  return (container.appendingPathComponent(syncFolderName, isDirectory: true), accountKey(token))
}

/** A device id or a file name from JS: one plain path component, never empty, hidden or a way up. */
private func isComponent(_ value: String) -> Bool {
  !value.isEmpty && value.count <= 128 && !value.hasPrefix(".") && !value.contains("/") && !value.contains("\\")
}

private func syncFile(_ folder: URL, _ device: String, _ name: String) -> URL? {
  guard isComponent(device), isComponent(name) else { return nil }
  return folder.appendingPathComponent(device, isDirectory: true).appendingPathComponent(name, isDirectory: false)
}

/** A sync file in a metadata query's results, as `{ device, name, size, modifiedAt }`; nil for anything else in the container. */
private func syncEntry(_ item: NSMetadataItem, container: String) -> [String: Any]? {
  guard let url = item.value(forAttribute: NSMetadataItemURLKey) as? URL else { return nil }
  let parts = url.standardizedFileURL.pathComponents
  guard parts.count >= 4, parts[parts.count - 3] == syncFolderName, parts[parts.count - 4] == container else { return nil }
  var entry: [String: Any] = ["device": parts[parts.count - 2], "name": parts[parts.count - 1]]
  if let size = item.value(forAttribute: NSMetadataItemFSSizeKey) as? NSNumber { entry["size"] = size.doubleValue }
  if let date = item.value(forAttribute: NSMetadataItemFSContentChangeDateKey) as? Date {
    entry["modifiedAt"] = (date.timeIntervalSince1970 * 1000).rounded(.down)
  }
  return entry
}

/** What the Sync folder holds on this device, an evicted file under its own name: the listing when iCloud's takes too long. */
private func listSyncDirectory(_ folder: URL) -> [[String: Any]] {
  var entries: [[String: Any]] = []
  for device in (try? FileManager.default.contentsOfDirectory(atPath: folder.path)) ?? [] where isComponent(device) {
    let deviceFolder = folder.appendingPathComponent(device, isDirectory: true)
    for item in listDirectory(deviceFolder) ?? [] {
      guard let name = item["name"] as? String, item["directory"] as? Bool != true,
            let info = itemInfo(deviceFolder.appendingPathComponent(name, isDirectory: false)) else { continue }
      var entry: [String: Any] = ["device": device, "name": name]
      if let size = info.size { entry["size"] = size }
      if let modifiedAt = info.modifiedAt { entry["modifiedAt"] = modifiedAt }
      entries.append(entry)
    }
  }
  return entries
}

/** The device folders of the sync files a live query's update added, changed or removed (`SyncWatcher`). */
func changedSyncDevices(_ note: Notification, container: String?) -> [String] {
  guard let container, let info = note.userInfo else { return [] }
  var devices = Set<String>()
  for key in [NSMetadataQueryUpdateAddedItemsKey, NSMetadataQueryUpdateChangedItemsKey, NSMetadataQueryUpdateRemovedItemsKey] {
    for case let item as NSMetadataItem in (info[key] as? [Any]) ?? [] {
      if let device = syncEntry(item, container: container)?["device"] as? String { devices.insert(device) }
    }
  }
  return devices.sorted()
}

/** A query over the container outside `Documents/` (where the sync files are), for its listing and for changes. */
func syncQuery() -> NSMetadataQuery {
  let query = NSMetadataQuery()
  query.searchScopes = [NSMetadataQueryUbiquitousDataScope]
  query.predicate = NSPredicate(format: "%K LIKE '*'", NSMetadataItemFSNameKey)
  return query
}

/**
 * Every device's sync files as iCloud lists them, also those another device wrote whose bytes aren't here yet: the first
 * gathering of a metadata query, waited for at most `timeout`, as `{ files, complete: true }`; after that, what the folder
 * holds, `complete: false` (a file iCloud hasn't brought here yet is missing from it). Nil without iCloud.
 * Call it off the main thread; the query itself runs on the main run loop.
 */
func listSyncFiles(timeout: TimeInterval, done: @escaping ([String: Any]?) -> Void) {
  guard let folder = syncFolder()?.url else {
    done(nil)
    return
  }
  let container = folder.deletingLastPathComponent().lastPathComponent
  DispatchQueue.main.async {
    let query = syncQuery()
    var observer: NSObjectProtocol?
    var finished = false
    let finish = { (gathered: Bool) in
      guard !finished else { return }
      finished = true
      query.disableUpdates()
      let items = gathered ? query.results.compactMap { ($0 as? NSMetadataItem).flatMap { syncEntry($0, container: container) } } : nil
      query.stop()
      if let observer { NotificationCenter.default.removeObserver(observer) }
      if let items {
        done(["files": items, "complete": true])
      } else {
        DispatchQueue.global(qos: .utility).async { done(["files": listSyncDirectory(folder), "complete": false]) }
      }
    }
    observer = NotificationCenter.default.addObserver(
      forName: .NSMetadataQueryDidFinishGathering, object: query, queue: .main
    ) { _ in finish(true) }
    guard query.start() else {
      finish(false)
      return
    }
    DispatchQueue.main.asyncAfter(deadline: .now() + timeout) { finish(false) }
  }
}

/**
 * One sync file's text: `ok`; `pending` when the newest version's bytes didn't come from iCloud within `timeout` (an evicted or
 * outdated copy is never read: the caller would take it for the version iCloud listed); `missing`; `failed`.
 */
func readSyncFile(_ device: String, _ name: String, timeout: TimeInterval) async -> [String: Any] {
  guard let folder = syncFolder()?.url, let url = syncFile(folder, device, name) else { return ["kind": "failed"] }
  switch await ensureLocal(url, timeout: timeout) {
  case "local": break
  case let state: return ["kind": state]
  }
  var coordinationError: NSError?
  var text: String?
  NSFileCoordinator(filePresenter: nil).coordinate(readingItemAt: url, options: [], error: &coordinationError) { readable in
    text = (try? Data(contentsOf: readable)).flatMap { String(data: $0, encoding: .utf8) }
  }
  guard coordinationError == nil, let text else { return ["kind": "failed"] }
  return ["kind": "ok", "text": text]
}

/**
 * A folder in the container, made unless it is there; made through a coordinated write like every other change in the container,
 * so iCloud and a process reading the container see the folder appear in one step. False when it can't be made or isn't a folder.
 */
private func ensureFolder(_ url: URL) -> Bool {
  var isDirectory: ObjCBool = false
  if FileManager.default.fileExists(atPath: url.path, isDirectory: &isDirectory) { return isDirectory.boolValue }
  var coordinationError: NSError?
  var made = false
  NSFileCoordinator(filePresenter: nil).coordinate(writingItemAt: url, options: [], error: &coordinationError) { target in
    made = (try? FileManager.default.createDirectory(at: target, withIntermediateDirectories: true)) != nil
  }
  return coordinationError == nil && made
}

/**
 * Replaces one of this device's sync files in one step, coordinated with iCloud: a reader sees the old file or the new one. The
 * file's other versions (conflicts from another device with this id) go with it: nothing reads them, and every event in one is in
 * a database that writes it again.
 */
func writeSyncFile(_ device: String, _ name: String, _ text: String) -> String {
  guard let folder = syncFolder()?.url, let url = syncFile(folder, device, name),
        ensureFolder(folder), ensureFolder(url.deletingLastPathComponent()) else { return "failed" }
  var coordinationError: NSError?
  var written = false
  NSFileCoordinator(filePresenter: nil).coordinate(writingItemAt: url, options: .forReplacing, error: &coordinationError) { target in
    written = (try? Data(text.utf8).write(to: target, options: .atomic)) != nil
    if written { try? NSFileVersion.removeOtherVersionsOfItem(at: target) }
  }
  return coordinationError == nil && written ? "ok" : "failed"
}

/** True while iCloud refuses to upload one of this device's sync files because the student's iCloud storage is full. */
func syncUploadBlocked(_ device: String) -> Bool {
  guard isComponent(device), let folder = syncFolder()?.url else { return false }
  return uploadProblem(folder.appendingPathComponent(device, isDirectory: true)) == "quota"
}
