import CryptoKit
import Foundation

/**
 * The app's folder in iCloud Drive: "iCloud Drive › Studium Autopilot" in the Files app and on a Mac (`NSUbiquitousContainers` in
 * app.config.ts). The container's Documents folder is the part the student sees.
 */

/**
 * The folder's file URL and a key for the iCloud account, or nil while nobody is signed in to iCloud or iCloud Drive is off for
 * the app. Apple asks not to call this on the main thread: the first call may take a while.
 */
func iCloudDocuments() -> [String: String]? {
  let manager = FileManager.default
  guard let token = manager.ubiquityIdentityToken,
        let container = manager.url(forUbiquityContainerIdentifier: nil) else {
    rememberICloudDocuments(nil)
    return nil
  }
  let documents = container.appendingPathComponent("Documents", isDirectory: true)
  do {
    try manager.createDirectory(at: documents, withIntermediateDirectories: true)
  } catch {
    return nil
  }
  rememberICloudDocuments(documents)
  return ["uri": documents.absoluteString, "account": accountKey(token)]
}

/** A hash of the account's identity token: another account gives another key, and the token itself stays on the device. */
func accountKey(_ token: NSCoding & NSCopying & NSObjectProtocol) -> String {
  guard let data = try? NSKeyedArchiver.archivedData(withRootObject: token, requiringSecureCoding: false) else { return "" }
  return SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
}

/**
 * Waits until iCloud has listed the folder (the first gathering of a metadata query), so files another device put there are seen
 * before the app moves or downloads anything; `done(false)` after `timeout`.
 */
func waitForICloudListing(timeout: TimeInterval, done: @escaping (Bool) -> Void) {
  DispatchQueue.main.async {
    let query = NSMetadataQuery()
    query.searchScopes = [NSMetadataQueryUbiquitousDocumentsScope]
    query.predicate = NSPredicate(format: "%K LIKE '*'", NSMetadataItemFSNameKey)
    var observer: NSObjectProtocol?
    var finished = false
    let finish = { (gathered: Bool) in
      guard !finished else { return }
      finished = true
      query.stop()
      if let observer { NotificationCenter.default.removeObserver(observer) }
      done(gathered)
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

/** "quota" when iCloud refused to upload a file under `root` because the student's iCloud storage is full. */
func uploadProblem(_ root: URL) -> String? {
  let keys: [URLResourceKey] = [.ubiquitousItemUploadingErrorKey]
  guard let walker = FileManager.default.enumerator(at: root, includingPropertiesForKeys: keys, options: [.skipsHiddenFiles]) else {
    return nil
  }
  for case let url as URL in walker {
    guard let error = (try? url.resourceValues(forKeys: Set(keys)))?.ubiquitousItemUploadingError else { continue }
    if error.domain == NSCocoaErrorDomain, error.code == CocoaError.Code.ubiquitousFileNotUploadedDueToQuota.rawValue {
      return "quota"
    }
  }
  return nil
}
