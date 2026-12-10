package io.github.pdotwalt.studiumautopilot.documentfiles

import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.webkit.MimeTypeMap
import androidx.core.content.FileProvider
import java.io.File

/**
 * Opening and sharing on Android (iOS: QuickLook and `ShareSheet.swift`): a file reaches another app by its own content URI, with
 * a grant for that app alone, never as a copy.
 *
 * - A document of the student's folder goes by the content URI of its place in the picked tree, the very file the Files app
 *   shows. An app that opens it may also save into it (read and write grant), as QuickLook's markup saves into the file on iOS;
 *   the sync keeps a file another app changed and puts a new version next to it (docs/documents.md). Sharing sends it read only.
 * - A Postfach attachment goes through `AttachmentProvider`, read only.
 * - Anything else is refused (`ERR_INVALID_PATH`): another tree or provider, an id outside the picked folder, a folder, a file of
 *   the app's storage outside the attachments folder.
 *
 * The grants are the intent's own: they last while the receiving app's task does. `Context.grantUriPermission`, which
 * expo-file-system's preview uses, would give every app that can show the type a grant until the device restarts.
 */
internal class Handing(private val context: Context, private val tree: () -> StudentTree) {
  /** What goes to the other app: the URI it gets, the type it is matched by, and whether it may save into the file. */
  data class Shared(val uri: Uri, val type: String, val writable: Boolean)

  /**
   * A location the app gives (`AppFileSystem.uri`): a content URI of the picked tree or a `file://` URI in the attachments
   * folder. Null when the file isn't there.
   */
  fun resolve(location: String): Shared? {
    val uri = Uri.parse(location)
    return when (uri.scheme) {
      "content" -> document(uri)
      "file" -> attachment(uri)
      else -> throw InvalidPathException("neither a document nor an attachment")
    }
  }

  private fun document(uri: Uri): Shared? {
    val tree = tree()
    val path = tree.path(uri) ?: throw InvalidPathException("a document outside the picked folder")
    if (path.isEmpty()) throw InvalidPathException("the folder itself")
    val item = tree.item(path) ?: return null
    if (item.directory) throw InvalidPathException("a folder")
    // The tree's own URI for the path, whatever spelling the app's URI had.
    val own = tree.uri(path)
    return Shared(own, typeOf(context.contentResolver.getType(own), item.name), writable = true)
  }

  private fun attachment(uri: Uri): Shared? {
    val folder = File(context.cacheDir, AttachmentProvider.FOLDER).canonicalFile
    val file = File(uri.path ?: throw InvalidPathException("a file URI without a path")).canonicalFile
    if (!file.path.startsWith(folder.path + File.separator)) throw InvalidPathException("a file outside the attachments folder")
    if (!file.isFile) return null
    val shared = FileProvider.getUriForFile(context, AttachmentProvider.authority(context), file)
    return Shared(shared, typeOf(null, file.name), writable = false)
  }

  companion object {
    /**
     * Opens one file in the app the student picks or set for its type; its grant is the intent's. Null for a file of no known
     * type: the only apps that claim bare bytes are importers of their own formats (on the emulator, Google Wallet's pass import
     * took a note this way, with the write grant), never a viewer of the student's file.
     */
    fun viewIntent(shared: Shared): Intent? {
      if (shared.type == UNKNOWN) return null
      return Intent(Intent.ACTION_VIEW).apply {
        setDataAndType(shared.uri, shared.type)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        if (shared.writable) addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
      }
    }

    /**
     * The system's share sheet for one or several files: `ACTION_SEND` or `ACTION_SEND_MULTIPLE` with every URI in
     * `EXTRA_STREAM` and in the ClipData, which carries the read grant through the chooser to the app picked there.
     */
    fun shareIntent(shared: List<Shared>): Intent {
      require(shared.isNotEmpty()) { "nothing to share" }
      val uris = ArrayList(shared.map { it.uri })
      val send = if (uris.size == 1) {
        Intent(Intent.ACTION_SEND).putExtra(Intent.EXTRA_STREAM, uris[0])
      } else {
        Intent(Intent.ACTION_SEND_MULTIPLE).putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris)
      }
      val types = shared.map { it.type }.distinct()
      send.type = commonType(types)
      send.clipData = ClipData(null, types.toTypedArray(), ClipData.Item(uris[0])).apply {
        uris.drop(1).forEach { addItem(ClipData.Item(it)) }
      }
      send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      return Intent.createChooser(send, null)
    }

    // One type for all files: theirs when they share it, "image/*" for images of several kinds, else "*/*".
    fun commonType(types: List<String>): String {
      val distinct = types.distinct()
      if (distinct.size == 1) return distinct[0]
      val tops = distinct.map { it.substringBefore('/') }.distinct()
      return if (tops.size == 1) "${tops[0]}/*" else "*/*"
    }

    /** The provider's type, else the extension's, else bytes of no known type. */
    fun typeOf(providerType: String?, name: String): String {
      if (!providerType.isNullOrEmpty() && providerType != UNKNOWN) return providerType
      val extension = name.substringAfterLast('.', "").lowercase()
      return MimeTypeMap.getSingleton().getMimeTypeFromExtension(extension) ?: UNKNOWN
    }

    private const val UNKNOWN = "application/octet-stream"
  }
}
