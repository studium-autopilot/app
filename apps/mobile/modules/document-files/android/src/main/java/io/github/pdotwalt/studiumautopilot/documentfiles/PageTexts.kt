package io.github.pdotwalt.studiumautopilot.documentfiles

import android.content.Context
import android.graphics.pdf.PdfRenderer
import android.graphics.pdf.PdfRendererPreV
import android.net.Uri
import android.os.Build
import android.os.ParcelFileDescriptor
import android.os.ext.SdkExtensions
import androidx.annotation.RequiresApi
import androidx.annotation.RequiresExtension
import io.legere.pdfiumandroid.core.unlocked.PdfiumCoreU
import java.text.Normalizer

/**
 * The text of each page of a PDF, as the iOS half gives it with PDFKit (`pageTexts` in `ios/DocumentFilesModule.swift`): one string
 * per page in order, "" for a page without text (a scan), null for a file that is missing, needs a password or isn't a PDF.
 *
 * Both engines are PDFium: Android's own where it has a text API (`PdfRenderer` from API 35, `PdfRendererPreV` on API 31–34 with the
 * S extension 13), else the copy the app bundles (PdfiumAndroid). So a phone that updates to Android 15 reads a PDF as before, and the
 * page keys it stored still match (docs/documents.md › States and new versions).
 */
internal object PageTexts {
  enum class Engine { PLATFORM, PLATFORM_PRE_V, BUNDLED }

  val engine: Engine
    get() = when {
      Build.VERSION.SDK_INT >= 35 -> Engine.PLATFORM
      Build.VERSION.SDK_INT >= 31 && SdkExtensions.getExtensionVersion(Build.VERSION_CODES.S) >= 13 -> Engine.PLATFORM_PRE_V
      else -> Engine.BUNDLED
    }

  private var bundled: PdfiumCoreU? = null

  /**
   * Opens `uri` (a document's content URI in the picked folder, or a download's `file://` URI) and reads every page. One PDF at a
   * time: PDFium is not thread-safe, and the bundled copy has no lock of its own.
   */
  @Synchronized
  fun read(context: Context, uri: Uri, engine: Engine = this.engine): List<String>? {
    val descriptor = try {
      context.contentResolver.openFileDescriptor(uri, "r")
    } catch (_: Exception) {
      null
    } ?: return null
    return descriptor.use {
      try {
        when (engine) {
          Engine.PLATFORM -> platform(it)
          Engine.PLATFORM_PRE_V -> platformPreV(it)
          Engine.BUNDLED -> bundled(context, it)
        }.map(::clean)
      } catch (_: Exception) {
        // IOException: not a PDF or a broken one; SecurityException (Android's) or PdfPasswordException (PDFium's): a password.
        null
      }
    }
  }

  /**
   * PDFium writes a hyphen it takes for a line-end break as U+0002 (or U+FFFE) and may drop the break: given back as "-" and a line
   * break, as PDFKit does, so the page diff joins the word ("Verfah-\nren"). A ligature glyph ("ﬁ") is spelt as its letters (NFKC
   * of the ligature alone: on the whole text NFKC would also turn "x³" into "x3", which PDFKit keeps).
   */
  fun clean(text: String): String = text.replace(LINE_END_HYPHEN, "-\n")
    .replace(LIGATURE) { Normalizer.normalize(it.value, Normalizer.Form.NFKC) }

  private val LINE_END_HYPHEN = Regex("[\u0002￾]")
  private val LIGATURE = Regex("[ﬀ-ﬆ]")

  @RequiresApi(35)
  private fun platform(descriptor: ParcelFileDescriptor): List<String> = PdfRenderer(descriptor).use { renderer ->
    (0 until renderer.pageCount).map { index ->
      renderer.openPage(index).use { page -> page.textContents.joinToString("\n") { it.text } }
    }
  }

  @RequiresExtension(extension = Build.VERSION_CODES.S, version = 13)
  private fun platformPreV(descriptor: ParcelFileDescriptor): List<String> = PdfRendererPreV(descriptor).use { renderer ->
    (0 until renderer.pageCount).map { index ->
      renderer.openPage(index).use { page -> page.textContents.joinToString("\n") { it.text } }
    }
  }

  private fun bundled(context: Context, descriptor: ParcelFileDescriptor): List<String> {
    val core = bundled ?: PdfiumCoreU(context.applicationContext).also { bundled = it }
    return core.newDocument(descriptor).use { document ->
      (0 until document.getPageCount()).map { index ->
        // Null only once the document is closed, which it isn't here.
        checkNotNull(document.openPage(index)).use { page ->
          page.openTextPage().use { text ->
            val count = text.textPageCountChars()
            if (count <= 0) "" else text.textPageGetText(0, count).orEmpty()
          }
        }
      }
    }
  }
}
