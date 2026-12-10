package io.github.pdotwalt.studiumautopilot.documentfiles

import android.content.Context
import java.io.File

/**
 * The device marker, as on iOS: an empty file that no backup or device transfer carries (Android's `noBackupFilesDir`, as iOS's
 * file excluded from backup). It is missing after a fresh install or a restore, which tells the app that the database may have
 * come back while the grant of the student's folder didn't.
 */
internal class DeviceMarker(context: Context) {
  private val file = File(context.noBackupFilesDir, "device-marker")

  fun present(): Boolean = file.isFile

  /** False when it couldn't be written; the app then checks again at the next launch. */
  fun set(): Boolean = runCatching {
    file.parentFile?.mkdirs()
    file.writeBytes(ByteArray(0))
    file.isFile
  }.getOrDefault(false)
}
