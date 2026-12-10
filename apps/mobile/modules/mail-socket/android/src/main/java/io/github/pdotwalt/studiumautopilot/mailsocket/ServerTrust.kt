package io.github.pdotwalt.studiumautopilot.mailsocket

import java.net.Socket
import java.security.KeyStore
import java.security.cert.CertificateException
import java.security.cert.X509Certificate
import java.util.Locale
import javax.net.ssl.SSLEngine
import javax.net.ssl.TrustManagerFactory
import javax.net.ssl.X509ExtendedTrustManager
import javax.net.ssl.X509TrustManager

/** The system's trust manager: on Android the system CAs as the Network Security Config allows them, never a CA of ours. */
internal object SystemTrust {
  val manager: X509TrustManager by lazy {
    val factory = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm())
    factory.init(null as KeyStore?)
    factory.trustManagers.filterIsInstance<X509TrustManager>().first()
  }
}

/**
 * The certificate check of one connection, inside the TLS handshake: the system's trust evaluation, then the fixed host name.
 * Android's `SSLSocket` checks no host name by itself (developer.android.com/privacy-and-security/security-ssl), so this does,
 * in code that runs alike on the JVM and on Android; a certificate that fails ends the handshake before a byte of the
 * connection goes either way. `failed` tells a certificate failure from other ones, as iOS's `ServerTrust` does.
 */
internal class ServerTrust(private val host: String, private val system: X509TrustManager) : X509ExtendedTrustManager() {
  @Volatile
  var failed = false
    private set

  override fun checkServerTrusted(chain: Array<X509Certificate>, authType: String, socket: Socket?) = checked(chain) {
    (system as? X509ExtendedTrustManager)?.checkServerTrusted(chain, authType, socket) ?: system.checkServerTrusted(chain, authType)
  }

  override fun checkServerTrusted(chain: Array<X509Certificate>, authType: String, engine: SSLEngine?) = checked(chain) {
    (system as? X509ExtendedTrustManager)?.checkServerTrusted(chain, authType, engine) ?: system.checkServerTrusted(chain, authType)
  }

  override fun checkServerTrusted(chain: Array<X509Certificate>, authType: String) =
    checked(chain) { system.checkServerTrusted(chain, authType) }

  private fun checked(chain: Array<X509Certificate>, systemCheck: () -> Unit) {
    try {
      systemCheck()
      if (chain.isEmpty() || !HostName.matches(chain[0], host)) throw CertificateException("host name")
    } catch (error: Exception) {
      failed = true
      throw error
    }
  }

  override fun checkClientTrusted(chain: Array<X509Certificate>, authType: String, socket: Socket?) = refuseClient()

  override fun checkClientTrusted(chain: Array<X509Certificate>, authType: String, engine: SSLEngine?) = refuseClient()

  override fun checkClientTrusted(chain: Array<X509Certificate>, authType: String) = refuseClient()

  private fun refuseClient(): Nothing = throw CertificateException("client")

  override fun getAcceptedIssuers(): Array<X509Certificate> = system.acceptedIssuers
}

/**
 * RFC 6125 matching of a fixed DNS host name against a certificate's DNS names (subjectAltName only; the common name is ignored,
 * as browsers and Android's verifier do). A wildcard stands for exactly one whole left-most label and needs two labels after it.
 */
internal object HostName {
  private const val DNS_NAME = 2

  fun matches(certificate: X509Certificate, host: String): Boolean {
    val names = certificate.subjectAlternativeNames ?: return false
    return names.any { entry ->
      val name = entry.getOrNull(1) as? String
      entry.getOrNull(0) == DNS_NAME && name != null && nameMatches(name, host)
    }
  }

  fun nameMatches(pattern: String, host: String): Boolean {
    val name = normalized(pattern)
    val target = normalized(host)
    if (name.isEmpty() || target.isEmpty()) return false
    if (!name.startsWith("*.")) return !name.contains('*') && name == target
    val suffix = name.substring(1)
    if (suffix.contains('*') || suffix.count { it == '.' } < 2) return false
    if (!target.endsWith(suffix)) return false
    val label = target.substring(0, target.length - suffix.length)
    return label.isNotEmpty() && !label.contains('.')
  }

  private fun normalized(name: String) = name.lowercase(Locale.ROOT).removeSuffix(".")
}
