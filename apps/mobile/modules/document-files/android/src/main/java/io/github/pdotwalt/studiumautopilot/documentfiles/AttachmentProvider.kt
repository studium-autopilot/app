package io.github.pdotwalt.studiumautopilot.documentfiles

import android.content.Context
import androidx.core.content.FileProvider

/**
 * The content URIs of the Postfach's opened attachments, for the app that opens them or the share sheet. Its paths
 * (`res/xml/document_files_attachments.xml`) hold the attachments folder and nothing else, so no content URI of this provider
 * names the database, the preferences, a download or any other file of the app: `getUriForFile` refuses them, and a URI built by
 * hand with `..` is refused when it is opened. It isn't exported; another app reads an attachment only through the read grant of
 * the intent the student's tap sent.
 *
 * Its own class, not `androidx.core.content.FileProvider` itself, because two providers of the same class in one manifest merge
 * into one (expo-file-system's has its own class too).
 */
class AttachmentProvider : FileProvider() {
  companion object {
    /**
     * The attachments folder in the app's cache: the Postfach's `tmp/postfach` (`services/mail.ts`), which Android's `tmp/` puts
     * below the cache (`native/expoFiles.android.ts`). The mail page empties its files when it closes, the app at every launch.
     */
    const val FOLDER = "tmp/postfach"

    fun authority(context: Context) = "${context.packageName}.documentfiles.attachments"
  }
}
