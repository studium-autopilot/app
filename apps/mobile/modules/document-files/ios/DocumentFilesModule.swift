import ExpoModulesCore
import PDFKit

/**
 * Native help for the document sync's files.
 *
 * - The student's folder (`StudentFolder.swift`): the app's Documents folder on the device or its folder in iCloud Drive
 *   (`ICloudFolder.swift`). Moves, replacements and deletions there are coordinated with the other apps working on the same files,
 *   and files iOS evicted from iCloud Drive count as present and download on demand.
 * - Page text of downloaded PDFs. The sync hashes each page's text to tell which pages a new version changed ("neue Fassung ·
 *   S. 5–7"). Every failure (missing file, a PDF that needs a password, a file that isn't a PDF) is `nil`, which the JS wrapper
 *   turns into "unavailable"; nothing here throws for a bad file.
 * - Backup exclusion: downloaded files can be fetched again, so Apple's storage rules want them out of iCloud backup
 *   (`isExcludedFromBackup`). expo-file-system has no API for the flag.
 * - The device marker: an empty file in Application Support, itself excluded from backup. It is missing in a container that
 *   was just installed or restored from a backup, which tells the app that downloaded files may be gone while the database
 *   came back.
 * - Several documents in one share sheet (`ShareSheet.swift`), which expo-sharing can't do.
 * - Sync of the student's data between their devices (`SyncFolder.swift`, `SyncWatcher.swift`, runtime 6 on): files in the
 *   iCloud container outside `Documents/`, listed, read (waiting for iCloud), written in one step, and an event when one changes.
 *
 * Async functions run on the module's background queue, so a 300-page script never blocks the UI. Those that may wait for iCloud
 * (a download, the first container lookup, a walk over the folder) take a promise and wait on a global queue instead, so they
 * never hold up the others.
 */
public final class DocumentFilesModule: Module {
  private let syncWatcher = SyncWatcher()

  public func definition() -> ModuleDefinition {
    Name("DocumentFiles")

    Events("onSyncChange")
    OnStartObserving { self.syncWatcher.start { [weak self] devices in self?.sendEvent("onSyncChange", ["devices": devices]) } }
    OnStopObserving { self.syncWatcher.stop() }

    AsyncFunction("pageTexts") { (location: String) -> [String]? in
      guard let document = openDocument(location) else { return nil }
      var texts: [String] = []
      texts.reserveCapacity(document.pageCount)
      for index in 0..<document.pageCount {
        // A page without a text layer (a scan) is an empty string, so page numbers stay aligned.
        let text: String = autoreleasepool { document.page(at: index)?.string ?? "" }
        texts.append(text)
      }
      return texts
    }

    /// Marks existing files as excluded from backup; returns how many were marked. Missing files are skipped.
    AsyncFunction("excludeFromBackup") { (locations: [String]) -> Int in
      locations.reduce(0) { marked, location in
        guard let url = fileURL(location), FileManager.default.fileExists(atPath: url.path) else { return marked }
        return excludeFromBackup(url) ? marked + 1 : marked
      }
    }

    AsyncFunction("hasDeviceMarker") { () -> Bool in
      guard let url = markerURL() else { return false }
      return FileManager.default.fileExists(atPath: url.path)
    }

    /// Writes the marker; false when Application Support can't be written (the app then checks again at the next launch).
    AsyncFunction("setDeviceMarker") { () -> Bool in
      guard let url = markerURL() else { return false }
      do {
        try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        try Data().write(to: url)
      } catch {
        return false
      }
      return excludeFromBackup(url)
    }

    AsyncFunction("iCloudDocuments") { (promise: Promise) in
      DispatchQueue.global(qos: .userInitiated).async { promise.resolve(iCloudDocuments()) }
    }

    AsyncFunction("waitForICloudListing") { (timeoutMs: Double, promise: Promise) in
      waitForICloudListing(timeout: seconds(timeoutMs)) { promise.resolve($0) }
    }

    AsyncFunction("uploadProblem") { (root: String, promise: Promise) in
      DispatchQueue.global(qos: .utility).async { promise.resolve(fileURL(root).flatMap(uploadProblem)) }
    }

    AsyncFunction("info") { (location: String) -> [String: Any]? in
      fileURL(location).flatMap(itemInfo)?.dictionary
    }

    /// Waits without holding a thread: the module's other functions go on while iCloud downloads.
    AsyncFunction("ensureLocal") { (location: String, timeoutMs: Double) async -> String in
      guard let url = fileURL(location) else { return "missing" }
      return await ensureLocal(url, timeout: seconds(timeoutMs))
    }

    AsyncFunction("makeDirectory") { (location: String) in
      try makeDirectory(try locationURL(location))
    }

    AsyncFunction("place") { (from: String, to: String) in
      try place(try locationURL(from), try locationURL(to))
    }

    /// Moves a file only where nothing is, an evicted file's placeholder included; the check and the move are one coordinated step.
    AsyncFunction("placeNew") { (from: String, to: String) in
      try place(try locationURL(from), try locationURL(to), replacing: false)
    }

    AsyncFunction("remove") { (location: String) in
      try removeItem(try locationURL(location))
    }

    AsyncFunction("removeEmptyDirectory") { (location: String) in
      try removeEmptyDirectory(try locationURL(location))
    }

    AsyncFunction("list") { (location: String) -> [[String: Any]]? in
      fileURL(location).flatMap(listDirectory)
    }

    AsyncFunction("sha256") { (location: String) -> String in
      try sha256Hex(try locationURL(location))
    }

    /// The iCloud account's key while sync can work (signed in, iCloud Drive on for the app), else nil.
    AsyncFunction("syncAccount") { (promise: Promise) in
      DispatchQueue.global(qos: .userInitiated).async { promise.resolve(syncFolder()?.account) }
    }

    AsyncFunction("syncList") { (timeoutMs: Double, promise: Promise) in
      DispatchQueue.global(qos: .userInitiated).async { listSyncFiles(timeout: seconds(timeoutMs)) { promise.resolve($0) } }
    }

    AsyncFunction("syncRead") { (device: String, name: String, timeoutMs: Double) async -> [String: Any] in
      await readSyncFile(device, name, timeout: seconds(timeoutMs))
    }

    AsyncFunction("syncWrite") { (device: String, name: String, text: String, promise: Promise) in
      DispatchQueue.global(qos: .utility).async { promise.resolve(writeSyncFile(device, name, text)) }
    }

    AsyncFunction("syncFull") { (device: String, promise: Promise) in
      DispatchQueue.global(qos: .utility).async { promise.resolve(syncUploadBlocked(device)) }
    }

    /// Resolves true when the student shared to a target, false when the sheet was closed or none of the files exists.
    AsyncFunction("shareFiles") { (locations: [String], promise: Promise) in
      let urls = locations.compactMap(fileURL).filter { FileManager.default.fileExists(atPath: $0.path) }
      guard !urls.isEmpty, let presenter = self.appContext?.utilities?.currentViewController() else {
        promise.resolve(false)
        return
      }
      presentShareSheet(urls, from: presenter) { promise.resolve($0) }
    }
    .runOnQueue(.main)
  }
}

/** A JS timeout in seconds, at most a day; NaN, an infinity or a negative value is none. */
private func seconds(_ timeoutMs: Double) -> TimeInterval {
  timeoutMs.isFinite ? min(max(timeoutMs, 0), 86_400_000) / 1000 : 0
}

private func locationURL(_ location: String) throws -> URL {
  guard let url = fileURL(location) else { throw CocoaError(.fileNoSuchFile) }
  return url
}

private func excludeFromBackup(_ location: URL) -> Bool {
  var url = location
  var values = URLResourceValues()
  values.isExcludedFromBackup = true
  do {
    try url.setResourceValues(values)
    return true
  } catch {
    return false
  }
}

private func markerURL() -> URL? {
  FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first?
    .appendingPathComponent("device-marker", isDirectory: false)
}

/**
 * Unlocked document, or nil. A PDF with only an owner password (copy/print limits) opens and counts as readable. Read through a
 * coordinated read, so another app's write (GoodNotes, iCloud) is never read half done; PDFKit holds the bytes it was given.
 */
private func openDocument(_ location: String) -> PDFDocument? {
  guard let url = fileURL(location) else { return nil }
  var isDirectory: ObjCBool = false
  guard FileManager.default.fileExists(atPath: url.path, isDirectory: &isDirectory), !isDirectory.boolValue else { return nil }
  var coordinationError: NSError?
  var document: PDFDocument?
  NSFileCoordinator(filePresenter: nil).coordinate(readingItemAt: url, options: .withoutChanges, error: &coordinationError) { readable in
    document = (try? Data(contentsOf: readable, options: .mappedIfSafe)).flatMap { PDFDocument(data: $0) }
  }
  guard coordinationError == nil, let document, !document.isLocked else { return nil }
  return document
}
