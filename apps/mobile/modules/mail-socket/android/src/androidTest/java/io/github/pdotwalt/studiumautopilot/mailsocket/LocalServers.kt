package io.github.pdotwalt.studiumautopilot.mailsocket

import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.io.OutputStream
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.atomic.AtomicInteger
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLSocket
import javax.net.ssl.X509TrustManager
import kotlin.concurrent.thread

private val LOOPBACK: InetAddress = InetAddress.getLoopbackAddress()

/**
 * A server on the emulator's loopback that runs `serve` for each connection on its own thread, and records what it saw: how many
 * TLS handshakes completed and every byte it read from a client (plain or decrypted).
 */
open class LocalServer(private val serve: LocalServer.(Socket) -> Unit) : AutoCloseable {
  private val listener = ServerSocket(0, 50, LOOPBACK)
  private val open = CopyOnWriteArrayList<Socket>()
  private val bytes = ByteArrayOutputStream()
  val port: Int get() = listener.localPort
  val accepted = AtomicInteger()
  val handshakes = AtomicInteger()

  /** Everything a client sent that the server read, as Latin-1. */
  val received: String get() = synchronized(bytes) { String(bytes.toByteArray(), Charsets.ISO_8859_1) }

  init {
    thread(isDaemon = true, name = "local-mail-accept") {
      while (!listener.isClosed) {
        val socket = runCatching { listener.accept() }.getOrNull() ?: break
        accepted.incrementAndGet()
        open += socket
        thread(isDaemon = true, name = "local-mail-conn") { runCatching { socket.use { serve(it) } } }
      }
    }
  }

  fun record(buffer: ByteArray, count: Int) = synchronized(bytes) { bytes.write(buffer, 0, count) }

  /** Reads until the client hangs up, recording every byte. */
  fun drain(input: InputStream) {
    val buffer = ByteArray(65_536)
    while (true) {
      val count = input.read(buffer)
      if (count < 0) break
      record(buffer, count)
    }
  }

  override fun close() {
    listener.close()
    open.forEach { runCatching { it.close() } }
  }

  companion object {
    /** IMAP over TLS from the first byte, presenting `context`'s certificate; greets once the handshake completed. */
    fun imap(context: SSLContext) = LocalServer { raw ->
      val tls = serverTls(context, raw)
      handshakes.incrementAndGet()
      tls.outputStream.say("* OK local IMAP ready\r\n")
      drain(tls.inputStream)
    }

    /** SMTP: plain greeting and EHLO with STARTTLS, then TLS with `context`'s certificate. Records plain lines too. */
    fun smtp(context: SSLContext) = LocalServer { raw ->
      var input: InputStream = raw.getInputStream()
      var output: OutputStream = raw.getOutputStream()
      output.say("220 local ESMTP\r\n")
      while (true) {
        val line = input.readLine() ?: break
        record("$line\r\n".toByteArray(Charsets.ISO_8859_1), line.length + 2)
        when (line) {
          "STARTTLS" -> {
            output.say("220 2.0.0 Ready to start TLS\r\n")
            val tls = serverTls(context, raw)
            handshakes.incrementAndGet()
            input = tls.inputStream
            output = tls.outputStream
          }
          else -> output.say(if (line.startsWith("EHLO")) "250-local\r\n250 STARTTLS\r\n" else "250 2.0.0 Ok\r\n")
        }
      }
    }

    /** Accepts and stays silent: no greeting, no handshake, reads nothing. */
    fun silent() = LocalServer { Thread.sleep(60_000) }

    /** IMAP over TLS that greets, then reads nothing: a large write fills the buffers and waits. */
    fun stalling(context: SSLContext) = LocalServer { raw ->
      serverTls(context, raw).outputStream.say("* OK local IMAP ready\r\n")
      Thread.sleep(60_000)
    }

    private fun serverTls(context: SSLContext, raw: Socket): SSLSocket =
      (context.socketFactory.createSocket(raw, null, raw.port, true) as SSLSocket).apply {
        useClientMode = false
        soTimeout = 20_000
        startHandshake()
      }
  }
}

/** Dials the local servers under the real host names; any other name fails the test. Records the threads it ran on. */
class LocalDialer(private val ports: Map<String, Int>) {
  val threads: MutableList<String> = CopyOnWriteArrayList()

  internal val dialer = Dialer { host, _, timeoutMs ->
    threads += Thread.currentThread().name
    val local = ports[host] ?: error("dialled a host that isn't a mail server")
    Socket().apply { connect(InetSocketAddress(LOOPBACK, local), timeoutMs) }
  }
}

/** The module's calls on Expo's path (`MailCalls`), dialling `imap` and `smtp` to local servers, with `trust` for its trust store. */
internal fun localCalls(imap: LocalServer? = null, smtp: LocalServer? = null, trust: X509TrustManager): Pair<MailCalls, LocalDialer> {
  val dialer = LocalDialer(
    buildMap {
      imap?.let { put(MailServer.IMAP.host, it.port) }
      smtp?.let { put(MailServer.SMTP.host, it.port) }
    },
  )
  return MailCalls(MailSockets(dialer.dialer) { trust }) to dialer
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
