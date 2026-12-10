package io.github.pdotwalt.studiumautopilot.documentfiles

import androidx.test.ext.junit.runners.AndroidJUnit4
import expo.modules.kotlin.exception.CodedException
import java.io.File
import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

/** `place`: a download appears only whole, a replace swaps, moves inside the folder, and what is refused. */
@RunWith(AndroidJUnit4::class)
class PlaceTest {
  private lateinit var case: List<String>
  private val tree get() = TestFolder.tree()
  private val big = ByteArray(3 shl 20) { (it % 251).toByte() }

  @Before
  fun setUp() {
    case = TestFolder.case("place")
  }

  @After
  fun tearDown() = remove(tree, case)

  private fun placing(onStaged: () -> Unit = {}) = Placing(tree, Placing.sources(TestFolder.context), onStaged)
  private fun at(vararg names: String) = (case + names).joinToString("/")
  private fun names(path: List<String> = case) = tree.children(path)!!.map { it.name }.sorted()
  private val staged = Regex("""^\.Folien\.pdf\.[0-9a-f]{12}\.moving$""")

  @Test
  fun aRenameThatChangesOnlyTheCaseKeepsTheFile() {
    // On the shared storage's volume, which ignores case, "Folien.pdf" is the source itself: a swap would park and lose it.
    TestFolder.put(case + "folien.pdf", "slides")
    placing().place(at("folien.pdf"), at("Folien.pdf"))
    assertEquals(listOf("Folien.pdf"), names())
    assertEquals("slides", TestFolder.text(case + "Folien.pdf"))
  }

  @Test
  fun placeNewNeverReplaces() {
    TestFolder.put(case + "Folien.pdf", "old")
    val download = TestFolder.download("new".toByteArray())
    val refusal = assertThrows(CodedException::class.java) { placing().place(download.path, at("Folien.pdf"), replace = false) }
    assertEquals("ERR_TARGET_EXISTS", refusal.code)
    assertEquals("old", TestFolder.text(case + "Folien.pdf"))
    assertEquals(listOf("Folien.pdf"), names())
  }

  @Test
  fun aPickedCopyIsAddedFromTheDocumentPickersCache() {
    // "Datei hinzufügen": expo-document-picker copies the picked file to the cache's DocumentPicker/, not to tmp/.
    val picked = File(TestFolder.context.cacheDir, "DocumentPicker/place-test/Altklausur.pdf").apply { parentFile!!.mkdirs(); writeText("exam") }
    placing().place(picked.path, at("Altklausur.pdf"), replace = false)
    assertEquals("exam", TestFolder.text(case + "Altklausur.pdf"))
    assertFalse(picked.exists())
    picked.parentFile!!.delete()
  }

  @Test
  fun aNewDownloadAppearsOnlyWhole() {
    val download = TestFolder.download(big)
    var seen = false
    placing {
      // The whole copy sits under a hidden name next to the target; the target isn't there yet, and no listing shows the copy.
      val hidden = tree.children(case + "Kurs")!!.single()
      assertTrue(hidden.name, staged.matches(hidden.name))
      assertEquals(big.size.toLong(), hidden.size)
      assertNull(tree.item(case + listOf("Kurs", "Folien.pdf")))
      assertEquals(emptyList<Any>(), list(tree, case + "Kurs"))
      seen = true
    }.place(download.path, at("Kurs", "Folien.pdf"))
    assertTrue(seen)
    assertArrayEquals(big, readBytes(tree, case + listOf("Kurs", "Folien.pdf")))
    assertEquals(listOf("Folien.pdf"), names(case + "Kurs"))
    assertFalse("the download is moved, not copied", download.exists())
  }

  @Test
  fun aReplacedFileKeepsItsOldBytesUntilTheNewOnesAreWhole() {
    TestFolder.put(case + "Folien.pdf", "old")
    var seen = false
    placing {
      assertEquals("old", TestFolder.text(case + "Folien.pdf"))
      assertTrue(names().any { staged.matches(it) })
      seen = true
    }.place(TestFolder.download(big).path, at("Folien.pdf"))
    assertTrue(seen)
    assertArrayEquals(big, readBytes(tree, case + "Folien.pdf"))
    assertEquals("no hidden copy or old file is left", listOf("Folien.pdf"), names())
  }

  @Test
  fun aFailedCopyLeavesTheTargetAndNoHiddenFile() {
    TestFolder.put(case + "Folien.pdf", "old")
    val download = TestFolder.download(big)
    assertThrows(IllegalStateException::class.java) {
      placing { throw IllegalStateException("killed") }.place(download.path, at("Folien.pdf"))
    }
    assertEquals("old", TestFolder.text(case + "Folien.pdf"))
    assertEquals(listOf("Folien.pdf"), names())
    assertTrue("the download stays for a retry", download.exists())
  }

  @Test
  fun movesInsideTheFolder() {
    TestFolder.put(case + listOf("A", "x.pdf"), "x")
    placing().place(at("A", "x.pdf"), at("A", "y.pdf")) // a rename
    assertEquals(listOf("y.pdf"), names(case + "A"))
    placing().place(at("A", "y.pdf"), at("B", "C", "y.pdf")) // a move into a new folder
    assertEquals("x", TestFolder.text(case + listOf("B", "C", "y.pdf")))
    assertEquals(emptyList<String>(), names(case + "A"))
    placing().place(at("B", "C", "y.pdf"), at("A", "z.pdf")) // a move with a new name
    assertEquals("x", TestFolder.text(case + listOf("A", "z.pdf")))
    placing().place(at("A", "z.pdf"), at("A", "z.pdf")) // onto itself: nothing
    assertEquals("x", TestFolder.text(case + listOf("A", "z.pdf")))
  }

  @Test
  fun movesAFolderWithItsFiles() {
    TestFolder.put(case + listOf("Alt", "Blatt 1", "a.pdf"), "a")
    placing().place(at("Alt", "Blatt 1"), at("Neu", "Blatt 1"))
    assertEquals("a", TestFolder.text(case + listOf("Neu", "Blatt 1", "a.pdf")))
    assertNull(tree.item(case + listOf("Alt", "Blatt 1")))
  }

  @Test
  fun aMoveReplacesAFileAndParksANameTakenInTheTargetFolder() {
    TestFolder.put(case + listOf("A", "x.pdf"), "new")
    TestFolder.put(case + listOf("B", "x.pdf"), "other")
    TestFolder.put(case + listOf("B", "y.pdf"), "old")
    // x.pdf is taken in B, so the move parks the file under a hidden name first; y.pdf is replaced.
    placing().place(at("A", "x.pdf"), at("B", "y.pdf"))
    assertEquals("new", TestFolder.text(case + listOf("B", "y.pdf")))
    assertEquals("other", TestFolder.text(case + listOf("B", "x.pdf")))
    assertEquals(listOf("x.pdf", "y.pdf"), names(case + "B"))
    assertEquals(emptyList<String>(), names(case + "A"))
  }

  @Test
  fun refusesToReplaceAFolderOrMoveWhatIsMissing() {
    makeDirectory(tree, case + "Folien.pdf")
    TestFolder.put(case + "file.pdf", "f")
    makeDirectory(tree, case + "dir")
    fun code(block: () -> Unit) = assertThrows(CodedException::class.java) { block() }.code
    assertEquals("ERR_TARGET_EXISTS", code { placing().place(TestFolder.download(big).path, at("Folien.pdf")) })
    assertEquals("ERR_TARGET_EXISTS", code { placing().place(at("dir"), at("file.pdf")) })
    assertEquals("ERR_TARGET_EXISTS", code { placing().place(at("file.pdf"), at("dir")) })
    assertEquals("ERR_NOT_FOUND", code { placing().place(at("missing.pdf"), at("x.pdf")) })
    assertEquals("ERR_NOT_FOUND", code { placing().place(Placing.downloads(TestFolder.context).path + "/missing", at("x.pdf")) })
    assertEquals(listOf("Folien.pdf", "dir", "file.pdf"), names())
  }
}
