package io.github.pdotwalt.studiumautopilot.documentfiles

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.provider.OpenableColumns
import android.util.Log
import android.widget.TextView
import java.security.MessageDigest

/**
 * Another app on the device that files can be shared to (the test APK runs under its own user id, not the app's): it reads every
 * file of a share through the grant the share gave it, and shows and logs what it read (tag `ShareReceiver`), so a run on the
 * emulator shows that each shared URI is readable by the app picked in the share sheet. Installed only with the test APK.
 */
class ShareReceiver : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    val uris = when (intent.action) {
      Intent.ACTION_SEND -> listOfNotNull(intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java))
      Intent.ACTION_SEND_MULTIPLE -> intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri::class.java).orEmpty()
      else -> emptyList()
    }
    val lines = uris.mapIndexed { index, uri -> "${index + 1}. ${read(uri)}" }
    val report = "${uris.size} files received\n" + lines.joinToString("\n")
    report.lines().forEach { Log.i(TAG, it) }
    setContentView(TextView(this).apply { text = report; textSize = 18f; setPadding(40, 160, 40, 40) })
  }

  private fun read(uri: Uri): String = try {
    val name = contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use {
      if (it.moveToFirst()) it.getString(0) else null
    }
    val bytes = contentResolver.openInputStream(uri)!!.use { it.readBytes() }
    val hash = MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }.take(16)
    "$name: read ${bytes.size} bytes, sha256 $hash…"
  } catch (error: Exception) {
    "$uri: NOT READABLE (${error.javaClass.simpleName})"
  }

  private companion object {
    const val TAG = "ShareReceiver"
  }
}
