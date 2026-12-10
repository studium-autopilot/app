package io.github.pdotwalt.studiumautopilot.documentfiles

/**
 * A location in the student's picked folder: a path relative to it, segments joined by "/", "" for the folder itself. iOS takes
 * `file://` URIs instead; a SAF tree has no file paths, so the app names files relative to the tree. Everything that could leave
 * the tree or name something else is refused here, before any call reaches the storage provider: an absolute path or URI, "..",
 * ".", an empty segment ("a//b", a trailing "/"), a backslash and control characters.
 */
internal object TreePath {
  /** The segments; empty for the folder itself. */
  fun parse(location: String): List<String> {
    if (location.isEmpty()) return emptyList()
    if (location.startsWith("/") || location.contains("://")) throw InvalidPathException("an absolute path")
    val segments = location.split('/')
    for (segment in segments) {
      when {
        segment.isEmpty() -> throw InvalidPathException("an empty segment")
        segment == "." || segment == ".." -> throw InvalidPathException("a dot segment")
        segment.contains('\\') -> throw InvalidPathException("a backslash")
        segment.any { it < ' ' || it == '\u007f' } -> throw InvalidPathException("a control character")
      }
    }
    return segments
  }

  /** The segments of an item inside the folder, never the folder itself (which the module never removes or replaces). */
  fun item(location: String): List<String> =
    parse(location).also { if (it.isEmpty()) throw InvalidPathException("the folder itself") }

  /**
   * Android's file-system provider replaces these characters when it creates or renames an item (FAT's rule, on every volume),
   * so a file created under such a name would not be where the app looks for it. The sync's names never hold them
   * (`safeFileName`); a name that does is refused instead of being stored under another name.
   */
  fun requireCreatable(name: String) {
    if (name.any { it in "\"*:<>?|" }) throw InvalidPathException("a character Android's storage replaces")
  }
}
