package io.github.pdotwalt.studiumautopilot.documentfiles

import androidx.test.ext.junit.runners.AndroidJUnit4
import expo.modules.kotlin.exception.CodedException
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test
import org.junit.runner.RunWith

/** Paths that could leave the picked folder are refused with `ERR_INVALID_PATH`, and nothing reaches the folder. */
@RunWith(AndroidJUnit4::class)
class PathRefusalTest {
  private fun refused(block: () -> Unit) {
    val error = assertThrows(CodedException::class.java) { block() }
    assertEquals("ERR_INVALID_PATH", error.code)
  }

  @Test
  fun refusesDotDotEmptySegmentsAndAbsolutePaths() {
    val bad = listOf(
      "..", "a/..", "../a", "a/../b", ".", "a/./b",
      "a//b", "a/", "/a", "//", "/sdcard/Documents/x", "file:///data/x", "content://com.android.externalstorage.documents/x",
      "a\\b", "a\u0000b", "a\nb",
    )
    for (location in bad) refused { TreePath.parse(location) }
  }

  @Test
  fun acceptsPlainRelativePaths() {
    assertEquals(emptyList<String>(), TreePath.parse(""))
    assertEquals(listOf("BWL 101 Einführung", "Folien", ".hidden name.pdf"), TreePath.parse("BWL 101 Einführung/Folien/.hidden name.pdf"))
    assertEquals(listOf("a..b", "...x"), TreePath.parse("a..b/...x"))
  }

  @Test
  fun refusesTheFolderItselfWhereAnItemIsMeant() {
    refused { TreePath.item("") }
  }

  @Test
  fun refusesNamesTheProviderWouldChange() {
    for (name in listOf("Was?.pdf", "a:b", "x*y", "\"q\"", "<a>", "a|b")) refused { TreePath.requireCreatable(name) }
    TreePath.requireCreatable("Übung 3 - Lösung (2).pdf")
  }

  @Test
  fun refusedPathsChangeNothingInTheFolder() {
    val case = TestFolder.case("refusal")
    val tree = TestFolder.tree()
    val placing = Placing(tree, Placing.sources(TestFolder.context))
    val download = TestFolder.download("x".toByteArray())
    refused { placing.place(download.path, "refusal/../escaped.txt") }
    refused { placing.place(download.path, "refusal//x.txt") }
    refused { placing.place(download.path, "/refusal/x.txt") }
    refused { placing.place(download.path, "") }
    refused { placing.place("refusal/../x", "refusal/x.txt") }
    refused { placing.place(download.path, "refusal/Was?.txt") }
    // A source outside the app's own storage is no download.
    refused { placing.place("/system/etc/hosts", "refusal/hosts.txt") }
    refused { placing.place("file:///sdcard/Documents/x.txt", "refusal/x.txt") }
    refused { placing.place(download.path + "/../../../../system/etc/hosts", "refusal/x.txt") }
    // The rest of the app's storage is no source either: its files, preferences and database, and the device marker's folder.
    val ownFile = File(TestFolder.context.filesDir, "secret.txt").apply { writeText("secret") }
    val markerFile = File(TestFolder.context.noBackupFilesDir, "outside.part").apply { writeText("x") }
    refused { placing.place(ownFile.path, "refusal/secret.txt") }
    refused { placing.place(markerFile.path, "refusal/x.txt") }
    // A host, a query or a fragment in a file URI would name another file than the path the check saw.
    refused { placing.place("file://host${download.path}", "refusal/x.txt") }
    refused { placing.place("file://${download.path}?x", "refusal/x.txt") }
    refused { placing.place("file://${download.path}#x", "refusal/x.txt") }
    assertEquals(true, ownFile.delete() && markerFile.delete())
    assertEquals(emptyList<String>(), tree.children(case)!!.map { it.name })
    assertEquals(null, tree.item(listOf("escaped.txt")))
    assertEquals(true, download.isFile)
    remove(tree, case)
  }
}
