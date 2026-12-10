package io.github.pdotwalt.studiumautopilot.documentfiles

import android.net.Uri
import android.os.Environment
import android.provider.DocumentsContract
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test
import org.junit.runner.RunWith

/**
 * The picked folder: only Android's own file-system provider is accepted, and its grant outlives the process.
 *
 * `readableAfterRestart` runs only when asked (`-e afterRestart 1`): after `writeForRestart` in an earlier run, `am force-stop` of
 * the test package, and a new `am instrument`, it must read the folder without a new pick.
 */
@RunWith(AndroidJUnit4::class)
class TreeAccessTest {
  private val context get() = TestFolder.context
  private val resolver get() = context.contentResolver

  @Test
  fun refusesFoldersOfOtherProvidersWithoutTakingAGrant() {
    TestFolder.tree()
    val access = TreeAccess(context)
    val before = resolver.persistedUriPermissions.map { it.uri }
    val stateBefore = access.state()
    val others = listOf(
      "content://com.google.android.apps.docs.storage/tree/acc%3D1%3Bdoc%3Dencoded%3Dabc", // Google Drive
      "content://com.android.providers.downloads.documents/tree/downloads",
      "content://com.android.providers.media.documents/tree/documents_root",
      "content://com.nextcloud.client.documents/tree/1%2F",
      // The right provider, but a single document rather than a folder tree, and a lookalike authority.
      "content://com.android.externalstorage.documents/document/primary%3ADocuments",
      "content://com.android.externalstorage.documents.evil/tree/primary%3ADocuments",
      "file:///sdcard/Documents",
    )
    for (uri in others) assertEquals(uri, TreeAccess.Picked.NotLocal, access.accept(Uri.parse(uri)))
    assertEquals(TreeAccess.Picked.Cancelled, access.accept(null))
    assertEquals(before, resolver.persistedUriPermissions.map { it.uri })
    assertEquals(stateBefore, access.state())
  }

  @Test
  fun keepsTheGrantOfThePickedFolder() {
    TestFolder.tree()
    val state = TreeAccess(context).state()
    assertTrue("$state", state is TreeAccess.State.Ready)
    state as TreeAccess.State.Ready
    assertEquals(TestFolder.NAME, state.name)
    assertEquals(TreeAccess.LOCAL_AUTHORITY, state.uri.authority)
    val grant = resolver.persistedUriPermissions.single { it.uri == state.uri }
    assertTrue(grant.isReadPermission && grant.isWritePermission)
  }

  @Test
  fun suggestsDocumentsStudiumAutopilotAndMakesIt() {
    val start = TreeAccess(context).suggestedStart()
    assertEquals(TreeAccess.LOCAL_AUTHORITY, start.authority)
    assertEquals("primary:Documents/Studium Autopilot", DocumentsContract.getDocumentId(start))
    @Suppress("DEPRECATION")
    val documents = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS)
    assertTrue(java.io.File(documents, TreeAccess.SUGGESTED_FOLDER).isDirectory)
  }

  @Test
  fun writeForRestart() {
    TestFolder.put(listOf("kept after restart.txt"), "kept")
    assertEquals("kept", TestFolder.text(listOf("kept after restart.txt")))
  }

  @Test
  fun readableAfterRestart() {
    assumeTrue(InstrumentationRegistry.getArguments().getString("afterRestart") == "1")
    // No pick: the grant from the earlier process must still be there.
    val state = TreeAccess(context).state()
    assertTrue("$state", state is TreeAccess.State.Ready)
    val tree = TreeAccess(context).tree()
    assertTrue(list(tree, emptyList())!!.any { it["name"] == "kept after restart.txt" })
    assertEquals("kept", String(readBytes(tree, listOf("kept after restart.txt"))))
  }

  @Test
  fun deviceMarker() {
    val marker = DeviceMarker(context)
    java.io.File(context.noBackupFilesDir, "device-marker").delete()
    assertEquals(false, marker.present())
    assertEquals(true, marker.set())
    assertEquals(true, marker.present())
  }
}
