import ExpoModulesCore

/**
 * Byte streams to the university's mail servers for the Postfach (`docs/mail.md`). JavaScript speaks IMAP and SMTP itself
 * (`packages/uni/src/mail`); this module only connects, upgrades SMTP to TLS, and moves bytes.
 *
 * - `open("imap" | "smtp")` connects to `mailserv.uni-tuebingen.de:993` (TLS from the first byte) or
 *   `smtpserv.uni-tuebingen.de:587` (plain until `startTls`). There is no way to name another host or port.
 * - TLS is the system's, with its trust evaluation for that host name; a certificate that doesn't fit never yields a byte.
 * - Errors carry their kind only (`MailTimeout`, `MailClosed`, `MailCertificate`, `MailNetwork`), never data of the connection.
 */
public final class MailSocketModule: Module {
  private let connections = Connections()

  public func definition() -> ModuleDefinition {
    Name("MailSocket")

    AsyncFunction("open") { (server: String) -> Int in
      guard let server = MailServer(rawValue: server) else { throw MailUnknownServerException() }
      return await self.connections.add(MailConnection(server: server))
    }

    AsyncFunction("startTls") { (id: Int) in
      do {
        try await self.connections.get(id).startTls()
      } catch let error as MailConnectionError {
        throw Self.exception(error)
      }
    }

    AsyncFunction("write") { (id: Int, data: Data, timeoutMs: Double) in
      do {
        try await self.connections.get(id).write(data, timeoutMs: timeoutMs)
      } catch let error as MailConnectionError {
        throw Self.exception(error)
      }
    }

    /// The next bytes, or null once the server closed the connection.
    AsyncFunction("read") { (id: Int, timeoutMs: Double) -> Data? in
      do {
        return try await self.connections.get(id).read(timeoutMs: timeoutMs)
      } catch let error as MailConnectionError {
        throw Self.exception(error)
      }
    }

    AsyncFunction("close") { (id: Int) in
      await self.connections.remove(id)?.close()
    }

    OnDestroy {
      Task { await self.connections.closeAll() }
    }
  }

  private static func exception(_ error: MailConnectionError) -> Exception {
    switch error {
    case .timeout: return MailTimeoutException()
    case .closed: return MailClosedException()
    case .tlsTwice: return MailTlsException()
    case .network(let kind): return MailNetworkException(kind)
    case .certificate: return MailCertificateException()
    }
  }
}

/// Open connections by number; JavaScript holds only the number.
private actor Connections {
  private var next = 1
  private var open: [Int: MailConnection] = [:]

  func add(_ connection: MailConnection) -> Int {
    let id = next
    next += 1
    open[id] = connection
    return id
  }

  func get(_ id: Int) throws -> MailConnection {
    guard let connection = open[id] else { throw MailConnectionError.closed }
    return connection
  }

  func remove(_ id: Int) -> MailConnection? {
    open.removeValue(forKey: id)
  }

  func closeAll() {
    for connection in open.values { connection.close() }
    open.removeAll()
  }
}

final class MailUnknownServerException: Exception {
  override var reason: String { "Only the university's IMAP and SMTP servers" }
}

final class MailTimeoutException: Exception {
  override var reason: String { "No answer from the mail server in time" }
}

final class MailClosedException: Exception {
  override var reason: String { "The mail connection is closed" }
}

final class MailTlsException: Exception {
  override var reason: String { "TLS is already on, or this server has no STARTTLS" }
}

final class MailCertificateException: Exception {
  override var reason: String { "The mail server's certificate isn't valid for its host" }
}

final class MailNetworkException: GenericException<String> {
  override var reason: String { "The mail connection failed (\(param))" }
}
