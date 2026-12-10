package io.github.pdotwalt.studiumautopilot.documentfiles

import java.security.MessageDigest

/*
 * Reads in the student's folder, in the iOS module's shapes (`StudentFolder.swift`). Only local volumes are ever picked, so every
 * file's bytes are on the device: `local` is always true and `ensureLocal` never waits.
 */

/** `{ directory, local, size?, modifiedAt? }` as iOS's `ItemInfo`, or null when there is no such item. */
internal fun info(tree: StudentTree, path: List<String>): Map<String, Any>? {
  val item = tree.item(path) ?: return null
  return buildMap {
    put("directory", item.directory)
    put("local", true)
    item.size?.let { put("size", it.toDouble()) }
    item.modifiedAt?.let { put("modifiedAt", it.toDouble()) }
  }
}

/** `{ size, modifiedAt }` of a file (each may be null), the shape of `AppFileSystem.stat`; null for a folder or nothing. */
internal fun stat(tree: StudentTree, path: List<String>): Map<String, Any?>? {
  val item = tree.item(path) ?: return null
  if (item.directory) return null
  return mapOf("size" to item.size?.toDouble(), "modifiedAt" to item.modifiedAt?.toDouble())
}

/** "local" or "missing": iOS's states without "pending" and "failed", which only iCloud has. */
internal fun ensureLocal(tree: StudentTree, path: List<String>): String = if (tree.item(path) != null) "local" else "missing"

/** A folder's entries `{ name, directory }` sorted by name, hidden ones left out; null when `path` is no folder. */
internal fun list(tree: StudentTree, path: List<String>): List<Map<String, Any>>? =
  tree.children(path)
    ?.filter { !it.name.startsWith(".") }
    ?.sortedBy { it.name }
    ?.map { mapOf("name" to it.name, "directory" to it.directory) }

/** Hex SHA-256 of a file, read in 1 MB pieces. */
internal fun sha256(tree: StudentTree, path: List<String>): String {
  requireFile(tree, path)
  val digest = MessageDigest.getInstance("SHA-256")
  tree.openRead(path).use { input ->
    val buffer = ByteArray(1 shl 20)
    while (true) {
      val read = input.read(buffer)
      if (read < 0) break
      digest.update(buffer, 0, read)
    }
  }
  return digest.digest().joinToString("") { "%02x".format(it) }
}

/**
 * A file's bytes (the mirror's upload, `AppFileSystem.readBytes`). On iOS expo-file-system reads the file by its URI; a tree's
 * items have content URIs only, so the module reads them.
 */
internal fun readBytes(tree: StudentTree, path: List<String>): ByteArray {
  requireFile(tree, path)
  return tree.openRead(path).use { it.readBytes() }
}

private fun requireFile(tree: StudentTree, path: List<String>) {
  val item = tree.item(path) ?: throw NotFoundException()
  if (item.directory) throw NotFoundException()
}
