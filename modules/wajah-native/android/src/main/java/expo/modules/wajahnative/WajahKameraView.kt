package expo.modules.wajahnative

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Matrix
import android.os.SystemClock
import android.util.Base64
import android.util.Size
import android.view.View
import android.view.ViewGroup
import androidx.camera.core.CameraSelector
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
import java.io.ByteArrayOutputStream
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

private const val LEBAR_FOTO = 640        // width of the upright frame that is analysed and uploaded
private const val JEDA_KABAR_MS = 60L     // at most ~16 readings a second reach JavaScript
private const val SIMPAN_FRAME = 8        // recent frames kept so the photo is the very frame that was judged

class BelumAdaGambar : CodedException("Kamera belum memberi gambar")

// Front camera preview that reads the face on the phone, on every live frame: no shutter, no upload while the person moves their head.
class WajahKameraView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val onWajah by EventDispatcher<Map<String, Any>>()
  private val onGagal by EventDispatcher<Map<String, Any>>()

  override val shouldUseAndroidLayout = true

  private val pratinjau = PreviewView(context).apply {
    implementationMode = PreviewView.ImplementationMode.COMPATIBLE
    scaleType = PreviewView.ScaleType.FILL_CENTER
  }
  private val detektor = buatDetektor()
  private val pengukur = PengukurWajah()
  private val pekerja = Executors.newSingleThreadExecutor()
  private val frame = LinkedHashMap<Int, Bitmap>()
  private var penyedia: ProcessCameraProvider? = null
  private var terpasang: Array<UseCase> = emptyArray()
  private var nomor = 0
  private var terakhirKabar = 0L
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
        val lihat = Preview.Builder()
          .setResolutionSelector(ResolutionSelector.Builder().setAspectRatioStrategy(rasio).build())
          .build()
        lihat.surfaceProvider = pratinjau.surfaceProvider
        val analisis = ImageAnalysis.Builder()
          .setResolutionSelector(
            ResolutionSelector.Builder()
              .setAspectRatioStrategy(rasio)
              .setResolutionStrategy(ResolutionStrategy(Size(960, 720), ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER))
              .build()
          )
          .setOutputImageFormat(ImageAnalysis.OUTPUT_IMAGE_FORMAT_RGBA_8888)
          .setOutputImageRotationEnabled(true)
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

  private fun periksa(gambar: ImageProxy) {
    try {
      if (ditutup) return
      val mentah = gambar.toBitmap()
      val putar = gambar.imageInfo.rotationDegrees
      val skala = LEBAR_FOTO.toFloat() / (if (putar % 180 == 0) mentah.width else mentah.height)
      val matriks = Matrix().apply {
        postRotate(putar.toFloat())
        postScale(skala, skala)
      }
      val foto = Bitmap.createBitmap(mentah, 0, 0, mentah.width, mentah.height, matriks, true)
      val wajah = Tasks.await(detektor.process(InputImage.fromBitmap(foto, 0)), 3, TimeUnit.SECONDS)

      val kini = SystemClock.elapsedRealtime()
      if (kini - terakhirKabar < JEDA_KABAR_MS) return
      terakhirKabar = kini
      val n = ++nomor
      synchronized(frame) {
        frame[n] = foto
        while (frame.size > SIMPAN_FRAME) frame.remove(frame.keys.first())
      }
      val kabar = mutableMapOf<String, Any>(
        "n" to n, "frame_w" to foto.width, "frame_h" to foto.height,
        "face_detected" to wajah.isNotEmpty(), "face_count" to wajah.size
      )
      if (wajah.size == 1) kabar.putAll(pengukur.ukur(foto, wajah[0]))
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

  fun ambilFoto(n: Int): String {
    val foto = synchronized(frame) { frame[n] ?: frame.values.lastOrNull() } ?: throw BelumAdaGambar()
    val keluar = ByteArrayOutputStream()
    foto.compress(Bitmap.CompressFormat.JPEG, 85, keluar)
    return "data:image/jpeg;base64," + Base64.encodeToString(keluar.toByteArray(), Base64.NO_WRAP)
  }
}
