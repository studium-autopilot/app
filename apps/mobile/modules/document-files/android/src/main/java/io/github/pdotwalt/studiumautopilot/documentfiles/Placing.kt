package io.github.pdotwalt.studiumautopilot.documentfiles

import android.content.Context
import android.net.Uri
import android.os.ParcelFileDescriptor
import io.github.pdotwalt.studiumautopilot.documentfiles.HiddenNames.Kind
import java.io.File

/**
 * iOS's `place(from, to)`: puts a file at `to` in the student's folder, creating its parents, and replaces a file there.
 *
 * `from` is either a path in the folder (a rename or move the sync makes when ILIAS renames something) or a `file://` URI or
 * absolute path of a file in the app's own storage (a finished download), which is copied in and then deleted. Any other source
 * is refused: a download never comes from elsewhere.
 *
 * A target appears only whole. A copy grows under a hidden name next to the target and is renamed into place. SAF has no atomic
 * replace (iOS's `replaceItemAt`): the provider gives a rename onto a taken name a new name. So the old file is renamed to a
 * hidden name first, the new one takes the name, then the old one is deleted. For that moment the name is free, but no reader
 * ever sees part of a file, and a run killed in between leaves hidden items that `removeLeftovers` resolves at the next start.
 * Replacing a folder, or a file by a folder, is refused (`ERR_TARGET_EXISTS`): the sync never asks for it. Without `replace`
 * (iOS's `placeNew`) any item at the target is refused, also one that appears while the file is placed: the provider gives the
 * rename onto it another name, which `StudentTree.rename` takes back.
 *
 * A rename that changes only the case of a name ("folien.pdf" → "Folien.pdf") goes through a hidden name: on a volume that
 * ignores case the target is the source itself, and a swap would park and then lose it.
 */
internal class Placing(
  private val tree: StudentTree,
  /** The folder in the app's storage sources come from (`sources`); sources outside it are refused. */
  appStorage: File,
  /** Called once a copy is whole under its hidden name, before it is renamed into place (tests watch the moment). */
  private val onStaged: () -> Unit = {},
) {
  private val storage = appStorage.canonicalFile

  fun place(from: String, to: String, replace: Boolean = true) {
    val target = TreePath.item(to)
    TreePath.requireCreatable(target.last())
    val source = appFile(from)
    if (source != null) placeCopy(source, target, replace) else placeMove(TreePath.item(from), target, replace)
  }

  private fun appFile(from: String): File? {
    if (!isAppFile(from)) return null
    val path = if (from.startsWith("/")) from else fileUriPath(from)
    val file = File(path).canonicalFile
    if (!file.path.startsWith(storage.path + File.separator)) throw InvalidPathException("a file outside the app's storage")
    if (!file.isFile) throw NotFoundException()
    return file
  }

  /** A `file:` URI's path; one with a host, a query or a fragment is refused (`#` or `?` would cut the name and name another file). */
  private fun fileUriPath(from: String): String {
    val uri = Uri.parse(from)
    if (!uri.encodedAuthority.isNullOrEmpty() || uri.encodedQuery != null || uri.encodedFragment != null) {
      throw InvalidPathException("a file URI with a host, a query or a fragment")
    }
    return uri.path ?: throw InvalidPathException("a file URI without a path")
  }

  private fun placeCopy(source: File, target: List<String>, replace: Boolean) {
    val parent = target.dropLast(1)
    makeDirectory(tree, parent)
    val existing = tree.item(target)
    if (existing?.directory == true || (existing != null && !replace)) throw TargetExistsException()
    val staged = parent + HiddenNames.make(target.last(), Kind.MOVING)
    // Claimed before the provider makes it, so a leftover sweep running meanwhile never takes it for a killed run's copy.
    val stagedId = tree.id(staged).also(HiddenNames::claim)
    var created = false
    var placed = false
    try {
      tree.create(parent, staged.last(), directory = false)
      created = true
      // The stream owns the descriptor and closes it once (a second close through another owner trips Android's fdsan).
      ParcelFileDescriptor.AutoCloseOutputStream(tree.openWrite(staged)).use { output ->
        source.inputStream().use { it.copyTo(output, 1 shl 20) }
        output.flush()
        output.fd.sync()
      }
      onStaged()
      swapIn(staged, target, replace = existing != null)
      placed = true
    } finally {
      if (created && !placed) runCatching { tree.delete(staged) }
      HiddenNames.release(stagedId)
    }
    source.delete()
  }

  private fun placeMove(source: List<String>, target: List<String>, replace: Boolean) {
    if (source == target) return
    val item = tree.item(source) ?: throw NotFoundException()
    val existing = tree.item(target)
    // On a volume that ignores case, the target's lookup finds the source under its own spelling: the same item, not another.
    if (isCaseOnly(source, target) && existing?.name != target.last()) return renameCase(source, target)
    if (existing != null && (existing.directory || item.directory || !replace)) throw TargetExistsException()
    val parent = target.dropLast(1)
    makeDirectory(tree, parent)
    // Every hidden id is claimed before the provider call that gives it, and released once the item has its final name.
    val claims = mutableListOf<String>()
    val claim = { path: List<String> -> claims.add(tree.id(path).also(HiddenNames::claim)) }
    var current = source
    var parked = false
    try {
      if (source.dropLast(1) != parent) {
        // A move keeps the name, and the provider refuses one taken in the target folder: park the item under a free one.
        if (tree.item(parent + source.last()) != null) {
          val name = HiddenNames.make(source.last(), Kind.PARKED)
          claim(source.dropLast(1) + name)
          current = tree.rename(source, name)
          parked = true
          claim(parent + name)
        }
        current = tree.move(current, parent)
      }
      if (current != target) swapIn(current, target, replace = existing != null)
    } catch (error: Exception) {
      if (parked) runCatching { tree.renameToFreeName(current, source.last()) }
      throw error
    } finally {
      claims.forEach(HiddenNames::release)
    }
  }

  private fun isCaseOnly(source: List<String>, target: List<String>) =
    source.dropLast(1) == target.dropLast(1) && source.last().equals(target.last(), ignoreCase = true)

  /** Two renames through a hidden name; the item gets its old name back when the second one fails. */
  private fun renameCase(source: List<String>, target: List<String>) {
    val name = HiddenNames.make(source.last(), Kind.PARKED)
    // Claimed before the provider gives it, as every hidden id (`placeMove`).
    val parkedId = tree.id(source.dropLast(1) + name).also(HiddenNames::claim)
    try {
      val parked = tree.rename(source, name)
      try {
        tree.rename(parked, target.last())
      } catch (error: Exception) {
        runCatching { tree.renameToFreeName(parked, source.last()) }
        throw error
      }
    } finally {
      HiddenNames.release(parkedId)
    }
  }

  /** Renames the item at `current` (in the target's folder) to the target's name, swapping out the file there when `replace`. */
  private fun swapIn(current: List<String>, target: List<String>, replace: Boolean) {
    val backup = if (replace) target.dropLast(1) + HiddenNames.make(target.last(), Kind.REPLACED) else null
    val backupId = backup?.let { tree.id(it).also(HiddenNames::claim) }
    try {
      if (backup != null) tree.rename(target, backup.last())
      try {
        tree.rename(current, target.last())
      } catch (error: Exception) {
        // Another app took the name in the moment it was free: the old file comes back, under a free name if need be.
        if (backup != null) runCatching { tree.renameToFreeName(backup, target.last()) }
        throw error
      }
      backup?.let(tree::delete)
    } finally {
      backupId?.let(HiddenNames::release)
    }
  }

  companion object {
    /** A source in the app's own storage (`file://` or an absolute path) rather than a path in the folder. */
    fun isAppFile(from: String) = from.startsWith("file://") || from.startsWith("/")

    /**
     * Where a source may be: the app's cache, with the downloads in `tmp/` and the document picker's copies (`DocumentPicker/`),
     * as iOS allows its Caches. Never the rest of its storage: its files, database, preferences and the device marker.
     */
    fun sources(context: Context): File = context.cacheDir

    /** Where downloads wait in the app's storage: `tmp/` in its cache, as `expoFiles.ts` names it. */
    fun downloads(context: Context) = File(context.cacheDir, "tmp")
  }
}
