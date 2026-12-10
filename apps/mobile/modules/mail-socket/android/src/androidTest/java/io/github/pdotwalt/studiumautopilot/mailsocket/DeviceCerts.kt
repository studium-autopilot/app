package io.github.pdotwalt.studiumautopilot.mailsocket

import java.math.BigInteger
import java.security.KeyPair
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.PrivateKey
import java.security.cert.X509Certificate
import java.security.spec.ECGenParameterSpec
import java.util.Base64
import java.util.Date
import java.util.concurrent.atomic.AtomicLong
import javax.net.ssl.KeyManagerFactory
import javax.net.ssl.SSLContext
import javax.net.ssl.TrustManagerFactory
import javax.net.ssl.X509TrustManager
import org.bouncycastle.asn1.x500.X500Name
import org.bouncycastle.asn1.x509.BasicConstraints
import org.bouncycastle.asn1.x509.Extension
import org.bouncycastle.asn1.x509.GeneralName
import org.bouncycastle.asn1.x509.GeneralNames
import org.bouncycastle.cert.jcajce.JcaX509CertificateConverter
import org.bouncycastle.cert.jcajce.JcaX509v3CertificateBuilder
import org.bouncycastle.operator.jcajce.JcaContentSignerBuilder

/**
 * Certificates made on the device for each run (no key is committed), with the platform's own key generator and signature: a CA
 * and server certificates it signs, or that sign themselves. The device's counterpart of jvm-test's `TestCerts`.
 */
object DeviceCerts {
  /** A name only the wrong-host certificate carries. */
  const val CANARY = "canary-7f3a9c.example.org"
  private const val DAY_MS = 86_400_000L
  private val serial = AtomicLong(System.currentTimeMillis())

  class Issued(val keys: KeyPair, val chain: List<X509Certificate>) {
    val certificate: X509Certificate get() = chain.first()
  }

  fun ca(name: String = "Test CA"): Issued {
    val keys = keyPair()
    return Issued(keys, listOf(certificate(X500Name("CN=$name"), keys, X500Name("CN=$name"), keys.private, ca = true, dns = null)))
  }

  /** A server certificate for `dns`, signed by `issuer`, or by its own key when `issuer` is null. */
  fun server(dns: String, issuer: Issued?): Issued {
    val keys = keyPair()
    val subject = X500Name("CN=$dns")
    if (issuer == null) return Issued(keys, listOf(certificate(subject, keys, subject, keys.private, ca = false, dns = dns)))
    val issuerName = X500Name.getInstance(issuer.certificate.subjectX500Principal.encoded)
    val leaf = certificate(issuerName, keys, subject, issuer.keys.private, ca = false, dns = dns)
    return Issued(keys, listOf(leaf) + issuer.chain)
  }

  /** A TLS server context presenting `issued` with its chain. */
  fun serverContext(issued: Issued): SSLContext {
    val password = "test-only".toCharArray()
    val store = KeyStore.getInstance(KeyStore.getDefaultType()).apply {
      load(null, null)
      setKeyEntry("server", issued.keys.private, password, issued.chain.toTypedArray())
    }
    val keys = KeyManagerFactory.getInstance(KeyManagerFactory.getDefaultAlgorithm()).apply { init(store, password) }
    return SSLContext.getInstance("TLS").apply { init(keys.keyManagers, null, null) }
  }

  /** A trust manager anchored on `ca` alone: the stand-in for a public CA the system's store would hold. */
  fun trusting(ca: Issued): X509TrustManager {
    val anchors = KeyStore.getInstance(KeyStore.getDefaultType()).apply {
      load(null, null)
      setCertificateEntry("ca", ca.certificate)
    }
    val factory = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm()).apply { init(anchors) }
    return factory.trustManagers.filterIsInstance<X509TrustManager>().first()
  }

  fun pem(certificate: X509Certificate): String =
    "-----BEGIN CERTIFICATE-----\n" + Base64.getMimeEncoder(64, "\n".toByteArray()).encodeToString(certificate.encoded) +
      "\n-----END CERTIFICATE-----\n"

  private fun keyPair(): KeyPair = KeyPairGenerator.getInstance("EC").apply { initialize(ECGenParameterSpec("secp256r1")) }
    .generateKeyPair()

  private fun certificate(
    issuer: X500Name,
    keys: KeyPair,
    subject: X500Name,
    signer: PrivateKey,
    ca: Boolean,
    dns: String?,
  ): X509Certificate {
    val now = System.currentTimeMillis()
    val builder = JcaX509v3CertificateBuilder(
      issuer, BigInteger.valueOf(serial.incrementAndGet()), Date(now - DAY_MS), Date(now + 30 * DAY_MS), subject, keys.public,
    )
    builder.addExtension(Extension.basicConstraints, true, BasicConstraints(ca))
    if (dns != null) builder.addExtension(Extension.subjectAlternativeName, false, GeneralNames(GeneralName(GeneralName.dNSName, dns)))
    val holder = builder.build(JcaContentSignerBuilder("SHA256withECDSA").build(signer))
    return JcaX509CertificateConverter().getCertificate(holder)
  }
}
