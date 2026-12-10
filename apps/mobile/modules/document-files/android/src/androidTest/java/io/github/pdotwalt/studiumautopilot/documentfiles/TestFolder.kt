package io.github.pdotwalt.studiumautopilot.documentfiles

import android.content.Context
import android.content.Intent
import android.provider.DocumentsContract
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.BySelector
import androidx.test.uiautomator.StaleObjectException
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import java.io.File
import java.util.concurrent.TimeUnit
import java.util.regex.Pattern
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue

/**
 * The folder the tests work in: `Documents/SA-A3a-Test` on the emulator's shared storage, picked once per install through the
 * real system picker (driven with UiAutomator), so every test runs on a real persisted grant as the app gets it.
 */
internal object TestFolder {
  const val NAME = "SA-A3a-Test"
  const val SHELL_PATH = "/sdcard/Documents/$NAME"

  private val instrumentation get() = InstrumentationRegistry.getInstrumentation()
  val context: Context get() = instrumentation.targetContext
  private var picked: StudentTree? = null

  /** The picked folder, picking it first when this install has no grant yet. */
  @Synchronized
  fun tree(): StudentTree {
    picked?.let { return it }
    val access = TreeAccess(context)
    if (access.state() !is TreeAccess.State.Ready) pick(access)
    return access.tree().also { picked = it }
  }

  /** A new, empty folder for one test, at the picked folder's top. */
  fun case(name: String): List<String> {
    val path = listOf(name)
    remove(tree(), path)
    makeDirectory(tree(), path)
    return path
  }

  /** A file in the app's downloads folder (`tmp/` in its cache), as a finished download is. */
  fun download(bytes: ByteArray): File {
    val folder = Placing.downloads(context).apply { mkdirs() }
    return File.createTempFile("download", ".part", folder).apply { writeBytes(bytes) }
  }

  fun text(path: List<String>): String = String(readBytes(tree(), path))

  fun put(path: List<String>, text: String) = Placing(tree(), Placing.downloads(context)).place(download(text.toByteArray()).path, path.joinToString("/"))

  fun shell(command: String): String {
    val descriptor = instrumentation.uiAutomation.executeShellCommand(command)
    return android.os.ParcelFileDescriptor.AutoCloseInputStream(descriptor).use { String(it.readBytes()) }
  }

  private fun pick(access: TreeAccess) {
    shell("mkdir -p $SHELL_PATH")
    PickerHost.answers.clear()
    val start = DocumentsContract.buildDocumentUri(TreeAccess.LOCAL_AUTHORITY, "primary:Documents/$NAME")
    val pick = access.pickIntent().putExtra(DocumentsContract.EXTRA_INITIAL_URI, start)
    context.startActivity(
      Intent(context, PickerHost::class.java).putExtra(PickerHost.EXTRA_PICK, pick).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
    )
    val device = UiDevice.getInstance(instrumentation)
    click(device, By.text(Pattern.compile("(?i)use this folder")), 30_000) { "the picker showed no \"Use this folder\"" }
    click(device, By.res("android:id/button1"), 15_000) { "the picker asked for no confirmation" }
    val answer = checkNotNull(PickerHost.answers.poll(30, TimeUnit.SECONDS)) { "the picker gave no answer" }
    val result = access.accept(answer)
    assertTrue("picked $result", result is TreeAccess.Picked.Folder)
    assertEquals(NAME, (result as TreeAccess.Picked.Folder).name)
  }

  /**
   * Clicks what `selector` finds, finding it again while the picker redraws: the picker lays its window out anew once the folder's
   * listing has loaded, which makes a button found a moment before stale (`StaleObjectException` in two of three fresh picks).
   */
  private fun click(device: UiDevice, selector: BySelector, timeoutMs: Long, missing: () -> String) {
    val deadline = System.currentTimeMillis() + timeoutMs
    while (true) {
      val left = deadline - System.currentTimeMillis()
      val found = checkNotNull(device.wait(Until.findObject(selector), left.coerceAtLeast(0))) { missing() }
      try {
        found.click()
        return
      } catch (stale: StaleObjectException) {
        if (System.currentTimeMillis() >= deadline) throw stale
      }
    }
  }
}
