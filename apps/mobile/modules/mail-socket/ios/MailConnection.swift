import Foundation
import os

/// The two mail servers of the University of Tübingen, the only places this module connects to. JavaScript names a server by
/// its role ("imap", "smtp"), never by host, so a bug or a hostile mail can't open a connection anywhere else.
enum MailServer: String {
  case imap
  case smtp

  /// IMAP is TLS from the first byte; SMTP starts in plain text and must be upgraded with STARTTLS before it authenticates.
  var endpoint: (host: String, port: Int, tlsFromStart: Bool) {
    switch self {
    case .imap: return ("mailserv.uni-tuebingen.de", 993, true)
    case .smtp: return ("smtpserv.uni-tuebingen.de", 587, false)
    }
  }
}

enum MailConnectionError: Error {
  case timeout
  case closed
  case network(String)
  case tlsTwice
  /// The server's certificate isn't valid for its host name; nothing was read or written over that connection.
  case certificate
}

/// Checks the server's certificate for the fixed host name and ends the handshake at once when it doesn't fit. Without it a bad
/// certificate only surfaced as a timeout. A certificate that passes goes on to the system's own handling, so this can only make
/// the check stricter, never looser. The session's delegate queue calls it while a read or write maps its error on another
/// thread: `failed` is behind a lock.
private final class ServerTrust: NSObject, URLSessionTaskDelegate, @unchecked Sendable {
  let host: String
  private let failedFlag = OSAllocatedUnfairLock(initialState: false)

  var failed: Bool { failedFlag.withLock { $0 } }

  init(host: String) {
    self.host = host
  }

  func urlSession(
    _ session: URLSession,
    task: URLSessionTask,
    didReceive challenge: URLAuthenticationChallenge,
    completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void
  ) {
    guard challenge.protectionSpace.authenticationMethod == NSURLAuthenticationMethodServerTrust,
          let trust = challenge.protectionSpace.serverTrust else {
      completionHandler(.performDefaultHandling, nil)
      return
    }
    SecTrustSetPolicies(trust, SecPolicyCreateSSL(true, host as CFString))
    var error: CFError?
    if SecTrustEvaluateWithError(trust, &error) {
      completionHandler(.performDefaultHandling, nil)
    } else {
      failedFlag.withLock { $0 = true }
      completionHandler(.cancelAuthenticationChallenge, nil)
    }
  }
}

/// What may go to the SMTP server before STARTTLS: whole CRLF-ended lines of EHLO or HELO with one printable word, STARTTLS,
/// NOOP, RSET and QUIT, as Android's `PlainSmtp` and the Windows app's write guard. `packages/uni`'s SMTP code sends only EHLO and
/// STARTTLS there, and QUIT when it gives up; anything else (AUTH, a password) never leaves unencrypted, whatever JavaScript does.
enum PlainSmtp {
  private static let bare: Set<String> = ["STARTTLS", "NOOP", "RSET", "QUIT"]

  static func allows(_ data: Data) -> Bool {
    // Latin-1 maps every byte to one character, so no byte is lost or merged before the check.
    guard let text = String(data: data, encoding: .isoLatin1), text.hasSuffix("\r\n") else { return false }
    // "\r\n" is one Character in Swift: dropping one drops the line end and nothing else.
    return String(text.dropLast()).components(separatedBy: "\r\n").allSatisfy(allowsLine)
  }

  private static func allowsLine(_ line: String) -> Bool {
    if bare.contains(line) { return true }
    guard line.hasPrefix("EHLO ") || line.hasPrefix("HELO ") else { return false }
    let word = line.unicodeScalars.dropFirst(5)
    return (1...255).contains(word.count) && word.allSatisfy { (0x21...0x7E).contains($0.value) }
  }
}

/// One TCP connection to a mail server over `URLSessionStreamTask`, the system's socket API that can switch an open connection
/// to TLS (STARTTLS). TLS uses the system's trust evaluation for the server's host name (`ServerTrust` checks it first and fails
/// fast), so a certificate that isn't valid for `mailserv`/`smtpserv` ends the connection before a byte goes either way.
///
/// JavaScript's calls arrive on Expo's queues and the watchdog fires on a global one, so the connection's flags are behind a lock.
final class MailConnection: @unchecked Sendable {
  let server: MailServer
  private let session: URLSession
  private let task: URLSessionStreamTask
  private let trust: ServerTrust
  private let state = OSAllocatedUnfairLock(initialState: Flags())

  private struct Flags {
    var secure = false
    var timedOut = false
    var closed = false
  }

  /// The longest wait a call may ask for; a NaN, an infinity or a value below 1 ms counts as 1 ms (`Int(_:)` traps on them).
  private static let maxTimeoutMs = 600_000.0

  init(server: MailServer) {
    self.server = server
    let config = URLSessionConfiguration.ephemeral
    config.waitsForConnectivity = false
    config.timeoutIntervalForRequest = 60
    config.urlCache = nil
    config.httpCookieStorage = nil
    config.tlsMinimumSupportedProtocolVersion = .TLSv12
    let endpoint = server.endpoint
    trust = ServerTrust(host: endpoint.host)
    session = URLSession(configuration: config, delegate: trust, delegateQueue: nil)
    task = session.streamTask(withHostName: endpoint.host, port: endpoint.port)
    task.resume()
    if endpoint.tlsFromStart {
      task.startSecureConnection()
      state.withLock { $0.secure = true }
    }
  }

  /// SMTP's STARTTLS, after the server's "220 Ready to start TLS". Once per connection, and only on the SMTP server. Plain-text
  /// bytes the server slipped in after its "220" never come out as TLS data: the TLS layer reads them as handshake records and
  /// the handshake fails (measured on 11.11.2026 with a fake server that appends a line; the JavaScript reader also refuses to
  /// upgrade while it holds unread bytes).
  func startTls() throws {
    let refusal = state.withLock { (flags: inout Flags) -> MailConnectionError? in
      if flags.closed { return .closed }
      if server != .smtp || flags.secure { return .tlsTwice }
      flags.secure = true
      return nil
    }
    if let refusal { throw refusal }
    task.startSecureConnection()
  }

  /// Writes all of `data`. Before STARTTLS only `PlainSmtp`'s commands go; anything else closes the connection unsent.
  func write(_ data: Data, timeoutMs: Double) async throws {
    let flags = state.withLock { $0 }
    if flags.closed { throw MailConnectionError.closed }
    if !flags.secure && !PlainSmtp.allows(data) {
      close()
      throw MailConnectionError.tlsTwice
    }
    let ms = Self.clamped(timeoutMs)
    try await watched(ms) { try await self.task.write(data, timeout: ms / 1000) }
  }

  /// The next bytes (1 to 64 KB) as they arrive; nil once the server closed the connection.
  func read(timeoutMs: Double) async throws -> Data? {
    if state.withLock({ $0.closed }) { throw MailConnectionError.closed }
    let ms = Self.clamped(timeoutMs)
    let (data, atEOF) = try await watched(ms) {
      try await self.task.readData(ofMinLength: 1, maxLength: 65_536, timeout: ms / 1000)
    }
    if let data, !data.isEmpty { return data }
    if atEOF { return nil }
    throw MailConnectionError.closed
  }

  private static func clamped(_ timeoutMs: Double) -> Double {
    timeoutMs.isFinite ? min(max(timeoutMs, 1), maxTimeoutMs) : 1
  }

  /// The stream task's own timeout doesn't fire while a TLS handshake waits on a peer that won't finish it: such a read hung for
  /// good (measured on 11.11.2026). A second after the timeout this cancels the connection, which ends the read or write.
  private func watched<T>(_ ms: Double, _ work: @escaping () async throws -> T) async throws -> T {
    let watchdog = DispatchWorkItem { [weak self] in
      self?.state.withLock { $0.timedOut = true }
      self?.task.cancel()
    }
    DispatchQueue.global().asyncAfter(deadline: .now() + .milliseconds(Int(ms) + 1000), execute: watchdog)
    defer { watchdog.cancel() }
    do {
      return try await work()
    } catch {
      throw mapped(error)
    }
  }

  func close() {
    let first = state.withLock { flags -> Bool in
      defer { flags.closed = true }
      return !flags.closed
    }
    guard first else { return }
    task.closeWrite()
    task.closeRead()
    task.cancel()
    session.invalidateAndCancel()
  }

  /// Only the kind survives: the domain and code of a system error, never anything the connection carried. A certificate that
  /// failed ends the connection: nothing may go over it afterwards, not even a retry of the call.
  private func mapped(_ error: Error) -> MailConnectionError {
    if trust.failed {
      close()
      return .certificate
    }
    let flags = state.withLock { $0 }
    if flags.timedOut { return .timeout }
    if flags.closed { return .closed }
    let ns = error as NSError
    if ns.domain == NSURLErrorDomain && ns.code == NSURLErrorTimedOut { return .timeout }
    if ns.domain == NSPOSIXErrorDomain && ns.code == Int(ETIMEDOUT) { return .timeout }
    return .network("\(ns.domain) \(ns.code)")
  }
}
