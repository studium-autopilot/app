package io.github.pdotwalt.studiumautopilot.documentfiles

import android.content.Intent
import android.net.Uri
import android.provider.DocumentsContract
import androidx.test.ext.junit.runners.AndroidJUnit4
import expo.modules.kotlin.exception.CodedException
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

/**
 * Opening and sharing documents of the picked folder (`Handing`): each goes by its own content URI in the tree, in place, with
 * the intent's grant; nothing outside the folder is ever handed out.
 */
@RunWith(AndroidJUnit4::class)
class HandingTest {
  private lateinit var case: List<String>
  private val tree get() = TestFolder.tree()
  private val handing get() = Handing(TestFolder.context) { tree }

  @Before
  fun setUp() {
    case = TestFolder.case("handing")
  }

  @After
  fun tearDown() = remove(tree, case)

  private fun refused(location: String) =
    assertEquals("ERR_INVALID_PATH", assertThrows(CodedException::class.java) { handing.resolve(location) }.code)

  @Test
  fun resolvesADocumentToItsOwnUriInTheTreeWritable() {
    val path = case + listOf("E230 Makro II", "Reading List.pdf")
    TestFolder.put(path, "%PDF-1.4")
    val shared = checkNotNull(handing.resolve(tree.uri(path).toString()))
    assertEquals(tree.uri(path), shared.uri)
    assertEquals("application/pdf", shared.type)
    assertTrue(shared.writable)
    // In place: the URI reads the very file in the folder.
    assertEquals("%PDF-1.4", TestFolder.context.contentResolver.openInputStream(shared.uri)!!.use { String(it.readBytes()) })
  }

  @Test
  fun aDocumentThatIsGoneIsMissing() {
    assertNull(handing.resolve(tree.uri(case + "Gone.pdf").toString()))
  }

  @Test
  fun refusesFoldersAndAnythingOutsideThePickedFolder() {
    refused(tree.uri(case).toString())
    refused(tree.uri(emptyList()).toString())
    val treeId = DocumentsContract.getTreeDocumentId(tree.treeUri)
    // Another item of the same volume, through this tree's URI.
    refused(DocumentsContract.buildDocumentUriUsingTree(tree.treeUri, "primary:Download/x.pdf").toString())
    refused(DocumentsContract.buildDocumentUriUsingTree(tree.treeUri, "$treeId/../Download/x.pdf").toString())
    // Another tree, another provider, a plain document URI without the tree.
    val other = DocumentsContract.buildTreeDocumentUri(TreeAccess.LOCAL_AUTHORITY, "primary:Download")
    refused(DocumentsContract.buildDocumentUriUsingTree(other, "primary:Download/x.pdf").toString())
    refused("content://media/external/file/1")
    refused(DocumentsContract.buildDocumentUri(TreeAccess.LOCAL_AUTHORITY, "$treeId/handing/x.pdf").toString())
    refused("https://example.org/x.pdf")
    refused("x.pdf")
  }

  @Test
  fun opensReadAndWriteForADocument() {
    val path = case + "Folien.pdf"
    TestFolder.put(path, "%PDF")
    val intent = checkNotNull(Handing.viewIntent(checkNotNull(handing.resolve(tree.uri(path).toString()))))
    assertEquals(Intent.ACTION_VIEW, intent.action)
    assertEquals(tree.uri(path), intent.data)
    assertEquals("application/pdf", intent.type)
    val grant = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION
    assertEquals(grant, intent.flags and grant)
    assertEquals(0, intent.flags and Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION)
  }

  @Test
  fun handsAFileOfNoKnownTypeToNoApp() {
    val path = case + "Notizen.xyzq"
    TestFolder.put(path, "eigene Notizen")
    val shared = checkNotNull(handing.resolve(tree.uri(path).toString()))
    assertEquals("application/octet-stream", shared.type)
    assertNull(Handing.viewIntent(shared))
  }

  @Test
  fun sharesThreeDocumentsInOneSheetReadOnly() {
    val paths = listOf("a.pdf", "b.pdf", "c.pdf").map { case + it }
    paths.forEach { TestFolder.put(it, it.last()) }
    val shared = paths.map { checkNotNull(handing.resolve(tree.uri(it).toString())) }
    val chooser = Handing.shareIntent(shared)
    assertEquals(Intent.ACTION_CHOOSER, chooser.action)
    val send = checkNotNull(chooser.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java))
    assertEquals(Intent.ACTION_SEND_MULTIPLE, send.action)
    assertEquals("application/pdf", send.type)
    assertEquals(paths.map(tree::uri), send.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri::class.java))
    assertEquals(paths.map(tree::uri), (0 until send.clipData!!.itemCount).map { send.clipData!!.getItemAt(it).uri })
    assertEquals(Intent.FLAG_GRANT_READ_URI_PERMISSION, send.flags and Intent.FLAG_GRANT_READ_URI_PERMISSION)
    assertEquals(0, send.flags and Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
    // The chooser carries the URIs and the read grant on to the app picked in it.
    assertEquals(3, chooser.clipData!!.itemCount)
    assertTrue(chooser.flags and Intent.FLAG_GRANT_READ_URI_PERMISSION != 0)
  }

  @Test
  fun sharesOneDocumentAsASend() {
    val path = case + "Folien.pdf"
    TestFolder.put(path, "%PDF")
    val send = checkNotNull(
      Handing.shareIntent(listOf(checkNotNull(handing.resolve(tree.uri(path).toString()))))
        .getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java),
    )
    assertEquals(Intent.ACTION_SEND, send.action)
    assertEquals(tree.uri(path), send.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java))
  }

  @Test
  fun namesOneTypeForMixedFiles() {
    assertEquals("application/pdf", Handing.commonType(listOf("application/pdf", "application/pdf")))
    assertEquals("image/*", Handing.commonType(listOf("image/png", "image/jpeg")))
    assertEquals("*/*", Handing.commonType(listOf("image/png", "application/pdf")))
    assertEquals("application/octet-stream", Handing.typeOf(null, "Notizen.xyzq"))
    assertEquals("application/pdf", Handing.typeOf("application/octet-stream", "Folien.PDF"))
    assertFalse(Handing.typeOf(null, "Folien.pdf").isEmpty())
  }
}
