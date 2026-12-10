package io.github.pdotwalt.studiumautopilot.mailsocket

import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.io.OutputStream
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.util.Collections
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.atomic.AtomicInteger
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLSocket
import javax.net.ssl.X509TrustManager
import kotlin.concurrent.thread

private val LOOPBACK: InetAddress = InetAddress.getLoopbackAddress()

/** A local server that runs `serve` for each connection on its own thread. */
open class FakeServer(private val serve: (Socket) -> Unit) : AutoCloseable {
  private val listener = ServerSocket(0, 50, LOOPBACK)
  private val open = CopyOnWriteArrayList<Socket>()
  val port: Int get() = listener.localPort
  val accepted = AtomicInteger()

  init {
    thread(isDaemon = true, name = "fake-mail-accept") {
      while (!listener.isClosed) {
        val socket = runCatching { listener.accept() }.getOrNull() ?: break
        accepted.incrementAndGet()
        open += socket
        thread(isDaemon = true, name = "fake-mail-conn") {
          runCatching { socket.use(serve) }
        }
      }
    }
  }

  override fun close() {
    listener.close()
    open.forEach { runCatching { it.close() } }
  }
}

/**
 * IMAP on TLS from the first byte with `cert`: greets after the handshake and records every byte it decrypts. `handshakes`
 * counts handshakes the server saw complete.
 */
class FakeImap(
  cert: TestCerts.Cert,
  greeting: String = "* OK fake IMAP ready\r\n",
  hold: Boolean = false,
  private val state: Recorded = Recorded(),
  // Made before the first client connects: keytool can take seconds on a busy machine.
  context: SSLContext = TestCerts.serverContext(cert),
) : FakeServer({ raw ->
    val tls = context.socketFactory.createSocket(raw, null, raw.port, true) as SSLSocket
    tls.useClientMode = false
    tls.soTimeout = 20_000
    tls.startHandshake()
    state.handshakes.incrementAndGet()
    tls.outputStream.apply { write(greeting.latin1()); flush() }
    // `hold`: never read again, so a client's large write fills the buffers and blocks.
    if (hold) Thread.sleep(60_000)
    val buffer = ByteArray(65_536)
    while (true) {
      val count = tls.inputStream.read(buffer)
      if (count < 0) break
      state.received.write(buffer, 0, count)
    }
  }) {
  val handshakes: Int get() = state.handshakes.get()
  val received: String get() = state.receivedText()
}

/**
 * SMTP submission: plain greeting and EHLO with STARTTLS, then TLS with `cert`, then EHLO with AUTH PLAIN. Records each line
 * with whether it came over TLS. `afterStartTls` is sent in plain text after the "220" of STARTTLS, `injectDelayMs` later
 * (STARTTLS injection).
 */
class FakeSmtp(
  cert: TestCerts.Cert,
  afterStartTls: String? = null,
  injectDelayMs: Long = 0,
  private val state: Recorded = Recorded(),
  context: SSLContext = TestCerts.serverContext(cert),
) : FakeServer({ raw ->
    var input: InputStream = raw.getInputStream()
    var output: OutputStream = raw.getOutputStream()
    var secure = false
    output.say("220 fake ESMTP\r\n")
    while (true) {
      val line = input.readLine() ?: break
      state.lines += (if (secure) "tls: " else "plain: ") + line
      when {
        line.startsWith("EHLO") -> output.say(if (secure) "250-fake\r\n250 AUTH PLAIN\r\n" else "250-fake\r\n250 STARTTLS\r\n")
        line == "STARTTLS" && !secure -> {
          output.say("220 2.0.0 Ready to start TLS\r\n")
          if (afterStartTls != null) {
            Thread.sleep(injectDelayMs)
            output.say(afterStartTls)
          }
          val tls = context.socketFactory.createSocket(raw, null, raw.port, true) as SSLSocket
          tls.useClientMode = false
          tls.soTimeout = 20_000
          tls.startHandshake()
          state.handshakes.incrementAndGet()
          input = tls.inputStream
          output = tls.outputStream
          secure = true
        }
        line.startsWith("AUTH ") -> output.say("235 2.7.0 Authentication successful\r\n")
        line == "QUIT" -> {
          output.say("221 2.0.0 Bye\r\n")
          break
        }
        else -> output.say("250 2.0.0 Ok\r\n")
      }
    }
  }) {
  val handshakes: Int get() = state.handshakes.get()
  val lines: List<String> get() = state.lines.toList()
}

/** Accepts and stays silent: no greeting, no handshake. */
class SilentServer : FakeServer({ Thread.sleep(60_000) })

/** Records the first bytes a client sends, then hangs up. */
class FirstBytes(private val chunks: MutableList<ByteArray> = CopyOnWriteArrayList()) : FakeServer({ socket ->
  val buffer = ByteArray(65_536)
  val count = socket.getInputStream().read(buffer)
  if (count > 0) chunks += buffer.copyOf(count)
}) {
  val first: ByteArray? get() = chunks.firstOrNull()
}

/** What a fake recorded. */
class Recorded {
  val handshakes = AtomicInteger()
  val received = ByteArrayOutputStream()
  val lines: MutableList<String> = Collections.synchronizedList(mutableListOf())

  fun receivedText(): String = String(received.toByteArray(), Charsets.ISO_8859_1)
}

/** Dials the local fakes under the real host names and records what the module asked for. */
class TestDialer(private val ports: Map<String, Int>) {
  val dialled: MutableList<String> = CopyOnWriteArrayList()

  internal val dialer = Dialer { host, port, timeoutMs ->
    dialled += "$host:$port"
    val local = ports[host] ?: error("dialled a host that isn't a mail server")
    Socket().apply { connect(InetSocketAddress(LOOPBACK, local), timeoutMs) }
  }
}

/** The module with the test CA as its trust store, dialling `imap` and `smtp` to local ports. */
fun sockets(imap: FakeServer? = null, smtp: FakeServer? = null, trust: X509TrustManager = TestCerts.testCaTrust()): Pair<MailSockets, TestDialer> {
  val ports = buildMap {
    imap?.let { put(MailServer.IMAP.host, it.port) }
    smtp?.let { put(MailServer.SMTP.host, it.port) }
  }
  val dialer = TestDialer(ports)
  return MailSockets(dialer.dialer) { trust } to dialer
}

fun String.latin1(): ByteArray = toByteArray(Charsets.ISO_8859_1)

private fun OutputStream.say(text: String) {
  write(text.latin1())
  flush()
}

/** One CRLF line, a byte at a time so nothing past it is taken from the plain stream before a TLS switch. */
private fun InputStream.readLine(): String? {
  val line = ByteArrayOutputStream()
  while (true) {
    val byte = read()
    if (byte < 0) return null
    if (byte == '\n'.code) return String(line.toByteArray(), Charsets.ISO_8859_1).removeSuffix("\r")
    line.write(byte)
  }
}
