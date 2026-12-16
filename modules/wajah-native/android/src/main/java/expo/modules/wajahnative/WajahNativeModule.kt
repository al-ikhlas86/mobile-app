package expo.modules.wajahnative

import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class WajahNativeModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("WajahNative")

    View(WajahKameraView::class) {
      Events("onWajah", "onGagal")

      // Off the UI thread: making the JPEG must not make an old phone stutter.
      AsyncFunction("ambilFoto") { view: WajahKameraView, nomor: Int ->
        view.ambilFoto(nomor)
      }.runOnQueue(Queues.DEFAULT)

      OnViewDestroys { view: WajahKameraView ->
        view.tutup()
      }
    }
  }
}
