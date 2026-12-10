package io.github.pdotwalt.studiumautopilot.mailsocket

import kotlinx.coroutines.runBlocking

/** The code JavaScript would see for `call`'s failure (the module's `MailCodedException`), or null when it didn't fail. */
internal fun codeOf(call: suspend () -> Unit): String? = runBlocking {
  try {
    call()
    null
  } catch (error: MailCodedException) {
    error.code
  }
}

/** Waits up to `ms` for `done`, so a server thread has time to record what it saw. */
fun settle(ms: Long = 500, done: () -> Boolean = { false }) {
  val deadline = System.currentTimeMillis() + ms
  while (!done() && System.currentTimeMillis() < deadline) Thread.sleep(20)
}
