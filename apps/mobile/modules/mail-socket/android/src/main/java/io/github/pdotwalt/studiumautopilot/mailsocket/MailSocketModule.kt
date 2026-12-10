package io.github.pdotwalt.studiumautopilot.mailsocket

import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * The Android half of `MailSocket` (the iOS half: `ios/MailSocketModule.swift`): the same five functions with the same arguments,
 * results and error codes, so `src/native/mailSockets.ts` runs unchanged. The work is `MailSockets`' (the plain JVM core, tested
 * in `jvm-test`); this file only hands it to Expo.
 *
 * Every call runs on the IO pool (`MailCalls`), never on the one queue Expo runs all modules' plain async functions on: a read
 * waits up to its timeout, and a dial, a TLS handshake or a write the server doesn't take up as long, which would hold up every
 * other module's calls meanwhile.
 */
class MailSocketModule : Module() {
  private val calls = MailCalls(MailSockets())

  override fun definition() = ModuleDefinition {
    Name("MailSocket")

    AsyncFunction("open") Coroutine { server: String -> calls.open(server) }

    AsyncFunction("startTls") Coroutine { id: Int -> calls.startTls(id) }

    AsyncFunction("write") Coroutine { id: Int, data: ByteArray, timeoutMs: Double -> calls.write(id, data, timeoutMs) }

    /** The next bytes as a Uint8Array, or null once the server closed the connection. */
    AsyncFunction("read") Coroutine { id: Int, timeoutMs: Double -> calls.read(id, timeoutMs) }

    AsyncFunction("close") Coroutine { id: Int -> calls.close(id) }

    OnDestroy { calls.closeAll() }
  }
}

/**
 * The module's calls as suspending functions on `pool`, each failure as the iOS module's code. Outside the module class so a test
 * can run them on a stand-in for Expo's queue (`QueueTest`).
 */
internal class MailCalls(
  private val sockets: MailSockets,
  private val pool: CoroutineDispatcher = Dispatchers.IO,
) {
  suspend fun open(server: String): Int = off { sockets.open(server) }

  suspend fun startTls(id: Int) = off { sockets.startTls(id) }

  suspend fun write(id: Int, data: ByteArray, timeoutMs: Double) = off { sockets.write(id, data, timeoutMs) }

  suspend fun read(id: Int, timeoutMs: Double): ByteArray? = off { sockets.read(id, timeoutMs) }

  suspend fun close(id: Int) = off { sockets.close(id) }

  /** Closing ends any call still blocked on a socket. */
  fun closeAll() = sockets.closeAll()

  private suspend fun <T> off(call: () -> T): T = withContext(pool) {
    try {
      call()
    } catch (error: MailException) {
      throw MailCodedException(error)
    }
  }
}

/**
 * A `MailException` as JavaScript sees it: the iOS module's code (`ERR_MAIL_TIMEOUT`, …) and reason, without a cause, since the
 * system's exception can carry what the server sent.
 */
internal class MailCodedException(error: MailException) : CodedException(error.code, error.message, null)
