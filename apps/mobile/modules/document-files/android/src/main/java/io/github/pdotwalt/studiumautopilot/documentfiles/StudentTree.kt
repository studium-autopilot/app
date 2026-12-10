package io.github.pdotwalt.studiumautopilot.documentfiles

import android.content.ContentResolver
import android.database.Cursor
import android.net.Uri
import android.provider.DocumentsContract
import android.provider.DocumentsContract.Document
import java.io.FileNotFoundException

/**
 * The student's picked folder as the storage provider sees it: items by path, and the provider's create, rename, move and delete.
 *
 * Only trees of Android's own file-system provider are ever picked (`TreeAccess`), whose document ids are "<volume>:<path>". So
 * an item's id is built from the tree's id and the path, without walking the folders one query at a time (SAF's slow part); the
 * provider still checks that every id lies inside the granted tree.
 *
 * The provider never replaces: a create or rename onto a taken name gets "<name> (1)", and a move onto one fails. So every create
 * and rename here checks that the item got exactly the id asked for, and `Placing` swaps files in through hidden names.
 */
internal class StudentTree(
  private val resolver: ContentResolver,
  val treeUri: Uri,
  /** Called right after the provider created, renamed or moved an item (a test runs a leftover sweep in that moment). */
  private val afterChange: () -> Unit = {},
) {
  data class Item(val name: String, val directory: Boolean, val size: Long?, val modifiedAt: Long?)

  private val rootId: String = DocumentsContract.getTreeDocumentId(treeUri)

  fun id(path: List<String>): String = when {
    path.isEmpty() -> rootId
    rootId.endsWith(":") -> rootId + path.joinToString("/")
    else -> rootId + "/" + path.joinToString("/")
  }

  fun uri(path: List<String>): Uri = DocumentsContract.buildDocumentUriUsingTree(treeUri, id(path))

  /**
   * The path of a content URI of an item in this tree (`uri`'s inverse), parsed as `TreePath` parses one; null for a URI of
   * another provider, tree or volume, or an id outside this tree.
   */
  fun path(uri: Uri): List<String>? {
    if (uri.authority != treeUri.authority || !DocumentsContract.isTreeUri(uri)) return null
    val ids = runCatching { DocumentsContract.getTreeDocumentId(uri) to DocumentsContract.getDocumentId(uri) }.getOrNull() ?: return null
    if (ids.first != rootId) return null
    val prefix = if (rootId.endsWith(":")) rootId else "$rootId/"
    return when {
      ids.second == rootId -> emptyList()
      ids.second.startsWith(prefix) -> TreePath.parse(ids.second.removePrefix(prefix))
      else -> null
    }
  }

  /** The item at `path`, or null when there is none. */
  fun item(path: List<String>): Item? = query(uri(path)) { cursor -> if (cursor.moveToFirst()) readItem(cursor) else null }

  /**
   * The entries of a folder, hidden ones included; null when `path` is no folder. `knownFolder` skips the query that checks it is
   * one, for a walk that has the entry from its parent's listing.
   */
  fun children(path: List<String>, knownFolder: Boolean = false): List<Item>? {
    if (!knownFolder && item(path)?.directory != true) return null
    val uri = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, id(path))
    return query(uri) { cursor ->
      buildList { while (cursor.moveToNext()) add(readItem(cursor)) }
    }
  }

  /** Creates an empty file or a folder named exactly `name` in the folder `parent`. */
  fun create(parent: List<String>, name: String, directory: Boolean): List<String> {
    val path = parent + name
    // octet-stream: with another type the provider may append that type's extension to the name.
    val type = if (directory) Document.MIME_TYPE_DIR else "application/octet-stream"
    val created = provider("create an item") { DocumentsContract.createDocument(resolver, uri(parent), type, name) }
      ?: throw FileOperationException("create an item")
    afterChange()
    if (DocumentsContract.getDocumentId(created) != id(path)) {
      // The name was taken after all (another app, a case-insensitive volume): take back what the provider made.
      runCatching { DocumentsContract.deleteDocument(resolver, created) }
      throw TargetExistsException()
    }
    return path
  }

  /** Renames the item at `path` to exactly `name` in its folder; put back and refused when the provider chose another name. */
  fun rename(path: List<String>, name: String): List<String> {
    val target = path.dropLast(1) + name
    val renamed = renameTo(path, name)
    if (DocumentsContract.getDocumentId(renamed) != id(target)) {
      runCatching { DocumentsContract.renameDocument(resolver, renamed, path.last()) }
      throw TargetExistsException()
    }
    return target
  }

  /** Renames to `name` or, when that is taken, to the free name the provider picks ("<name> (1)"). */
  fun renameToFreeName(path: List<String>, name: String) {
    renameTo(path, name)
  }

  private fun renameTo(path: List<String>, name: String): Uri =
    (provider("rename an item") { DocumentsContract.renameDocument(resolver, uri(path), name) } ?: throw FileOperationException("rename an item"))
      .also { afterChange() }

  /** Moves the item at `path` into the folder `parent`, keeping its name; the provider refuses a taken name. */
  fun move(path: List<String>, parent: List<String>): List<String> {
    val target = parent + path.last()
    val moved = provider("move an item") {
      DocumentsContract.moveDocument(resolver, uri(path), uri(path.dropLast(1)), uri(parent))
    } ?: throw FileOperationException("move an item")
    afterChange()
    if (DocumentsContract.getDocumentId(moved) != id(target)) throw FileOperationException("move an item")
    return target
  }

  /** Deletes a file or a folder with everything in it. */
  fun delete(path: List<String>) {
    if (!provider("delete an item") { DocumentsContract.deleteDocument(resolver, uri(path)) }) {
      throw FileOperationException("delete an item")
    }
  }

  fun openRead(path: List<String>) = try {
    resolver.openInputStream(uri(path)) ?: throw NotFoundException()
  } catch (_: FileNotFoundException) {
    throw NotFoundException()
  } catch (_: IllegalArgumentException) {
    throw NotFoundException()
  }

  fun openWrite(path: List<String>) =
    provider("open a file for writing") { resolver.openFileDescriptor(uri(path), "wt") }
      ?: throw FileOperationException("open a file for writing")

  /**
   * A query, or null when the item isn't there. Through a tree URI the provider first checks that the id lies inside the tree, and
   * a missing item fails that check as IllegalArgumentException ("Failed to determine if … is child of …: FileNotFoundException";
   * seen on API 36 for query, open, delete and rename). FileNotFoundException is caught too, should a provider throw it directly.
   * A SecurityException (the grant is gone, or an id outside the tree) goes up.
   */
  private fun <T> query(uri: Uri, read: (Cursor) -> T): T? = try {
    resolver.query(uri, COLUMNS, null, null, null)?.use(read)
  } catch (_: FileNotFoundException) {
    null
  } catch (_: IllegalArgumentException) {
    null
  }

  private inline fun <T> provider(what: String, call: () -> T): T = try {
    call()
  } catch (error: SecurityException) {
    throw error
  } catch (error: FileNotFoundException) {
    throw NotFoundException()
  } catch (error: RuntimeException) {
    throw FileOperationException(what, error)
  }

  private fun readItem(cursor: Cursor): Item {
    val directory = cursor.getString(2) == Document.MIME_TYPE_DIR
    return Item(
      name = cursor.getString(1),
      directory = directory,
      size = if (directory || cursor.isNull(3)) null else cursor.getLong(3),
      modifiedAt = if (cursor.isNull(4)) null else cursor.getLong(4),
    )
  }

  private companion object {
    val COLUMNS = arrayOf(
      Document.COLUMN_DOCUMENT_ID,
      Document.COLUMN_DISPLAY_NAME,
      Document.COLUMN_MIME_TYPE,
      Document.COLUMN_SIZE,
      Document.COLUMN_LAST_MODIFIED,
    )
  }
}
