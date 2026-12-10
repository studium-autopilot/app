package io.github.pdotwalt.studiumautopilot.documentfiles

/*
 * Folders and deletions in the student's folder, as iOS's `makeDirectory`, `remove` and `removeEmptyDirectory`. Moving files in
 * is `Placing`.
 */

/** Creates the folder and any missing parents; nothing when it exists. A file in the way is refused. */
internal fun makeDirectory(tree: StudentTree, path: List<String>) {
  for (depth in 1..path.size) {
    val prefix = path.take(depth)
    val item = tree.item(prefix)
    if (item == null) {
      TreePath.requireCreatable(prefix.last())
      tree.create(prefix.dropLast(1), prefix.last(), directory = true)
    } else if (!item.directory) {
      throw TargetExistsException()
    }
  }
}

/** Deletes a file or a folder with its contents; nothing when there is none. */
internal fun remove(tree: StudentTree, path: List<String>) {
  if (tree.item(path) == null) return
  tree.delete(path)
}

/** Deletes a folder that holds nothing, not even a hidden file; anything else stays. */
internal fun removeEmptyDirectory(tree: StudentTree, path: List<String>) {
  val children = tree.children(path) ?: return
  if (children.isEmpty()) tree.delete(path)
}
