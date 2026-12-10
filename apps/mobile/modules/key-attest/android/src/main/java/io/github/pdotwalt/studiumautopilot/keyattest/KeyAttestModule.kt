package io.github.pdotwalt.studiumautopilot.keyattest

import android.content.pm.PackageManager
import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.spec.ECGenParameterSpec
import java.util.UUID
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * Android's hardware key attestation (docs/connector.md › Android key). JavaScript passes SHA-256 of the gate's client data (a
 * link's or a relay space's); this module makes a fresh EC P-256 key in the AndroidKeyStore with that hash as its attestation
 * challenge, in StrongBox where the phone has one and in the TEE otherwise, returns the key's certificate chain as
 * `KeyStore.getCertificateChain` gives it (leaf first, each certificate standard base64 DER without line breaks) and deletes the
 * key: the server checks the chain once and the key signs nothing. The server, not this module, decides whether the chain is from
 * secure hardware: an emulator's software-rooted chain goes out like any other and is refused there.
 *
 * Errors carry their kind only (`ERR_KEY_ATTEST_UNSUPPORTED`: the keystore made no attested key or gave no attestation chain;
 * `ERR_KEY_ATTEST_FAILED`: anything else),
 * never data. The work runs on the IO pool: StrongBox takes seconds, and Expo runs every module's plain async function on one queue.
 */
class KeyAttestModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("KeyAttest")

    AsyncFunction("attest") Coroutine { challenge: ByteArray ->
      val strongBox = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P &&
        appContext.reactContext?.packageManager?.hasSystemFeature(PackageManager.FEATURE_STRONGBOX_KEYSTORE) == true
      withContext(Dispatchers.IO) { KeyAttestation.chain(challenge, strongBox) }
    }
  }
}

internal object KeyAttestation {
  private const val STORE = "AndroidKeyStore"

  /** The keys are named apart, so two calls at once never meet, and every name is deleted before the call returns. */
  private const val ALIAS = "studium-autopilot.key-attest."

  fun chain(challenge: ByteArray, strongBox: Boolean): List<String> {
    if (challenge.size != 32) throw KeyAttestFailedException("hash")
    val alias = ALIAS + UUID.randomUUID()
    val store = KeyStore.getInstance(STORE).apply { load(null) }
    try {
      try {
        generate(alias, challenge, strongBox)
      } catch (error: Exception) {
        // StrongBox listed but unavailable or busy: the TEE attests as well, and the server takes either. A keystore that can't
        // make an attested key in either (attestation keys never provisioned, or wiped on an unlocked phone) has no attestation:
        // unsupported, so the link and the space go on through `open`.
        if (!strongBox || runCatching { generate(alias, challenge, false) }.isFailure) throw KeyAttestUnsupportedException()
      }
      val chain = store.getCertificateChain(alias)
      // Without an attestation the keystore returns the key's own self-signed certificate alone.
      if (chain == null || chain.size < 2) throw KeyAttestUnsupportedException()
      return chain.map { Base64.encodeToString(it.encoded, Base64.NO_WRAP) }
    } catch (error: CodedException) {
      throw error
    } catch (error: Exception) {
      throw KeyAttestFailedException(error.javaClass.simpleName)
    } finally {
      runCatching { store.deleteEntry(alias) }
    }
  }

  private fun generate(alias: String, challenge: ByteArray, strongBox: Boolean) {
    val spec = KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_SIGN)
      .setAlgorithmParameterSpec(ECGenParameterSpec("secp256r1"))
      .setDigests(KeyProperties.DIGEST_SHA256)
      .setAttestationChallenge(challenge)
      .apply { if (strongBox && Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) setIsStrongBoxBacked(true) }
      .build()
    KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, STORE).apply { initialize(spec) }.generateKeyPair()
  }
}

internal class KeyAttestUnsupportedException : CodedException("ERR_KEY_ATTEST_UNSUPPORTED", "This device's keystore gives no key attestation", null)

internal class KeyAttestFailedException(kind: String) : CodedException("ERR_KEY_ATTEST_FAILED", "Key attestation failed ($kind)", null)
