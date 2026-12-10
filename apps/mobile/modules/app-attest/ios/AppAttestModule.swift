import DeviceCheck
import ExpoModulesCore

/**
 * App Attest for linking the app to its AI connector (`docs/connector.md` › App Attest). JavaScript asks the server for a
 * challenge, hashes it with the upload secret it is about to send, and passes the 32-byte hash here; this module makes a new key in
 * the Secure Enclave and has Apple attest it over that hash. The server checks the attestation and makes one link from it.
 *
 * - `isSupported()`: false on the Simulator, on Macs and on devices without the Secure Enclave support.
 * - `attest(clientDataHash)`: a new key each time (a link needs one attestation, never an assertion), so nothing is kept between
 *   calls. Resolves to the key id (standard base64 of the key's SHA-256) and the attestation object (standard base64).
 * - Errors carry their kind only (`AttestUnsupported`, `AttestServerUnavailable`, `AttestFailed`), never data.
 */
public final class AppAttestModule: Module {
  public func definition() -> ModuleDefinition {
    Name("AppAttest")

    Function("isSupported") { () -> Bool in
      DCAppAttestService.shared.isSupported
    }

    AsyncFunction("attest") { (clientDataHash: Data) -> [String: String] in
      let service = DCAppAttestService.shared
      guard service.isSupported else { throw AttestUnsupportedException() }
      guard clientDataHash.count == 32 else { throw AttestFailedException("hash") }
      do {
        let keyId = try await service.generateKey()
        let object = try await service.attestKey(keyId, clientDataHash: clientDataHash)
        return ["keyId": keyId, "object": object.base64EncodedString()]
      } catch let error as DCError {
        switch error.code {
        case .featureUnsupported: throw AttestUnsupportedException()
        case .serverUnavailable: throw AttestServerUnavailableException()
        default: throw AttestFailedException("\(error.code.rawValue)")
        }
      } catch {
        throw AttestFailedException("other")
      }
    }
  }
}

final class AttestUnsupportedException: Exception {
  override var reason: String { "App Attest isn't available on this device" }
}

final class AttestServerUnavailableException: Exception {
  override var reason: String { "Apple's attestation server didn't answer; try again later" }
}

final class AttestFailedException: GenericException<String> {
  override var reason: String { "App Attest failed (\(param))" }
}
