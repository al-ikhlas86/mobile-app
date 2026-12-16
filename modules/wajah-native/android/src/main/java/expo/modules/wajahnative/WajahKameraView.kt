package expo.modules.wajahnative

import android.content.Context
import android.os.SystemClock
import android.util.Size
import android.view.View
import android.view.ViewGroup
import androidx.annotation.OptIn
import androidx.camera.core.CameraSelector
import androidx.camera.core.ExperimentalGetImage
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.core.UseCase
import androidx.camera.core.resolutionselector.AspectRatioStrategy
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleOwner
import com.google.android.gms.common.moduleinstall.ModuleInstall
import com.google.android.gms.common.moduleinstall.ModuleInstallRequest
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

private const val JEDA_BACA_MS = 60L      // at most ~16 readings a second; frames in between are dropped before any work
private const val SIMPAN_FRAME = 8        // recent frames kept so the photo is the very frame that was judged

class BelumAdaGambar : CodedException("Kamera belum memberi gambar")

// Front camera preview that reads the face on the phone, on every live frame: no shutter, no upload while the person moves their head.
class WajahKameraView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val onWajah by EventDispatcher<Map<String, Any>>()
  private val onGagal by EventDispatcher<Map<String, Any>>()

  override val shouldUseAndroidLayout = true

  private val pratinjau = PreviewView(context).apply {
    // SurfaceView where the phone allows it: the preview skips the UI thread, so it does not lag behind on slow phones.
    implementationMode = PreviewView.ImplementationMode.PERFORMANCE
    scaleType = PreviewView.ScaleType.FILL_CENTER
  }
  private val detektor = buatDetektor()
  private val pengukur = PengukurWajah()
  private val pekerja = Executors.newSingleThreadExecutor()
  private val frame = LinkedHashMap<Int, Gambar>()
  private var penyedia: ProcessCameraProvider? = null
  private var terpasang: Array<UseCase> = emptyArray()
  private var nomor = 0
  private var terakhirBaca = 0L
  private var terakhirGagal = 0L
  @Volatile private var ditutup = false

  init {
    pratinjau.setOnHierarchyChangeListener(object : ViewGroup.OnHierarchyChangeListener {
      override fun onChildViewRemoved(parent: View?, child: View?) = Unit
      override fun onChildViewAdded(parent: View?, child: View?) {
        parent?.measure(
          MeasureSpec.makeMeasureSpec(measuredWidth, MeasureSpec.EXACTLY),
          MeasureSpec.makeMeasureSpec(measuredHeight, MeasureSpec.EXACTLY)
        )
        parent?.layout(0, 0, parent.measuredWidth, parent.measuredHeight)
      }
    })
    addView(pratinjau, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
    // Ask Play services to fetch the face model now if this phone does not have it yet.
    runCatching { ModuleInstall.getClient(context).installModules(ModuleInstallRequest.newBuilder().addApi(detektor).build()) }
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    buka()
  }

  override fun onDetachedFromWindow() {
    lepas()
    super.onDetachedFromWindow()
  }

  private fun buka() {
    if (ditutup) return
    val masaDepan = ProcessCameraProvider.getInstance(context)
    masaDepan.addListener({
      if (ditutup || !isAttachedToWindow) return@addListener
      try {
        val p = masaDepan.get()
        // Preview and analysis share the 4:3 shape, so a face position in the frame maps onto the preview.
        val rasio = AspectRatioStrategy.RATIO_4_3_FALLBACK_AUTO_STRATEGY
        fun ukuran(lebar: Int, tinggi: Int) = ResolutionSelector.Builder()
          .setAspectRatioStrategy(rasio)
          .setResolutionStrategy(ResolutionStrategy(Size(lebar, tinggi), ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER))
          .build()
        val lihat = Preview.Builder().setResolutionSelector(ukuran(960, 720)).build()
        lihat.surfaceProvider = pratinjau.surfaceProvider
        // Raw camera frames at the size the face detector is meant for: no colour conversion, rotation or scaling per frame.
        // Measured on real enrolment photos, 480 and 640 wide give the same face print (similarity 0.996-0.998).
        val analisis = ImageAnalysis.Builder()
          .setResolutionSelector(ukuran(640, 480))
          .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
          .build()
        analisis.setAnalyzer(pekerja) { periksa(it) }
        val pemilik = appContext.throwingActivity as LifecycleOwner
        p.unbindAll()
        p.bindToLifecycle(pemilik, CameraSelector.DEFAULT_FRONT_CAMERA, lihat, analisis)
        penyedia = p
        terpasang = arrayOf(lihat, analisis)
      } catch (e: Exception) {
        onGagal(mapOf("pesan" to "Kamera tidak bisa dibuka. Tutup aplikasi lain yang memakai kamera"))
      }
    }, ContextCompat.getMainExecutor(context))
  }

  private fun lepas() {
    if (terpasang.isNotEmpty()) penyedia?.unbind(*terpasang)
    terpasang = emptyArray()
  }

  fun tutup() {
    if (ditutup) return
    ditutup = true
    lepas()
    pekerja.execute { detektor.close() }
    pekerja.shutdown()
    synchronized(frame) { frame.clear() }
  }

  @OptIn(ExperimentalGetImage::class)
  private fun periksa(gambar: ImageProxy) {
    try {
      val mulai = SystemClock.elapsedRealtime()
      if (ditutup || mulai - terakhirBaca < JEDA_BACA_MS) return
      terakhirBaca = mulai
      val media = gambar.image ?: return
      val putar = gambar.imageInfo.rotationDegrees
      val wajah = Tasks.await(detektor.process(InputImage.fromMediaImage(media, putar)), 3, TimeUnit.SECONDS)

      val n = ++nomor
      val tegak = putar % 180 != 0
      val lebar = if (tegak) gambar.height else gambar.width
      val tinggi = if (tegak) gambar.width else gambar.height
      val kabar = mutableMapOf<String, Any>(
        "n" to n, "frame_w" to lebar, "frame_h" to tinggi,
        "face_detected" to wajah.isNotEmpty(), "face_count" to wajah.size
      )
      if (wajah.size == 1) {
        val y = gambar.planes[0]
        kabar.putAll(pengukur.ukur(y.buffer, y.rowStride, gambar.width, gambar.height, putar, wajah[0]))
        // Only frames with one face can become a photo; the oldest buffer is reused.
        synchronized(frame) {
          val lama = if (frame.size >= SIMPAN_FRAME) frame.remove(frame.keys.first()) else null
          frame[n] = Gambar(salinNv21(gambar, lama?.nv21), gambar.width, gambar.height, putar)
        }
      }
      kabar["ms"] = (SystemClock.elapsedRealtime() - mulai).toInt()
      post { if (!ditutup) onWajah(kabar) }
    } catch (e: Exception) {
      val kini = SystemClock.elapsedRealtime()
      if (ditutup || kini - terakhirGagal < 1000) return
      terakhirGagal = kini
      // The usual reason on a new phone: Play services is still downloading the face model.
      post { if (!ditutup) onGagal(mapOf("pesan" to "Menyiapkan pengenal wajah, pastikan internet menyala")) }
    } finally {
      gambar.close()
    }
  }

  // The JPEG is made only for the few frames that are actually kept.
  fun ambilFoto(n: Int): String {
    synchronized(frame) {
      val g = frame[n] ?: frame.values.lastOrNull() ?: throw BelumAdaGambar()
      return jadiFoto(g)
    }
  }
}
