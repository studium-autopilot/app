package io.github.pdotwalt.studiumautopilot.documentfiles

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Context
import android.net.Uri
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

private const val PICK_FOLDER = 6134

/**
 * The Android half of `DocumentFiles` (the iOS half: `ios/DocumentFilesModule.swift`): the student's folder through the Storage
 * Access Framework (`TreeAccess`), with the iOS module's file operations under the same names and result shapes.
 *
 * Locations are paths relative to the picked folder ("" is the folder itself), not `file://` URIs: a SAF tree has none
 * (`TreePath`). Only `place`'s source may also be a file in the app's own storage, a download. Each function parses its paths
 * before it touches the folder. Without a folder with a grant, the file operations reject with `ERR_NO_FOLDER`.
 *
 * Every function that reaches the storage provider or a file runs on the IO pool (`Coroutine` and `inTree`), never on Expo's one
 * queue for all modules' plain async functions: copying 50 MB in, hashing or the leftover walk would hold up every other module's
 * calls meanwhile. So calls run side by side; `Placing` claims each hidden name before the call that makes it (`HiddenNames`).
 *
 * Opening and sharing (`Handing`) take the URIs the app gives (`AppFileSystem.uri`), not paths: a document's content URI in the
 * picked tree, or a Postfach attachment's `file://` URI, which goes out through `AttachmentProvider`.
 *
 * `pageTexts` takes a URI as well, the one `ensureLocal`'s file has (`PageTexts`).
 *
 * Not here: iCloud and the sync folder (no Android counterpart), the backup exclusion (the picked folder is never
 * part of the app's backup).
 */
class DocumentFilesModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()
  private val access by lazy { TreeAccess(context) }
  private val marker by lazy { DeviceMarker(context) }
  private val handing by lazy { Handing(context, access::tree) }
  private var pending: Promise? = null

  override fun definition() = ModuleDefinition {
    Name("DocumentFiles")

    /** `{ kind: "picked", uri, name }`, `{ kind: "cancelled" }` or `{ kind: "notLocal" }` (a cloud provider's folder). */
    AsyncFunction("pickFolder") { promise: Promise ->
      if (pending != null) throw PickInProgressException()
      pending = promise
      try {
        appContext.throwingActivity.startActivityForResult(access.pickIntent(), PICK_FOLDER)
      } catch (error: Exception) {
        pending = null
        throw error
      }
    }.runOnQueue(Queues.MAIN)

    OnActivityResult { _, (requestCode, resultCode, data) ->
      if (requestCode != PICK_FOLDER) return@OnActivityResult
      val promise = pending ?: return@OnActivityResult
      pending = null
      val picked = if (resultCode == Activity.RESULT_OK) data?.data else null
      // Taking the grant and naming the folder ask the storage provider: off the main thread, which it would hold up.
      Thread({
        try {
          promise.resolve(pickedMap(access.accept(picked)))
        } catch (error: Exception) {
          promise.reject(error as? CodedException ?: FileOperationException("keep the folder's grant", error))
        }
      }, "document-files-pick").start()
    }

    OnDestroy {
      pending?.reject(PickEndedException())
      pending = null
    }

    /** `{ kind: "none" }`, `{ kind: "ready", uri, name }` or `{ kind: "lost", uri }` (the grant or the folder is gone). */
    AsyncFunction("folder") Coroutine { -> io { stateMap(access.state()) } }

    /** Cleans up after a killed run (`Leftovers`): `{ removed, restored }`. Call at start, before any sync. */
    AsyncFunction("removeLeftovers") Coroutine { ->
      inTree { tree -> removeLeftovers(tree).let { mapOf("removed" to it.removed, "restored" to it.restored) } }
    }

    AsyncFunction("info") Coroutine { location: String -> TreePath.parse(location).let { path -> inTree { info(it, path) } } }
    AsyncFunction("stat") Coroutine { location: String -> TreePath.parse(location).let { path -> inTree { stat(it, path) } } }
    AsyncFunction("ensureLocal") Coroutine { location: String, _: Double ->
      TreePath.parse(location).let { path -> inTree { ensureLocal(it, path) } }
    }
    AsyncFunction("list") Coroutine { location: String -> TreePath.parse(location).let { path -> inTree { list(it, path) } } }
    AsyncFunction("sha256") Coroutine { location: String -> TreePath.item(location).let { path -> inTree { sha256(it, path) } } }
    AsyncFunction("readBytes") Coroutine { location: String -> TreePath.item(location).let { path -> inTree { readBytes(it, path) } } }
    AsyncFunction("makeDirectory") Coroutine { location: String ->
      TreePath.parse(location).let { path -> inTree { makeDirectory(it, path) } }
    }
    AsyncFunction("remove") Coroutine { location: String -> TreePath.item(location).let { path -> inTree { remove(it, path) } } }
    AsyncFunction("removeEmptyDirectory") Coroutine { location: String ->
      TreePath.item(location).let { path -> inTree { removeEmptyDirectory(it, path) } }
    }
    AsyncFunction("place") Coroutine { from: String, to: String -> place(from, to, replace = true) }

    /** iOS's `placeNew`: only where nothing is; a name taken meanwhile is `ERR_TARGET_EXISTS`, never replaced. */
    AsyncFunction("placeNew") Coroutine { from: String, to: String -> place(from, to, replace = false) }

    /** `"opened"`, `"missing"` (the file isn't there) or `"unsupported"` (no app on the device opens its type, or it has none). */
    AsyncFunction("openDocument") Coroutine { location: String ->
      val shared = granted { handing.resolve(location) }
      if (shared == null) "missing" else onMain { open(shared) }
    }

    /** True once the share sheet is up with the files that are there; false when none of them is. */
    AsyncFunction("shareFiles") Coroutine { locations: List<String> ->
      val shared = granted { locations.mapNotNull(handing::resolve) }
      shared.isNotEmpty() && onMain { appContext.throwingActivity.startActivity(Handing.shareIntent(shared)); true }
    }

    /** The text of each page, "" for a page without text; null for a file that is missing, locked or not a PDF. */
    AsyncFunction("pageTexts") Coroutine { location: String -> io { PageTexts.read(context, Uri.parse(location)) } }

    AsyncFunction("hasDeviceMarker") Coroutine { -> io { marker.present() } }
    AsyncFunction("setDeviceMarker") Coroutine { -> io { marker.set() } }
  }

  /**
   * A download (in `tmp/`) or a picked copy (`DocumentPicker/`) comes only from the app's cache, never from the rest of its
   * storage: the database, SecureStore's preferences and the device marker must never be copied into the student's folder.
   */
  private suspend fun place(from: String, to: String, replace: Boolean) {
    // Both paths refused before the folder is looked at; `Placing` parses them again.
    TreePath.item(to)
    if (!Placing.isAppFile(from)) TreePath.item(from)
    inTree { Placing(it, Placing.sources(context)).place(from, to, replace) }
  }

  private fun open(shared: Handing.Shared): String {
    val intent = Handing.viewIntent(shared) ?: return "unsupported"
    return try {
      appContext.throwingActivity.startActivity(intent)
      "opened"
    } catch (_: ActivityNotFoundException) {
      "unsupported"
    }
  }

  /** On the IO pool, as `inTree`, for work that may not need the folder (an attachment). */
  private suspend fun <T> granted(operation: () -> T): T = io {
    try {
      operation()
    } catch (error: SecurityException) {
      throw NoFolderException(error)
    }
  }

  /** Runs a file operation in the picked folder on the IO pool; a grant lost meanwhile is `ERR_NO_FOLDER`. */
  private suspend fun <T> inTree(operation: (StudentTree) -> T): T = io {
    val tree = access.tree()
    try {
      operation(tree)
    } catch (error: SecurityException) {
      throw NoFolderException(error)
    }
  }
}

/** Activities start from the main thread. */
private suspend fun <T> onMain(block: () -> T): T = withContext(Dispatchers.Main) { block() }

/** Off Expo's shared module queue, onto the pool meant for blocking file and provider calls. */
private suspend fun <T> io(block: () -> T): T = withContext(Dispatchers.IO) { block() }

private fun pickedMap(picked: TreeAccess.Picked): Map<String, String> = when (picked) {
  is TreeAccess.Picked.Folder -> mapOf("kind" to "picked", "uri" to picked.uri.toString(), "name" to picked.name)
  TreeAccess.Picked.Cancelled -> mapOf("kind" to "cancelled")
  TreeAccess.Picked.NotLocal -> mapOf("kind" to "notLocal")
}

private fun stateMap(state: TreeAccess.State): Map<String, String> = when (state) {
  TreeAccess.State.None -> mapOf("kind" to "none")
  is TreeAccess.State.Ready -> mapOf("kind" to "ready", "uri" to state.uri.toString(), "name" to state.name)
  is TreeAccess.State.Lost -> mapOf("kind" to "lost", "uri" to state.uri.toString())
}
