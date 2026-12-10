import Foundation
import os

/**
 * Where the module's file functions may act: the app's Documents folder, its Caches (downloads in flight under `tmp/`, the
 * document picker's copies) and temporary folder, and its folder in iCloud Drive. A location JavaScript passes is read as one
 * path, its `..` resolved and its symbolic links followed, and refused unless it is inside one of them: a bug or a hostile name
 * in JS can't make the module read, move or delete anything else of the app's container (the database, the keychain's files,
 * the device marker) or beyond it.
 */

/** The iCloud Documents folder once known; `.unknown` until a lookup off the main thread has been made. */
private enum ICloudRoot: Sendable {
  case unknown
  case absent
  case known(URL)
}

private let iCloudRoot = OSAllocatedUnfairLock(initialState: ICloudRoot.unknown)

/** `iCloudDocuments` tells it the folder it found, so a call on the main thread (the share sheet) knows it without a lookup. */
func rememberICloudDocuments(_ url: URL?) {
  let root = url.map { ICloudRoot.known(canonical($0)) } ?? .absent
  iCloudRoot.withLock { $0 = root }
}

/** Apple asks not to look the container up on the main thread; there only what an earlier lookup found counts. */
private func iCloudDocumentsRoot() -> URL? {
  switch iCloudRoot.withLock({ $0 }) {
  case .known(let url): return url
  case .absent: return nil
  case .unknown:
    guard !Thread.isMainThread else { return nil }
    let container = FileManager.default.url(forUbiquityContainerIdentifier: nil)
    rememberICloudDocuments(container?.appendingPathComponent("Documents", isDirectory: true))
    return container.map { canonical($0.appendingPathComponent("Documents", isDirectory: true)) }
  }
}

private func allowedRoots() -> [URL] {
  let manager = FileManager.default
  let local = [
    manager.urls(for: .documentDirectory, in: .userDomainMask).first,
    manager.urls(for: .cachesDirectory, in: .userDomainMask).first,
    URL(fileURLWithPath: NSTemporaryDirectory(), isDirectory: true),
  ].compactMap { $0.map(canonical) }
  return local + [iCloudDocumentsRoot()].compactMap { $0 }
}

/**
 * The path with `.` and `..` gone and every symbolic link followed, also where the item itself doesn't exist yet (a move's
 * target): its nearest existing folder is resolved and the rest appended. iOS's `/private/var` and `/var` come out alike.
 */
func canonical(_ url: URL) -> URL {
  let manager = FileManager.default
  var existing = url.standardizedFileURL
  var rest: [String] = []
  // `attributesOfItem` doesn't follow a link at the end, so a link counts as there and is resolved below.
  while existing.path != "/", (try? manager.attributesOfItem(atPath: existing.path)) == nil {
    rest.insert(existing.lastPathComponent, at: 0)
    existing = existing.deletingLastPathComponent()
  }
  var result = existing.resolvingSymlinksInPath()
  for component in rest { result.appendPathComponent(component) }
  return result
}

private func isInside(_ url: URL, _ root: URL) -> Bool {
  let path = url.path
  let base = root.path.hasSuffix("/") ? String(root.path.dropLast()) : root.path
  return path == base || path.hasPrefix(base + "/")
}

/**
 * A `file://` URI (what expo-file-system and the app's `AppFileSystem.uri` give) or an absolute path, when it lies inside one of
 * the allowed folders; nil otherwise. A URI with a host, a query or a fragment is refused: `#` or `?` in a name would otherwise
 * cut it short and name another file (JS encodes them as `%23`, `%3F`).
 */
func fileURL(_ location: String) -> URL? {
  let url: URL
  if location.hasPrefix("file://") {
    if let components = URLComponents(string: location) {
      guard components.scheme == "file", (components.host ?? "").isEmpty, components.query == nil, components.fragment == nil,
            components.path.hasPrefix("/") else { return nil }
      url = URL(fileURLWithPath: components.path)
    } else {
      // Not a valid URI (an unencoded space): read as the plain path it then is, unless it could hold a query or a fragment.
      let path = String(location.dropFirst("file://".count))
      guard path.hasPrefix("/"), !path.contains("?"), !path.contains("#") else { return nil }
      url = URL(fileURLWithPath: path)
    }
  } else if location.hasPrefix("/") {
    url = URL(fileURLWithPath: location)
  } else {
    return nil
  }
  // The resolved path is the one acted on: a link swapped in between the check and the operation then changes nothing.
  let resolved = canonical(url)
  return allowedRoots().contains { isInside(resolved, $0) } ? resolved : nil
}
