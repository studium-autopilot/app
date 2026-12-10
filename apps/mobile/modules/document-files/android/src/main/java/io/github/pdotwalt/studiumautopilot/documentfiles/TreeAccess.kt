package io.github.pdotwalt.studiumautopilot.documentfiles

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Environment
import android.provider.DocumentsContract
import java.io.File

/**
 * The student's folder on Android (decision A005, port plan §1.3): a folder they pick in the system's picker, whose grant the app
 * keeps across restarts (a persistable URI permission). Other apps reach its files in place, and uninstalling the app leaves them.
 *
 * Only folders of Android's own file-system provider are accepted, on the device or an SD card (P14). A cloud provider's folder
 * is refused with `notLocal`, whose sentence the app writes: there, hashing, reading and page text would become network reads, and
 * "opened in place" would depend on the provider. The mirror covers copies off the device.
 *
 * The folder's address is kept in the app's preferences. After a reinstall or a restore it may still be there while the grant is
 * gone: that is `lost`, and the picker then opens at the old folder, so the student picks it again in one step.
 */
internal class TreeAccess(context: Context) {
  sealed interface Picked {
    data class Folder(val uri: Uri, val name: String) : Picked
    data object Cancelled : Picked
    data object NotLocal : Picked
  }

  sealed interface State {
    data object None : State
    data class Ready(val uri: Uri, val name: String) : State
    data class Lost(val uri: Uri) : State
  }

  private val resolver = context.contentResolver
  private val preferences = context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)

  /** The picker, opening at the earlier folder or else at the suggested one (`suggestedStart`). */
  fun pickIntent(): Intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).apply {
    addFlags(GRANT or Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION or Intent.FLAG_GRANT_PREFIX_URI_PERMISSION)
    val start = saved()?.let { DocumentsContract.buildDocumentUriUsingTree(it, DocumentsContract.getTreeDocumentId(it)) }
      ?: suggestedStart()
    putExtra(DocumentsContract.EXTRA_INITIAL_URI, start)
  }

  /**
   * "Documents/Studium Autopilot" on the device, made first when it is missing, so the student confirms the suggested folder in
   * the picker with one tap, as the Windows app's folder is "Dokumente › Studium Autopilot". Android lets an app make a folder in
   * the shared Documents folder without any permission. After a reinstall it is still there with the files, and the picker opens
   * on it again. Where it can't be made, the picker opens at "Documents".
   */
  fun suggestedStart(): Uri {
    val made = runCatching {
      @Suppress("DEPRECATION")
      val folder = File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS), SUGGESTED_FOLDER)
      folder.isDirectory || folder.mkdirs()
    }.getOrDefault(false)
    val id = if (made) "primary:${Environment.DIRECTORY_DOCUMENTS}/$SUGGESTED_FOLDER" else "primary:${Environment.DIRECTORY_DOCUMENTS}"
    return DocumentsContract.buildDocumentUri(LOCAL_AUTHORITY, id)
  }

  /**
   * The picker's answer: null when the student closed it. A local folder's grant is taken and kept, and the grant of the folder
   * picked before is given back, so the app holds one folder. Anything else is refused before a grant is taken.
   */
  fun accept(picked: Uri?): Picked {
    if (picked == null) return Picked.Cancelled
    if (!isLocalTree(picked)) return Picked.NotLocal
    resolver.takePersistableUriPermission(picked, GRANT)
    val earlier = saved()
    if (earlier != null && earlier != picked) runCatching { resolver.releasePersistableUriPermission(earlier, GRANT) }
    preferences.edit().putString(KEY_TREE, picked.toString()).commit()
    return Picked.Folder(picked, rootName(picked) ?: "")
  }

  fun state(): State {
    val tree = saved() ?: return State.None
    if (!granted(tree)) return State.Lost(tree)
    val name = runCatching { rootName(tree) }.getOrNull() ?: return State.Lost(tree)
    return State.Ready(tree, name)
  }

  /** The folder to work in; `ERR_NO_FOLDER` without one. */
  fun tree(): StudentTree {
    val tree = saved()?.takeIf(::granted) ?: throw NoFolderException()
    return StudentTree(resolver, tree)
  }

  private fun saved(): Uri? = preferences.getString(KEY_TREE, null)?.let(Uri::parse)?.takeIf(::isLocalTree)

  private fun granted(tree: Uri) =
    resolver.persistedUriPermissions.any { it.uri == tree && it.isReadPermission && it.isWritePermission }

  /** The picked folder's own name; null when it is gone. */
  private fun rootName(tree: Uri): String? {
    val item = StudentTree(resolver, tree).item(emptyList()) ?: return null
    return item.name.takeIf { item.directory }
  }

  companion object {
    /** Android's file-system provider: the device's shared storage and SD cards. */
    const val LOCAL_AUTHORITY = "com.android.externalstorage.documents"
    const val SUGGESTED_FOLDER = "Studium Autopilot"
    private const val GRANT = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION
    private const val PREFERENCES = "document-files"
    private const val KEY_TREE = "tree"

    fun isLocalTree(uri: Uri): Boolean =
      uri.scheme == "content" && uri.authority == LOCAL_AUTHORITY && runCatching { DocumentsContract.isTreeUri(uri) }.getOrDefault(false)
  }
}
