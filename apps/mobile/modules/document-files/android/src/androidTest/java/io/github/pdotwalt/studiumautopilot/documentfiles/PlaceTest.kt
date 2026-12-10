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
}
