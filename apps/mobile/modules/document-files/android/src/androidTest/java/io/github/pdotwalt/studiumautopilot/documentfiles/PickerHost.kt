package io.github.pdotwalt.studiumautopilot.documentfiles

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import java.util.concurrent.LinkedBlockingQueue

/** Starts the picker intent it was given and puts the picker's answer in `answers` (`Uri.EMPTY` when closed). */
class PickerHost : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    @Suppress("DEPRECATION")
    val pick = intent.getParcelableExtra<Intent>(EXTRA_PICK)
    if (savedInstanceState == null && pick != null) startActivityForResult(pick, 1)
  }

  @Deprecated("The tests use the platform's result API, as the module does")
  override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
    super.onActivityResult(requestCode, resultCode, data)
    answers.offer(if (resultCode == RESULT_OK) data?.data ?: Uri.EMPTY else Uri.EMPTY)
    finish()
  }

  companion object {
    const val EXTRA_PICK = "pick"
    val answers = LinkedBlockingQueue<Uri>()
  }
}
