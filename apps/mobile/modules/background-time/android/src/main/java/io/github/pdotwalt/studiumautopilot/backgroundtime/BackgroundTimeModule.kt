package io.github.pdotwalt.studiumautopilot.backgroundtime

import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.delay

/**
 * A wait that ends also where no screen draws. React Native's timers follow the screen's frames, so in the nightly refresh none of
 * them fires (`src/native/nightTimers.ts`). Nothing here keeps the app alive, no service and no wake lock: WorkManager does while
 * its run lasts.
 */
class BackgroundTimeModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("BackgroundTime")

    AsyncFunction("sleep") Coroutine { ms: Double -> delay(ms.toLong()) }
  }
}
