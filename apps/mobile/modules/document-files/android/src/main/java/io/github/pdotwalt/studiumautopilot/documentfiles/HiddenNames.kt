package io.github.pdotwalt.studiumautopilot.documentfiles

import java.security.SecureRandom

/**
 * The hidden names `Placing` gives items while it works, as the Windows app does (`apps/desktop/src/main/files/staging.ts`):
 * `.<name>.<12 hex>.<kind>` next to the target, so the Files app and other apps don't show half a file or a moment's duplicate.
 *
 * - `moving`: a copy growing before it is renamed into place. A leftover is deleted (its source was still in the app's storage).
 * - `replaced`: the file a swap replaces, kept until the new one has its name. A leftover is renamed back when its name is free
 *   (the swap never finished), else deleted (it did).
 * - `parked`: an item of the folder moved out of the way of a move. A leftover is always renamed back, to a free name if needed.
 *
 * Nothing else in the folder matches the pattern; a student's ".Folien.moving" stays. Leftovers come only from an earlier run that
 * was killed, since the names in use by this process are claimed here, and `Leftovers` skips them.
 */
internal object HiddenNames {
  enum class Kind(val suffix: String) { MOVING("moving"), REPLACED("replaced"), PARKED("parked") }

  data class Hidden(val name: String, val kind: Kind)

  private val PATTERN = Regex("""^\.(.+)\.([0-9a-f]{12})\.(moving|replaced|parked)$""")
  /** Android's limit for a name, in UTF-8 bytes. */
  private const val MAX_BYTES = 255
  private val random = SecureRandom()
  private val claimed = HashSet<String>()

  fun make(name: String, kind: Kind): String {
    val tail = ".${hex()}.${kind.suffix}"
    // A name near the limit is cut to fit; restored, such an item gets the cut name: never lost, at worst renamed.
    return ".${cut(name, MAX_BYTES - 1 - tail.toByteArray().size)}$tail"
  }

  /** A hidden name so near the limit that `make` may have cut the name in it (a cut stops at most 3 bytes short). */
  fun mayBeCut(hiddenName: String) = hiddenName.toByteArray().size > MAX_BYTES - 4

  fun parse(name: String): Hidden? {
    val match = PATTERN.matchEntire(name) ?: return null
    val kind = Kind.entries.first { it.suffix == match.groupValues[3] }
    return Hidden(match.groupValues[1], kind)
  }

  /** Marks a hidden item's id as this process's own until `release`. */
  fun claim(id: String) = synchronized(claimed) { claimed.add(id) }

  fun release(id: String) = synchronized(claimed) { claimed.remove(id) }

  fun isClaimed(id: String) = synchronized(claimed) { id in claimed }

  private fun hex(): String {
    val bytes = ByteArray(6).also(random::nextBytes)
    return bytes.joinToString("") { "%02x".format(it) }
  }

  private fun cut(name: String, maxBytes: Int): String {
    if (name.toByteArray().size <= maxBytes) return name
    val out = StringBuilder()
    var bytes = 0
    var index = 0
    while (index < name.length) {
      val end = name.offsetByCodePoints(index, 1)
      val size = name.substring(index, end).toByteArray().size
      if (bytes + size > maxBytes) break
      out.append(name, index, end)
      bytes += size
      index = end
    }
    return out.toString()
  }
}
