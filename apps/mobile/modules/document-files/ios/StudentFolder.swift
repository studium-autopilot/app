import CryptoKit
import Foundation

/**
 * File operations in the student's folder: the app's Documents folder on the device or its folder in iCloud Drive, whichever the
 * student chose. Other apps (Files, Preview, GoodNotes, iCloud) work on the same files, so changes go through file coordination,
 * and a file that is replaced is swapped in one step (`replaceItemAt`), never deleted first.
 *
 * iOS may evict a file in iCloud Drive to save space. It then leaves a placeholder ".<name>.icloud" where the file was, or keeps a
 * dataless file under its own name; both count as the file being there, and `ensureLocal` downloads it again.
 */

struct ItemInfo {
  let directory: Bool
  let size: Int?
  /** Milliseconds since 1970. */
  let modifiedAt: Double?
  /** False while the bytes are only in iCloud. */
  let local: Bool

  var dictionary: [String: Any] {
    var values: [String: Any] = ["directory": directory, "local": local]
    if let size { values["size"] = size }
    if let modifiedAt { values["modifiedAt"] = modifiedAt }
    return values
  }
}

func placeholderURL(_ url: URL) -> URL {
  url.deletingLastPathComponent().appendingPathComponent(".\(url.lastPathComponent).icloud", isDirectory: false)
}

/** "Folien.pdf" for ".Folien.pdf.icloud", nil for any other name. */
func placeholderTarget(_ name: String) -> String? {
  guard name.hasPrefix("."), name.hasSuffix(".icloud"), name.count > ".icloud".count + 1 else { return nil }
  return String(name.dropFirst().dropLast(".icloud".count))
}

/** A new URL each time: URL instances cache resource values, and these change while iCloud downloads. */
private func fresh(_ url: URL) -> URL {
  URL(fileURLWithPath: url.path)
}

func itemInfo(_ url: URL) -> ItemInfo? {
  let manager = FileManager.default
  let item = fresh(url)
  if manager.fileExists(atPath: item.path) {
    let keys: Set<URLResourceKey> = [
      .isDirectoryKey, .fileSizeKey, .contentModificationDateKey, .isUbiquitousItemKey, .ubiquitousItemDownloadingStatusKey,
    ]
    guard let values = try? item.resourceValues(forKeys: keys) else { return nil }
    let directory = values.isDirectory == true
    let current = values.isUbiquitousItem != true || values.ubiquitousItemDownloadingStatus == .current
    return ItemInfo(
      directory: directory,
      size: values.fileSize,
      modifiedAt: values.contentModificationDate.map { ($0.timeIntervalSince1970 * 1000).rounded(.down) },
      local: directory || current
    )
  }
  if manager.fileExists(atPath: placeholderURL(item).path) {
    return ItemInfo(directory: false, size: nil, modifiedAt: nil, local: false)
  }
  return nil
}

/**
 * "local" once the file's bytes are on the device, "missing" when there is no such file, "failed" when iCloud reports an error,
 * "pending" while it is still downloading after `timeout`. The download is asked for also while neither the file nor its
 * placeholder is here yet (iCloud may know a file another device wrote before its placeholder appears), but then the answer is
 * "missing" at once, whether or not the request fails for a path nobody wrote: no read waits `timeout` for a file that may not
 * exist, and the next one finds it once iCloud has it.
 */
func ensureLocal(_ url: URL, timeout: TimeInterval) async -> String {
  let info = itemInfo(url)
  if info?.local == true { return "local" }
  do {
    try FileManager.default.startDownloadingUbiquitousItem(at: url)
  } catch {
    return info == nil ? "missing" : "failed"
  }
  if info == nil { return "missing" }
  let deadline = Date().addingTimeInterval(timeout)
  // Checked before each wait: a small file iCloud already has comes in before the first 250 ms are up.
  while true {
    if itemInfo(url)?.local == true { return "local" }
    if (try? fresh(url).resourceValues(forKeys: [.ubiquitousItemDownloadingErrorKey]))?.ubiquitousItemDownloadingError != nil {
      return "failed"
    }
    if Date() >= deadline { return "pending" }
    // A pause that holds no thread: other calls of the module go on while iCloud downloads.
    try? await Task.sleep(nanoseconds: 250_000_000)
  }
}

private func isUbiquitous(_ url: URL) -> Bool {
  (try? fresh(url).resourceValues(forKeys: [.isUbiquitousItemKey]))?.isUbiquitousItem == true
}

/** A file or folder at `url`, or an evicted file's placeholder for it. */
private func taken(_ url: URL) -> Bool {
  let manager = FileManager.default
  return manager.fileExists(atPath: url.path) || manager.fileExists(atPath: placeholderURL(url).path)
}

private func isDirectory(_ url: URL) -> Bool? {
  var directory: ObjCBool = false
  return FileManager.default.fileExists(atPath: url.path, isDirectory: &directory) ? directory.boolValue : nil
}

/** A folder, made through a coordinated write: in iCloud Drive the folder then appears to iCloud and other apps in one step. */
func makeDirectory(_ url: URL) throws {
  if isDirectory(url) == true { return }
  var coordinationError: NSError?
  var makeError: Error?
  NSFileCoordinator(filePresenter: nil).coordinate(writingItemAt: url, options: [], error: &coordinationError) { target in
    do {
      try FileManager.default.createDirectory(at: target, withIntermediateDirectories: true)
    } catch {
      makeError = error
    }
  }
  if let coordinationError { throw coordinationError }
  if let makeError { throw makeError }
}

/**
 * Moves a file or folder to `target`, creating its parent. With `replacing`, a file at `target` is replaced in one step (an
 * evicted one's placeholder goes with it); without, anything at `target` stops the move, checked inside the coordinated write so
 * no other app's file can appear between the check and the move. A file never replaces a folder nor a folder a file, and an item
 * moved onto itself stays as it is. Into or out of iCloud Drive the move goes through `setUbiquitous`, which coordinates itself,
 * tells iCloud, and refuses a target that exists.
 */
func place(_ source: URL, _ target: URL, replacing: Bool = true) throws {
  let manager = FileManager.default
  if source.standardizedFileURL == target.standardizedFileURL { return }
  guard let sourceIsDirectory = isDirectory(source) else { throw CocoaError(.fileNoSuchFile) }
  let parent = target.deletingLastPathComponent()
  try makeDirectory(parent)
  let intoCloud = isUbiquitous(parent)
  if !taken(target), isUbiquitous(source) != intoCloud {
    try manager.setUbiquitous(intoCloud, itemAt: source, destinationURL: target)
    return
  }
  if !replacing && taken(target) { throw CocoaError(.fileWriteFileExists) }
  let coordinator = NSFileCoordinator(filePresenter: nil)
  var coordinationError: NSError?
  var moveError: Error?
  coordinator.coordinate(
    writingItemAt: source, options: .forMoving, writingItemAt: target, options: .forReplacing, error: &coordinationError
  ) { from, to in
    do {
      if !replacing && taken(to) { throw CocoaError(.fileWriteFileExists) }
      if let targetIsDirectory = isDirectory(to), targetIsDirectory != sourceIsDirectory { throw CocoaError(.fileWriteFileExists) }
      if manager.fileExists(atPath: to.path) {
        _ = try manager.replaceItemAt(to, withItemAt: from)
        return
      }
      // An evicted file's placeholder stands for the file being replaced: it goes, or iCloud would bring the old file back
      // beside the new one.
      let placeholder = placeholderURL(to)
      if manager.fileExists(atPath: placeholder.path) { try manager.removeItem(at: placeholder) }
      try manager.moveItem(at: from, to: to)
      coordinator.item(at: from, didMoveTo: to)
    } catch {
      moveError = error
    }
  }
  if let coordinationError { throw coordinationError }
  if let moveError { throw moveError }
}

/** Deletes a file, its placeholder or a folder; nothing when there is none. */
func removeItem(_ url: URL) throws {
  let manager = FileManager.default
  let item = manager.fileExists(atPath: url.path) ? url : placeholderURL(url)
  guard manager.fileExists(atPath: item.path) else { return }
  var coordinationError: NSError?
  var removeError: Error?
  NSFileCoordinator(filePresenter: nil).coordinate(writingItemAt: item, options: .forDeleting, error: &coordinationError) { target in
    do {
      try manager.removeItem(at: target)
    } catch {
      removeError = error
    }
  }
  if let coordinationError { throw coordinationError }
  if let removeError { throw removeError }
}

/**
 * Deletes a folder that holds nothing, not even a placeholder or a hidden file. The check is inside the coordinated delete: a file
 * another app or iCloud puts there after a check outside it would be deleted with the folder.
 */
func removeEmptyDirectory(_ url: URL) throws {
  guard isDirectory(url) == true else { return }
  var coordinationError: NSError?
  var removeError: Error?
  NSFileCoordinator(filePresenter: nil).coordinate(writingItemAt: url, options: .forDeleting, error: &coordinationError) { target in
    do {
      let manager = FileManager.default
      guard isDirectory(target) == true, try manager.contentsOfDirectory(atPath: target.path).isEmpty else { return }
      try manager.removeItem(at: target)
    } catch {
      removeError = error
    }
  }
  if let coordinationError { throw coordinationError }
  if let removeError { throw removeError }
}

/** Entries of a folder, an evicted file under its own name; other hidden entries (".Trash", ".DS_Store") are left out. */
func listDirectory(_ url: URL) -> [[String: Any]]? {
  let manager = FileManager.default
  guard let names = try? manager.contentsOfDirectory(atPath: url.path) else { return nil }
  var seen = Set<String>()
  var entries: [[String: Any]] = []
  for name in names.sorted() {
    var entry = name
    var isDirectory: ObjCBool = false
    if let target = placeholderTarget(name) {
      entry = target
    } else if name.hasPrefix(".") {
      continue
    } else {
      _ = manager.fileExists(atPath: url.appendingPathComponent(name).path, isDirectory: &isDirectory)
    }
    if seen.insert(entry).inserted { entries.append(["name": entry, "directory": isDirectory.boolValue]) }
  }
  return entries
}

/**
 * Hex SHA-256 of a local file, read in 1 MB pieces through a coordinated read: another app's write is never hashed half done, and
 * the hash names the bytes as they are once it finished.
 */
func sha256Hex(_ url: URL) throws -> String {
  var coordinationError: NSError?
  var result: Result<String, Error> = .failure(CocoaError(.fileReadUnknown))
  NSFileCoordinator(filePresenter: nil).coordinate(readingItemAt: url, options: .withoutChanges, error: &coordinationError) { readable in
    result = Result {
      let handle = try FileHandle(forReadingFrom: readable)
      defer { try? handle.close() }
      var hasher = SHA256()
      while let chunk = try handle.read(upToCount: 1 << 20), !chunk.isEmpty {
        hasher.update(data: chunk)
      }
      return hasher.finalize().map { String(format: "%02x", $0) }.joined()
    }
  }
  if let coordinationError { throw coordinationError }
  return try result.get()
}
