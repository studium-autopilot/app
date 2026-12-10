package io.github.pdotwalt.studiumautopilot.documentfiles

import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

/** `removeLeftovers` at start: what a killed run left under hidden names is deleted or put back; nothing else is touched. */
@RunWith(AndroidJUnit4::class)
class LeftoversTest {
  private lateinit var case: List<String>
  private val tree get() = TestFolder.tree()

  @Before
  fun setUp() {
    case = TestFolder.case("leftovers")
  }

  @After
  fun tearDown() = remove(tree, case)

  private fun names(path: List<String>) = tree.children(path)!!.map { it.name }.sorted()

  @Test
  fun deletesCopiesAndPutsBackWhatASwapOrMoveHadParked() {
    val deep = case + listOf("Modul", "Kurs")
    // A copy that never got its name: deleted.
    TestFolder.put(deep + ".Folien.pdf.0123456789ab.moving", "half")
    // The old file of a swap killed before the new one had its name: put back.
    TestFolder.put(deep + ".Skript.pdf.0123456789ab.replaced", "old script")
    // The old file of a swap killed after the new one had its name: deleted.
    TestFolder.put(deep + ".Blatt.pdf.0123456789ab.replaced", "old sheet")
    TestFolder.put(deep + "Blatt.pdf", "new sheet")
    // A folder parked by a move: put back, under a free name when its own is taken.
    makeDirectory(tree, deep + listOf(".Übungen.0123456789ab.parked", "inside"))
    makeDirectory(tree, case + listOf(".Modul.fedcba987654.parked"))
    // The student's own hidden files that only look similar: kept.
    TestFolder.put(deep + ".Folien.moving", "student")
    TestFolder.put(deep + ".x.0123456789AB.moving", "student")
    TestFolder.put(deep + ".x.0123456789a.moving", "student")

    assertEquals(LeftoverCount(removed = 2, restored = 3), removeLeftovers(tree))

    assertEquals(
      listOf(".Folien.moving", ".x.0123456789AB.moving", ".x.0123456789a.moving", "Blatt.pdf", "Skript.pdf", "Übungen"),
      names(deep),
    )
    assertEquals("old script", TestFolder.text(deep + "Skript.pdf"))
    assertEquals("new sheet", TestFolder.text(deep + "Blatt.pdf"))
    assertEquals(listOf("inside"), names(deep + "Übungen"))
    assertEquals(listOf("Modul", "Modul (1)"), names(case))
    assertEquals(LeftoverCount(0, 0), removeLeftovers(tree))
  }

  @Test
  fun deletesTheOldFileOfAFinishedSwapWhoseHiddenNameCutALongName() {
    // 254 bytes: its hidden name has room for only the first 232, so the leftover names a file that never existed.
    val long = "L".repeat(250) + ".pdf"
    TestFolder.put(case + long, "new")
    TestFolder.put(case + HiddenNames.make(long, HiddenNames.Kind.REPLACED), "old")
    assertEquals(LeftoverCount(removed = 1, restored = 0), removeLeftovers(tree))
    assertEquals(listOf(long), names(case))
    assertEquals("new", TestFolder.text(case + long))
  }

  @Test
  fun leavesWhatThisProcessIsWorkingOn() {
    val path = case + ".Folien.pdf.0123456789ab.moving"
    TestFolder.put(path, "growing")
    HiddenNames.claim(tree.id(path))
    try {
      assertEquals(LeftoverCount(0, 0), removeLeftovers(tree))
      assertEquals("growing", TestFolder.text(path))
    } finally {
      HiddenNames.release(tree.id(path))
    }
    assertEquals(LeftoverCount(1, 0), removeLeftovers(tree))
  }

  @Test
  fun hiddenNamesFitAndroidsNameLimit() {
    val long = "ä".repeat(120) // 240 bytes, the most `safeFileName` gives
    val hidden = HiddenNames.make(long, HiddenNames.Kind.REPLACED)
    assert(hidden.toByteArray().size <= 255) { "${hidden.toByteArray().size} bytes" }
    assertEquals(HiddenNames.Kind.REPLACED, HiddenNames.parse(hidden)?.kind)
    assertEquals("Folien.pdf", HiddenNames.parse(HiddenNames.make("Folien.pdf", HiddenNames.Kind.MOVING))?.name)
  }
}
