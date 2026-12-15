package expo.modules.wajahnative

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class WajahNativeModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("WajahNative")

    View(WajahKameraView::class) {
      Events("onWajah", "onGagal")

      AsyncFunction("ambilFoto") { view: WajahKameraView, nomor: Int ->
        view.ambilFoto(nomor)
      }

      OnViewDestroys { view: WajahKameraView ->
        view.tutup()
      }
    }
  }
}
