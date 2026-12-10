package io.github.pdotwalt.studiumautopilot.documentfiles

import androidx.test.ext.junit.runners.AndroidJUnit4
import expo.modules.kotlin.exception.CodedException
import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

/** list, info, stat, ensureLocal, sha256, readBytes, makeDirectory, remove and removeEmptyDirectory in the picked folder. */
@RunWith(AndroidJUnit4::class)
class FolderTest {
  private lateinit var case: List<String>
  private val tree get() = TestFolder.tree()

  @Before
  fun setUp() {
    case = TestFolder.case("folder")
  }

  @After
  fun tearDown() = remove(tree, case)

  private fun code(block: () -> Unit) = assertThrows(CodedException::class.java) { block() }.code

  @Test
  fun makesNestedFoldersAndTellsWhatIsThere() {
    val deep = case + listOf("BWL 101 Einführung", "Übungen", "Blatt 1")
    makeDirectory(tree, deep)
    makeDirectory(tree, deep) // nothing when it exists
    assertEquals(mapOf("directory" to true, "local" to true), info(tree, deep)?.filterKeys { it != "modifiedAt" })
    assertNull(info(tree, case + "missing"))
    assertNull(stat(tree, deep))
    assertEquals("local", ensureLocal(tree, deep))
    assertEquals("missing", ensureLocal(tree, case + "missing"))
    assertEquals(mapOf("directory" to true, "local" to true), info(tree, emptyList())?.filterKeys { it != "modifiedAt" })
  }

  @Test
  fun listsSortedWithoutHiddenEntries() {
    TestFolder.put(case + "b.pdf", "b")
    TestFolder.put(case + "a.pdf", "a")
    TestFolder.put(case + ".hidden", "h")
    makeDirectory(tree, case + "c")
    assertEquals(
      listOf(
        mapOf("name" to "a.pdf", "directory" to false),
        mapOf("name" to "b.pdf", "directory" to false),
        mapOf("name" to "c", "directory" to true),
      ),
      list(tree, case),
    )
    assertNull(list(tree, case + "a.pdf"))
    assertNull(list(tree, case + "missing"))
  }

  @Test
  fun infoAndStatOfAFile() {
    val before = System.currentTimeMillis() - 5_000
    TestFolder.put(case + "Folien.pdf", "abc")
    val item = info(tree, case + "Folien.pdf")!!
    assertEquals(false, item["directory"])
    assertEquals(true, item["local"])
    assertEquals(3.0, item["size"])
    assertTrue((item["modifiedAt"] as Double) >= before)
    assertEquals(mapOf("size" to 3.0, "modifiedAt" to item["modifiedAt"]), stat(tree, case + "Folien.pdf"))
    assertNull(stat(tree, case + "missing"))
  }

  @Test
  fun hashesAndReadsAFile() {
    TestFolder.put(case + "abc.txt", "abc")
    assertEquals("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", sha256(tree, case + "abc.txt"))
    assertArrayEquals("abc".toByteArray(), readBytes(tree, case + "abc.txt"))
    // Larger than one 1 MB read: the hash of 3 MiB of zeros.
    Placing(tree, Placing.downloads(TestFolder.context)).place(TestFolder.download(ByteArray(3 shl 20)).path, (case + "zeros").joinToString("/"))
    assertEquals(sha256Of(ByteArray(3 shl 20)), sha256(tree, case + "zeros"))
    assertEquals("ERR_NOT_FOUND", code { sha256(tree, case + "missing") })
    assertEquals("ERR_NOT_FOUND", code { readBytes(tree, case + "missing") })
    makeDirectory(tree, case + "dir")
    assertEquals("ERR_NOT_FOUND", code { sha256(tree, case + "dir") })
  }

  @Test
  fun removesFilesAndFolders() {
    TestFolder.put(case + "x.pdf", "x")
    TestFolder.put(case + listOf("sub", "y.pdf"), "y")
    remove(tree, case + "x.pdf")
    assertNull(info(tree, case + "x.pdf"))
    remove(tree, case + "x.pdf") // nothing when there is none
    remove(tree, case + "sub")
    assertNull(info(tree, case + "sub"))
  }

  @Test
  fun removesOnlyEmptyFolders() {
    makeDirectory(tree, case + "empty")
    TestFolder.put(case + listOf("hidden only", ".DS_Store"), "x")
    TestFolder.put(case + listOf("full", "a.pdf"), "a")
    removeEmptyDirectory(tree, case + "empty")
    removeEmptyDirectory(tree, case + "hidden only")
    removeEmptyDirectory(tree, case + "full")
    removeEmptyDirectory(tree, case + "missing")
    removeEmptyDirectory(tree, case + listOf("full", "a.pdf"))
    assertNull(info(tree, case + "empty"))
    assertEquals(listOf("full", "hidden only"), list(tree, case)!!.map { it["name"] })
    assertEquals("x", TestFolder.text(case + listOf("hidden only", ".DS_Store")))
  }

  @Test
  fun refusesAFolderWhereAFileIs() {
    TestFolder.put(case + "taken", "file")
    assertEquals("ERR_TARGET_EXISTS", code { makeDirectory(tree, case + listOf("taken", "sub")) })
    assertEquals("file", TestFolder.text(case + "taken"))
  }

  private fun sha256Of(bytes: ByteArray) =
    java.security.MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }
}
