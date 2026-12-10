package io.github.pdotwalt.studiumautopilot.documentfiles

import android.os.Process
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.assertEquals
import org.junit.Assert.fail
import org.junit.Assume.assumeTrue
import org.junit.Test
import org.junit.runner.RunWith

/**
 * A run killed while it replaced a student's file, across two processes (`restart-check.sh` runs them; skipped otherwise):
 * `killWhileReplacing` (`-e killedPlace kill`) kills its own process right after the provider hid the old file under its hidden
 * name, before the new one took the name. `afterTheKill` (`-e killedPlace after`), in a new process, finds the file missing from
 * the listing, and back with the student's bytes after the sweep the app runs before its first operation at start.
 */
@RunWith(AndroidJUnit4::class)
class KilledPlaceTest {
  private val case = listOf("killed while replacing")
  private val file = case + "Folien.pdf"
  private val step get() = InstrumentationRegistry.getArguments().getString("killedPlace")

  @Test
  fun killWhileReplacing() {
    assumeTrue(step == "kill")
    TestFolder.case(case.single())
    TestFolder.put(file, "old, the student's")
    val folder = TestFolder.tree()
    val killing = StudentTree(TestFolder.context.contentResolver, folder.treeUri) {
      val hidden = folder.children(case)!!.mapNotNull { HiddenNames.parse(it.name)?.kind }
      if (HiddenNames.Kind.REPLACED in hidden) Process.killProcess(Process.myPid())
    }
    Placing(killing, Placing.downloads(TestFolder.context)).place(TestFolder.download("new from ILIAS".toByteArray()).path, file.joinToString("/"))
    fail("the process lived on after the old file was hidden")
  }

  @Test
  fun afterTheKill() {
    assumeTrue(step == "after")
    val tree = TestFolder.tree()
    val hidden = tree.children(case)!!.map { HiddenNames.parse(it.name)?.kind }
    assertEquals("what the kill left", setOf(HiddenNames.Kind.MOVING, HiddenNames.Kind.REPLACED), hidden.toSet())
    assertEquals("the student's file is only under its hidden name", emptyList<Any>(), list(tree, case))
    assertEquals(LeftoverCount(removed = 1, restored = 1), removeLeftovers(tree))
    assertEquals(listOf("Folien.pdf"), list(tree, case)!!.map { it["name"] })
    assertEquals("old, the student's", TestFolder.text(file))
    remove(tree, case)
  }
}
