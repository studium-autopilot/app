package io.github.pdotwalt.studiumautopilot.documentfiles

import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

/**
 * The module's calls run side by side (`DocumentFilesModule`: on the IO pool, not one queue), so a leftover sweep may walk the
 * folder while `place` works. Each hidden name `place` gives is claimed before the provider call that makes it: a sweep run right
 * after every create, rename and move (the old gap between the call and its claim) must leave the place alone.
 */
@RunWith(AndroidJUnit4::class)
class SweepDuringPlaceTest {
  private lateinit var case: List<String>
  private val tree get() = TestFolder.tree()

  @Before
  fun setUp() {
    case = TestFolder.case("sweep")
  }

  @After
  fun tearDown() = remove(tree, case)

  /** A tree on the picked folder that sweeps the whole folder after each of its provider changes, and what each sweep did. */
  private fun sweeping(): Pair<StudentTree, List<LeftoverCount>> {
    val counts = mutableListOf<LeftoverCount>()
    var inSweep = false
    lateinit var watched: StudentTree
    watched = StudentTree(TestFolder.context.contentResolver, tree.treeUri) {
      if (!inSweep) {
        inSweep = true
        try {
          counts += removeLeftovers(watched)
        } finally {
          inSweep = false
        }
      }
    }
    return watched to counts
  }

  private fun at(vararg names: String) = (case + names).joinToString("/")
  private fun names(path: List<String>) = tree.children(path)!!.map { it.name }.sorted()

  @Test
  fun aDownloadReplacingAFile() {
    TestFolder.put(case + "Folien.pdf", "old")
    val (watched, counts) = sweeping()
    Placing(watched, Placing.downloads(TestFolder.context)).place(TestFolder.download("new".toByteArray()).path, at("Folien.pdf"))
    assertEquals("new", TestFolder.text(case + "Folien.pdf"))
    assertEquals(listOf("Folien.pdf"), names(case))
    assertEquals(true, counts.isNotEmpty())
    assertEquals(emptyList<LeftoverCount>(), counts.filter { it != LeftoverCount(0, 0) })
  }

  @Test
  fun aMoveThatParksAndReplaces() {
    TestFolder.put(case + listOf("A", "x.pdf"), "new")
    TestFolder.put(case + listOf("B", "x.pdf"), "other")
    TestFolder.put(case + listOf("B", "y.pdf"), "old")
    val (watched, counts) = sweeping()
    Placing(watched, Placing.downloads(TestFolder.context)).place(at("A", "x.pdf"), at("B", "y.pdf"))
    assertEquals("new", TestFolder.text(case + listOf("B", "y.pdf")))
    assertEquals("other", TestFolder.text(case + listOf("B", "x.pdf")))
    assertEquals(listOf("x.pdf", "y.pdf"), names(case + "B"))
    assertEquals(emptyList<String>(), names(case + "A"))
    assertEquals(emptyList<LeftoverCount>(), counts.filter { it != LeftoverCount(0, 0) })
  }
}
