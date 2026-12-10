package io.github.pdotwalt.studiumautopilot.documentfiles

import io.github.pdotwalt.studiumautopilot.documentfiles.HiddenNames.Kind

/** What `removeLeftovers` did: copies deleted, items renamed back. */
internal data class LeftoverCount(val removed: Int, val restored: Int)

/**
 * Cleans up after a run that was killed while placing a file (`HiddenNames`), anywhere in the student's folder. Run at the app's
 * start, before any sync. Items this process is working on are skipped, so it is safe at any time.
 */
internal fun removeLeftovers(tree: StudentTree): LeftoverCount {
  var removed = 0
  var restored = 0

  fun walk(folder: List<String>, knownFolder: Boolean) {
    val children = tree.children(folder, knownFolder) ?: return
    for (child in children) {
      val path = folder + child.name
      val hidden = HiddenNames.parse(child.name)
      if (hidden == null) {
        if (child.directory) walk(path, knownFolder = true)
        continue
      }
      if (HiddenNames.isClaimed(tree.id(path))) continue
      when (hidden.kind) {
        Kind.MOVING -> if (!child.directory) {
          tree.delete(path)
          removed += 1
        }
        Kind.REPLACED -> if (!child.directory) {
          if (!replacedByNew(tree, folder, hidden.name, child.name, children)) {
            tree.renameToFreeName(path, hidden.name)
            restored += 1
          } else {
            tree.delete(path)
            removed += 1
          }
        }
        Kind.PARKED -> {
          tree.renameToFreeName(path, hidden.name)
          restored += 1
        }
      }
    }
  }

  walk(emptyList(), knownFolder = false)
  return LeftoverCount(removed, restored)
}

/**
 * Whether the file a swap replaced got its successor (the swap finished). A hidden name at the length limit may hold its name
 * cut short (`HiddenNames.make`): then any visible sibling whose name starts with the cut one counts, so a finished swap of a long
 * name never brings the old file back beside the new one under the cut name.
 */
private fun replacedByNew(
  tree: StudentTree,
  folder: List<String>,
  name: String,
  hiddenName: String,
  siblings: List<StudentTree.Item>,
): Boolean {
  if (!HiddenNames.mayBeCut(hiddenName)) return tree.item(folder + name) != null
  return siblings.any { HiddenNames.parse(it.name) == null && it.name.startsWith(name) }
}
