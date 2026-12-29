package io.github.pdotwalt.studiumautopilot.datause

import android.content.Context
import android.net.ConnectivityManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * What the network the phone uses now costs the student: "metered" on mobile data or a Wi-Fi marked as metered, "saving" when
 * Data Saver is on there too, else "free".
 */
class DataUseModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("DataUse")

    Function("now") {
      val network = appContext.reactContext?.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
      when {
        network == null || !network.isActiveNetworkMetered -> "free"
        network.restrictBackgroundStatus == ConnectivityManager.RESTRICT_BACKGROUND_STATUS_ENABLED -> "saving"
        else -> "metered"
      }
    }
  }
}
