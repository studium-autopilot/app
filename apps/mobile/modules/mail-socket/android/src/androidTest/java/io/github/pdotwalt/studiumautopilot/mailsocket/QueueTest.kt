package io.github.pdotwalt.studiumautopilot.mailsocket

import androidx.test.ext.junit.runners.AndroidJUnit4
import expo.modules.kotlin.functions.SuspendFunctionComponent
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.Socket
import java.util.concurrent.Executors
import kotlinx.coroutines.async
import kotlinx.coroutines.asCoroutineDispatcher
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withContext
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

/**
 * F-6: Expo runs every plain async function of every module on one thread (`AppContext.modulesQueue`, a HandlerThread), and a
 * `Coroutine` starts there too. The module's calls leave that thread at once (`MailCalls` on the IO pool), so a dial, a TLS
 * handshake, a read or a write that waits on the server holds up no other module's call. A single thread stands in for Expo's.
 */
@RunWith(AndroidJUnit4::class)
class QueueTest {
  private val queueThread = Executors.newSingleThreadExecutor { Thread(it, QUEUE) }
  private val queue = queueThread.asCoroutineDispatcher()

  @After
  fun stop() = queueThread.shutdownNow().let { }

  @Test
  fun everyFunctionOfTheModuleIsACoroutineAndThereAreNoOthers() {
    val definition = MailSocketModule().definition()
    assertEquals("MailSocket", definition.name)
    // Expo adds `startObserving` and `stopObserving` to every module for event listeners; the module has no events, so
    // JavaScript never calls them.
    val ours = definition.asyncFunctions - setOf("startObserving", "stopObserving")
    assertEquals(setOf("open", "startTls", "write", "read", "close"), ours.keys)
    assertTrue(definition.syncFunctions.isEmpty())
    assertTrue(definition.eventsDefinition == null || definition.eventsDefinition!!.names.isEmpty())
    for ((name, function) in ours) assertTrue(name, function is SuspendFunctionComponent)
  }

  @Test
  fun aDialAHandshakeAReadAndAWriteThatWaitOnTheServerLeaveTheQueueFree() = runBlocking {
    val ca = DeviceCerts.ca()
    val stallingContext = DeviceCerts.serverContext(DeviceCerts.server(MailServer.IMAP.host, ca))
    LocalServer.silent().use { imap ->
      LocalServer.silent().use { smtp ->
        val ports = mapOf(MailServer.IMAP.host to imap.port, MailServer.SMTP.host to smtp.port)
        val ioThreads = mutableListOf<String>()
        // A dial that waits 3 s, as a slow name lookup does; the others dial at once.
        var slow = true
        val dialer = Dialer { host, _, timeoutMs ->
          synchronized(ioThreads) { ioThreads += Thread.currentThread().name }
          if (host == MailServer.IMAP.host && synchronized(ioThreads) { slow.also { slow = false } }) Thread.sleep(3_000)
          Socket().apply { connect(InetSocketAddress(InetAddress.getLoopbackAddress(), ports.getValue(host)), timeoutMs) }
        }
        val calls = MailCalls(MailSockets(dialer) { SystemTrust.manager })
        val ids = withContext(queue) { listOf(calls.open("imap"), calls.open("imap"), calls.open("smtp")) }
        // The write's server takes the handshake, greets, then reads nothing.
        val stalling = LocalServer.stalling(stallingContext)
        val (writer, writerDialer) = localCalls(imap = stalling, trust = DeviceCerts.trusting(ca))
        val writeId = withContext(queue) { writer.open("imap").also { writer.read(it, 15_000.0) } }
        // Made here, not on the queue: filling 32 MB takes the emulator a few hundred ms.
        val payload = ByteArray(32 shl 20) { 'x'.code.toByte() }
        val started = System.nanoTime()
        val waiting = listOf(
          // Dial: the first IMAP connection's dial sleeps; then its handshake waits on the silent server.
          async(queue) { code { calls.read(ids[0], 3_000.0) } },
          // TLS handshake: IMAP's starts with the first byte, and the silent server never answers it.
          async(queue) { code { calls.write(ids[1], "a1 NOOP\r\n".latin1(), 3_000.0) } },
          // Read: SMTP's greeting never comes.
          async(queue) { code { calls.read(ids[2], 3_000.0) } },
          // Write: 32 MB into a server that reads nothing fill the buffers; the watchdog ends it.
          async(queue) { code { writer.write(writeId, payload, 3_000.0) } },
        )
        delay(300)
        val asked = System.nanoTime()
        val answered = withContext(queue) { System.nanoTime() }
        val queueWaitMs = (answered - asked) / 1_000_000
        val codes = waiting.awaitAll()
        val tookMs = (System.nanoTime() - started) / 1_000_000
        android.util.Log.i("MailQueueTest", "another call on the queue waited $queueWaitMs ms while the mail calls took $tookMs ms: $codes")
        assertTrue("another call waited $queueWaitMs ms", queueWaitMs < 200)
        assertEquals(listOf("ERR_MAIL_TIMEOUT", "ERR_MAIL_TIMEOUT", "ERR_MAIL_TIMEOUT", "ERR_MAIL_TIMEOUT"), codes)
        assertTrue("the mail calls waited on the server ($tookMs ms)", tookMs >= 2_900)
        assertFalse("no dial ran on the queue: $ioThreads", (ioThreads + writerDialer.threads).any { it == QUEUE })
        stalling.close()
      }
    }
  }

  @Test
  fun theControlABlockingCallOnTheQueueHoldsItUp() = runBlocking {
    // Without `MailCalls`, the same read runs on the queue itself and another call waits for it: what the test above rules out.
    LocalServer.silent().use { smtp ->
      val sockets = MailSockets(LocalDialer(mapOf(MailServer.SMTP.host to smtp.port)).dialer) { SystemTrust.manager }
      val id = sockets.open("smtp")
      launch(queue) { runCatching { sockets.read(id, 2_000.0) } }
      delay(300)
      val asked = System.nanoTime()
      withContext(queue) { }
      val queueWaitMs = (System.nanoTime() - asked) / 1_000_000
      android.util.Log.i("MailQueueTest", "control: another call on the queue waited $queueWaitMs ms behind a blocking read")
      assertTrue("waited $queueWaitMs ms", queueWaitMs >= 1_500)
    }
  }

  private suspend fun code(call: suspend () -> Unit): String? = try {
    call()
    null
  } catch (error: MailCodedException) {
    error.code
  }

  private companion object {
    const val QUEUE = "expo-queue-stand-in"
  }
}
