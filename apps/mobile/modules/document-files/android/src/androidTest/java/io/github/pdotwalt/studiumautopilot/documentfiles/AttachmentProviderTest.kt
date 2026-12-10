package io.github.pdotwalt.studiumautopilot.documentfiles

import android.content.ComponentName
import android.content.Intent
import android.net.Uri
import androidx.core.content.FileProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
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

/**
 * The Postfach's attachments leave the app only through `AttachmentProvider`, whose paths hold the attachments folder alone: a
 * content URI for any other file of the app, the database included, is refused, also one built by hand with `..`.
 */
@RunWith(AndroidJUnit4::class)
class AttachmentProviderTest {
  private val context = TestFolder.context
  private val authority = AttachmentProvider.authority(context)
  private val folder = File(context.cacheDir, AttachmentProvider.FOLDER)
  private val handing = Handing(context) { TestFolder.tree() }

  /** The files a widened path would expose: the database (expo-sqlite's folder), preferences, the cache, a download. */
  private val others by lazy {
    listOf(
      File(context.filesDir, "SQLite/studium.db"),
      File(context.dataDir, "shared_prefs/document-files.xml"),
      File(context.cacheDir, "other.txt"),
      File(context.cacheDir, "tmp/download.part"),
      File(context.cacheDir, "tmp/postfach-other/x.pdf"),
      File(context.filesDir, "tmp/postfach/x.pdf"),
    ).onEach { it.parentFile!!.mkdirs(); it.writeText("secret") }
  }

  @Before
  fun setUp() {
    folder.deleteRecursively()
  }

  @After
  fun tearDown() {
    folder.deleteRecursively()
    others.forEach(File::delete)
  }

  /** What a shell command wrote to stdout and stderr, where `content` reports a refusal. */
  private fun shellErrors(command: String): String {
    val (out, input, err) = InstrumentationRegistry.getInstrumentation().uiAutomation.executeShellCommandRwe(command)
    input.close()
    val read = { fd: android.os.ParcelFileDescriptor -> android.os.ParcelFileDescriptor.AutoCloseInputStream(fd).use { String(it.readBytes()) } }
    return read(out) + read(err)
  }

  private fun attachment(name: String, bytes: ByteArray): File =
    File(folder, "a1b2c3/$name").apply { parentFile!!.mkdirs(); writeBytes(bytes) }

  @Test
  fun anAttachmentGoesOutAsTheProvidersUriReadOnly() {
    val bytes = "%PDF-1.4 Merkblatt".toByteArray()
    val file = attachment("Merkblatt Prüfungsanmeldung.pdf", bytes)
    val shared = checkNotNull(handing.resolve(Uri.fromFile(file).toString()))
    assertEquals("content", shared.uri.scheme)
    assertEquals(authority, shared.uri.authority)
    assertEquals("application/pdf", shared.type)
    assertFalse(shared.writable)
    assertArrayEquals(bytes, context.contentResolver.openInputStream(shared.uri)!!.use { it.readBytes() })
    val intent = checkNotNull(Handing.viewIntent(shared))
    assertEquals(Intent.FLAG_GRANT_READ_URI_PERMISSION, intent.flags and (Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION))
  }

  @Test
  fun anAttachmentThatIsGoneIsMissing() {
    assertNull(handing.resolve(Uri.fromFile(File(folder, "gone/x.pdf")).toString()))
  }

  @Test
  fun theProviderGivesNoUriForAnyOtherFileOfTheApp() {
    for (file in others) {
      assertThrows("a URI for $file", IllegalArgumentException::class.java) { FileProvider.getUriForFile(context, authority, file) }
    }
  }

  @Test
  fun theModuleRefusesEveryOtherFileOfTheApp() {
    val escapes = others.map { Uri.fromFile(it).toString() } +
      "file://${folder.path}/../../../files/SQLite/studium.db" +
      "file://${folder.path}/../postfach-other/x.pdf"
    for (location in escapes) {
      val error = assertThrows(location, CodedException::class.java) { handing.resolve(location) }
      assertEquals("ERR_INVALID_PATH", error.code)
    }
  }

  @Test
  fun aUriBuiltByHandOutOfTheFolderIsRefusedWhenOpened() {
    others
    for (path in listOf("postfach/../../files/SQLite/studium.db", "postfach/%2E%2E/%2E%2E/files/SQLite/studium.db", "postfach/../other.txt")) {
      val uri = Uri.parse("content://$authority/$path")
      val refused = runCatching { context.contentResolver.openInputStream(uri)!!.use { it.readBytes() } }
      assertTrue("$uri was readable", refused.isFailure)
    }
  }

  @Test
  fun noOtherAppReachesItWithoutTheTapsGrant() {
    val provider = context.packageManager.getProviderInfo(ComponentName(context, AttachmentProvider::class.java), 0)
    assertFalse(provider.exported)
    assertTrue(provider.grantUriPermissions)
    val file = attachment("Merkblatt.pdf", "%PDF".toByteArray())
    val uri = checkNotNull(handing.resolve(Uri.fromFile(file).toString())).uri
    // The shell is another app: without a grant the provider turns it away.
    val answer = shellErrors("content read --uri $uri")
    assertTrue(answer, answer.contains("Permission Denial") || answer.contains("SecurityException"))
  }
}
