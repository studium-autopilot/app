package io.github.pdotwalt.studiumautopilot.documentfiles

import android.net.Uri
import android.os.Build
import android.os.ext.SdkExtensions
import android.util.Log
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

/**
 * PDF page text on the device's engines (`PageTexts`): the demo's PDFs and invented ones (`pdf-fixtures.mjs`, which also writes
 * the text each page holds), read from a download's `file://` URI and from the picked folder's content URIs. Every engine this
 * device has runs: on API 35+ Android's two and the bundled PDFium, below only the bundled one.
 */
@RunWith(AndroidJUnit4::class)
class PageTextsTest {
  private val context get() = TestFolder.context
  private val assets get() = InstrumentationRegistry.getInstrumentation().context.assets
  private val expected by lazy { JSONObject(assets.open("pdf/expected.json").bufferedReader().readText()) }

  private val engines: List<PageTexts.Engine>
    get() = buildList {
      if (Build.VERSION.SDK_INT >= 35) add(PageTexts.Engine.PLATFORM)
      if (Build.VERSION.SDK_INT >= 31 && SdkExtensions.getExtensionVersion(Build.VERSION_CODES.S) >= 13) add(PageTexts.Engine.PLATFORM_PRE_V)
      add(PageTexts.Engine.BUNDLED)
    }

  private fun download(name: String): Uri = Uri.fromFile(TestFolder.download(assets.open("pdf/$name").readBytes()))

  private fun expectedPages(name: String): List<String> = expected.getJSONArray(name).let { pages -> List(pages.length()) { pages.getString(it) } }

  @Test
  fun readsEveryPageOfTheDemosPdfsAsTheDemoWroteIt() {
    Log.i(TAG, "API ${Build.VERSION.SDK_INT}, engines $engines, default ${PageTexts.engine}")
    for (name in expected.keys().asSequence().filter { !expected.isNull(it) }) {
      val written = expectedPages(name)
      for (engine in engines) {
        val read = checkNotNull(PageTexts.read(context, download(name), engine)) { "$name: no text with $engine" }
        Log.i(TAG, "$name $engine ${JSONArray(read)}")
        assertEquals("$name: pages with $engine", written.size, read.size)
        read.forEachIndexed { index, text -> assertEquals("$name page ${index + 1} with $engine", words(written[index]), words(text)) }
      }
    }
  }

  @Test
  fun joinsAWordHyphenatedAtALineEndAndSpellsLigaturesAsLetters() {
    for (engine in engines) {
      val page = checkNotNull(PageTexts.read(context, download("invented.pdf"), engine))[0]
      assertTrue("$engine: $page", Regex("Verfah-[ \t]*\r?\n\\s*ren").containsMatchIn(page))
      assertTrue("$engine: $page", "finanzplan" in page && "flussrechnung" in page)
    }
    assertEquals("Verfah-\nren", PageTexts.clean("Verfah\u0002ren"))
    assertEquals("Verfah-\nren", PageTexts.clean("Verfah￾ren"))
    assertEquals("finanzplan, x³", PageTexts.clean("ﬁnanzplan, x³"))
  }

  @Test
  fun givesAPageWithoutTextAsEmptyAndKeepsThePageNumbers() {
    for (engine in engines) {
      val read = checkNotNull(PageTexts.read(context, download("invented.pdf"), engine))
      assertEquals("$engine", 3, read.size)
      assertEquals("$engine", "", read[1])
      assertEquals("$engine", listOf("seite", "drei"), words(read[2]))
    }
  }

  @Test
  fun refusesALockedPdfAFileThatIsNoPdfAndAMissingFile() {
    val notPdf = Uri.fromFile(TestFolder.download("Das ist kein PDF.".toByteArray()))
    val missing = Uri.fromFile(File(context.cacheDir, "nicht-da.pdf"))
    for (engine in engines) {
      assertNull("$engine locked", PageTexts.read(context, download("locked.pdf"), engine))
      assertNull("$engine not a PDF", PageTexts.read(context, notPdf, engine))
      assertNull("$engine missing", PageTexts.read(context, missing, engine))
    }
  }

  @Test
  fun readsFilesInThePickedFolderByTheirContentUris() {
    val case = TestFolder.case("pagetexts")
    try {
      val tree = TestFolder.tree()
      Placing(tree, Placing.downloads(context)).place(TestFolder.download(assets.open("pdf/b180-kapitel-3-v2.pdf").readBytes()).path, (case + "B180 Folien.pdf").joinToString("/"))
      for (engine in engines) {
        val read = checkNotNull(PageTexts.read(context, tree.uri(case + "B180 Folien.pdf"), engine)) { "$engine" }
        assertEquals("$engine", expectedPages("b180-kapitel-3-v2.pdf").map(::words), read.map(::words))
        assertNull("$engine", PageTexts.read(context, tree.uri(case + "fehlt.pdf"), engine))
      }
    } finally {
      remove(TestFolder.tree(), case)
    }
  }

  private companion object {
    const val TAG = "PageTextsTest"

    /**
     * The words of a page as the page diff compares them (`packages/uni/src/documents/pageDiff.ts`, `normalizePageText`): a word
     * hyphenated at a line end joined, lower case, only runs of letters and digits.
     */
    fun words(text: String): List<String> = text.replace(Regex("(\\p{Ll})-[ \\t]*\\r?\\n\\s*(\\p{Ll})"), "$1$2").lowercase()
      .split(Regex("[^\\p{L}\\p{N}]+")).filter { it.isNotEmpty() }
  }
}
