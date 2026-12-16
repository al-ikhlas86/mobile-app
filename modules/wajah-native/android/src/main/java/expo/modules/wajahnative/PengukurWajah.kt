package expo.modules.wajahnative

import com.google.mlkit.vision.face.Face
import com.google.mlkit.vision.face.FaceDetection
import com.google.mlkit.vision.face.FaceDetector
import com.google.mlkit.vision.face.FaceDetectorOptions
import com.google.mlkit.vision.face.FaceLandmark
import java.nio.ByteBuffer
import kotlin.math.abs

internal fun buatDetektor(): FaceDetector = FaceDetection.getClient(
  FaceDetectorOptions.Builder()
    .setPerformanceMode(FaceDetectorOptions.PERFORMANCE_MODE_FAST)
    .setLandmarkMode(FaceDetectorOptions.LANDMARK_MODE_ALL)
    .setMinFaceSize(0.2f) // higher values lose faces that look down
    .build()
)

// Turns one detected face into the same fields (and, for blur and brightness, the same measure) as the server's /analyze,
// so the same rules judge both. Angles follow the server: yaw + = nose towards the right of the raw picture, pitch + = looking up.
internal class PengukurWajah {
  private var tandaYaw = 1f

  // `y` is the brightness plane of the raw camera frame (lebarMentah x tinggiMentah); `putar` turns that frame upright.
  // The face box is given upright, so it is mapped back; brightness and sharpness do not change with rotation.
  fun ukur(y: ByteBuffer, barisStride: Int, lebarMentah: Int, tinggiMentah: Int, putar: Int, w: Face): Map<String, Any> {
    val kotak = w.boundingBox
    val tegak = putar % 180 != 0
    val lebarFoto = if (tegak) tinggiMentah else lebarMentah
    val tinggiFoto = if (tegak) lebarMentah else tinggiMentah
    val l = kotak.left.coerceIn(0, lebarFoto - 3)
    val t = kotak.top.coerceIn(0, tinggiFoto - 3)
    val r = kotak.right.coerceIn(l + 3, lebarFoto)
    val b = kotak.bottom.coerceIn(t + 3, tinggiFoto)
    val (kiri, atas) = when (putar) {
      90 -> t to tinggiMentah - r
      180 -> lebarMentah - r to tinggiMentah - b
      270 -> lebarMentah - b to l
      else -> l to t
    }
    val lebar = if (tegak) b - t else r - l
    val tinggi = if (tegak) r - l else b - t
    val piksel = IntArray(lebar * tinggi)
    val baris = ByteArray(lebar)
    val sumber = y.duplicate()
    var jumlahTerang = 0L
    for (j in 0 until tinggi) {
      sumber.position((atas + j) * barisStride + kiri)
      sumber.get(baris)
      for (i in 0 until lebar) {
        val abu = baris[i].toInt() and 0xFF
        piksel[j * lebar + i] = abu
        jumlahTerang += abu
      }
    }
    var jumlah = 0.0
    var kuadrat = 0.0
    for (j in 1 until tinggi - 1) {
      for (i in 1 until lebar - 1) {
        val k = j * lebar + i
        val beda = (piksel[k - lebar] + piksel[k + lebar] + piksel[k - 1] + piksel[k + 1] - 4 * piksel[k]).toDouble()
        jumlah += beda
        kuadrat += beda * beda
      }
    }
    val n = ((tinggi - 2) * (lebar - 2)).toDouble()
    return mapOf(
      "cx" to (kotak.exactCenterX() / lebarFoto).toDouble(),
      "cy" to (kotak.exactCenterY() / tinggiFoto).toDouble(),
      "w" to (kotak.width().toDouble() / lebarFoto),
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
