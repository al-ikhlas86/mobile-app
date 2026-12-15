package expo.modules.wajahnative

import android.graphics.Bitmap
import com.google.mlkit.vision.face.Face
import com.google.mlkit.vision.face.FaceDetection
import com.google.mlkit.vision.face.FaceDetector
import com.google.mlkit.vision.face.FaceDetectorOptions
import com.google.mlkit.vision.face.FaceLandmark
import kotlin.math.abs

internal fun buatDetektor(): FaceDetector = FaceDetection.getClient(
  FaceDetectorOptions.Builder()
    .setPerformanceMode(FaceDetectorOptions.PERFORMANCE_MODE_FAST)
    .setLandmarkMode(FaceDetectorOptions.LANDMARK_MODE_ALL)
    .setMinFaceSize(0.2f)
    .build()
)

// Turns one detected face into the same fields (and, for blur and brightness, the same measure) as the server's /analyze,
// so the same rules judge both. Angles follow the server: yaw + = nose towards the right of the raw picture, pitch + = looking up.
internal class PengukurWajah {
  private var tandaYaw = 1f

  fun ukur(foto: Bitmap, w: Face): Map<String, Any> {
    val kotak = w.boundingBox
    val kiri = kotak.left.coerceIn(0, foto.width - 3)
    val atas = kotak.top.coerceIn(0, foto.height - 3)
    val lebar = kotak.right.coerceIn(kiri + 3, foto.width) - kiri
    val tinggi = kotak.bottom.coerceIn(atas + 3, foto.height) - atas
    val piksel = IntArray(lebar * tinggi)
    foto.getPixels(piksel, 0, lebar, kiri, atas, lebar, tinggi)
    var jumlahTerang = 0L
    for (i in piksel.indices) {
      val p = piksel[i]
      val abu = (299 * ((p shr 16) and 0xFF) + 587 * ((p shr 8) and 0xFF) + 114 * (p and 0xFF)) / 1000
      piksel[i] = abu
      jumlahTerang += abu
    }
    var jumlah = 0.0
    var kuadrat = 0.0
    for (y in 1 until tinggi - 1) {
      for (x in 1 until lebar - 1) {
        val i = y * lebar + x
        val l = (piksel[i - lebar] + piksel[i + lebar] + piksel[i - 1] + piksel[i + 1] - 4 * piksel[i]).toDouble()
        jumlah += l
        kuadrat += l * l
      }
    }
    val n = ((tinggi - 2) * (lebar - 2)).toDouble()
    return mapOf(
      "cx" to (kotak.exactCenterX() / foto.width).toDouble(),
      "cy" to (kotak.exactCenterY() / foto.height).toDouble(),
      "w" to (kotak.width().toDouble() / foto.width),
      "face_size" to kotak.width(),
      "brightness" to jumlahTerang.toDouble() / piksel.size,
      "blur" to kuadrat / n - (jumlah / n) * (jumlah / n),
      "pose_yaw" to yaw(w).toDouble(),
      "pose_pitch" to w.headEulerAngleX.toDouble(),
      "pose_roll" to w.headEulerAngleZ.toDouble()
    )
  }

  // The sign is taken from where the nose actually is between the eyes, so it cannot be wrong for a given phone;
  // the size of the angle comes from the detector.
  private fun yaw(w: Face): Float {
    val sudut = w.headEulerAngleY
    val hidung = w.getLandmark(FaceLandmark.NOSE_BASE)?.position
    val mataA = w.getLandmark(FaceLandmark.LEFT_EYE)?.position
    val mataB = w.getLandmark(FaceLandmark.RIGHT_EYE)?.position
    if (hidung != null && mataA != null && mataB != null) {
      val jarak = abs(mataA.x - mataB.x)
      if (jarak > 1f) {
        val geser = (hidung.x - (mataA.x + mataB.x) / 2f) / jarak
        if (abs(geser) > 0.06f && abs(sudut) > 8f) tandaYaw = if (geser * sudut > 0) 1f else -1f
      }
    }
    return sudut * tandaYaw
  }
}
