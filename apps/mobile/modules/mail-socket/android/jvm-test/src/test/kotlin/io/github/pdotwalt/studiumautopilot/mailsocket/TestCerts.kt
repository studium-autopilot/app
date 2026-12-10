package io.github.pdotwalt.studiumautopilot.mailsocket

import java.io.File
import java.nio.file.Files
import java.security.KeyStore
import java.security.cert.CertificateFactory
import java.util.concurrent.TimeUnit
import javax.net.ssl.KeyManagerFactory
import javax.net.ssl.SSLContext
import javax.net.ssl.TrustManagerFactory
import javax.net.ssl.X509TrustManager

/**
 * Certificates made for this test run with the JDK's keytool, so no key is committed and the tests need nothing but a JDK:
 * a test CA (the stand-in for the system's store), a second CA that no store holds, and server certificates signed by them.
 */
object TestCerts {
  private const val PASSWORD = "test-only"
  private val dir: File by lazy {
    Files.createTempDirectory("mail-socket-certs").toFile().also { made ->
      Runtime.getRuntime().addShutdownHook(Thread { made.deleteRecursively() })
    }
  }

  /** A name only the wrong-host certificate carries, so a test can look for it in every error. */
  const val CANARY = "canary-7f3a9c"

  enum class Cert(val signer: String?, val dns: String) {
    IMAP("ca", "mailserv.uni-tuebingen.de"),
    SMTP("ca", "smtpserv.uni-tuebingen.de"),
    WILDCARD("ca", "*.uni-tuebingen.de"),
    WRONG_HOST("ca", "$CANARY.example.org"),
    SELF_SIGNED(null, "mailserv.uni-tuebingen.de"),
    OTHER_CA("otherca", "mailserv.uni-tuebingen.de"),
  }

  private val made = mutableMapOf<String, File>()

  @Synchronized
  private fun ca(name: String): File = made.getOrPut(name) {
    val store = File(dir, "$name.p12")
    keytool("-genkeypair", "-alias", name, "-keyalg", "EC", "-groupname", "secp256r1", "-dname", "CN=Test $name",
      "-ext", "bc:c", "-validity", "30", "-keystore", store.path, "-storepass", PASSWORD, "-storetype", "PKCS12")
    keytool("-exportcert", "-rfc", "-alias", name, "-keystore", store.path, "-storepass", PASSWORD,
      "-file", File(dir, "$name.pem").path)
    store
  }

  @Synchronized
  private fun server(cert: Cert): File = made.getOrPut(cert.name) {
    val store = File(dir, "${cert.name}.p12")
    keytool("-genkeypair", "-alias", "server", "-keyalg", "EC", "-groupname", "secp256r1", "-dname", "CN=${cert.dns}",
      "-ext", "SAN=dns:${cert.dns}", "-validity", "30", "-keystore", store.path, "-storepass", PASSWORD, "-storetype", "PKCS12")
    val signer = cert.signer ?: return@getOrPut store
    val caStore = ca(signer)
    val request = File(dir, "${cert.name}.csr")
    val signed = File(dir, "${cert.name}.pem")
    keytool("-certreq", "-alias", "server", "-keystore", store.path, "-storepass", PASSWORD, "-file", request.path)
    keytool("-gencert", "-rfc", "-alias", signer, "-keystore", caStore.path, "-storepass", PASSWORD, "-infile", request.path,
      "-outfile", signed.path, "-ext", "SAN=dns:${cert.dns}", "-validity", "30")
    keytool("-importcert", "-noprompt", "-alias", signer, "-file", File(dir, "$signer.pem").path, "-keystore", store.path,
      "-storepass", PASSWORD)
    keytool("-importcert", "-alias", "server", "-file", signed.path, "-keystore", store.path, "-storepass", PASSWORD)
    store
  }

  /** A server's TLS context presenting `cert` (with its CA in the chain). */
  fun serverContext(cert: Cert): SSLContext {
    val keys = KeyStore.getInstance("PKCS12").apply { server(cert).inputStream().use { load(it, PASSWORD.toCharArray()) } }
    // Only the server's key: the CA's entry in the same store is a trusted certificate, not a key.
    val factory = KeyManagerFactory.getInstance(KeyManagerFactory.getDefaultAlgorithm()).apply { init(keys, PASSWORD.toCharArray()) }
    return SSLContext.getInstance("TLS").apply { init(factory.keyManagers, null, null) }
  }

  /** The trust a test gives the module in place of the system's: the test CA only. */
  fun testCaTrust(): X509TrustManager {
    ca("ca")
    val certificate = File(dir, "ca.pem").inputStream().use { CertificateFactory.getInstance("X.509").generateCertificate(it) }
    val anchors = KeyStore.getInstance(KeyStore.getDefaultType()).apply {
      load(null, null)
      setCertificateEntry("ca", certificate)
    }
    val factory = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm()).apply { init(anchors) }
    return factory.trustManagers.filterIsInstance<X509TrustManager>().first()
  }

  private fun keytool(vararg args: String) {
    val keytool = File(System.getProperty("java.home"), "bin/keytool").path
    val process = ProcessBuilder(keytool, *args).redirectErrorStream(true).start()
    val output = process.inputStream.bufferedReader().readText()
    check(process.waitFor(60, TimeUnit.SECONDS) && process.exitValue() == 0) { "keytool ${args.first()}: $output" }
  }
}
