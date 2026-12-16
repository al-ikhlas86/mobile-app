package expo.modules.wajahnative

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageFormat
import android.graphics.Matrix
import android.graphics.Rect
import android.graphics.YuvImage
import android.util.Base64
import androidx.camera.core.ImageProxy
import java.io.ByteArrayOutputStream

// A kept camera frame, still unconverted.
internal class Gambar(val nv21: ByteArray, val lebar: Int, val tinggi: Int, val putar: Int)

// Copies the three camera planes into one NV21 buffer, whatever row and pixel strides the phone uses.
internal fun salinNv21(gambar: ImageProxy, pakaiUlang: ByteArray?): ByteArray {
  val w = gambar.width
  val h = gambar.height
  val ukuran = w * h + 2 * ((w + 1) / 2) * ((h + 1) / 2)
  val keluar = if (pakaiUlang != null && pakaiUlang.size == ukuran) pakaiUlang else ByteArray(ukuran)
  val (y, u, v) = gambar.planes
  val sumberY = y.buffer.duplicate()
  for (j in 0 until h) {
    sumberY.position(j * y.rowStride)
    sumberY.get(keluar, j * w, w)
  }
  val bytesU = ByteArray(u.buffer.remaining()).also { u.buffer.duplicate().get(it) }
  val bytesV = ByteArray(v.buffer.remaining()).also { v.buffer.duplicate().get(it) }
  var k = w * h
  for (j in 0 until (h + 1) / 2) {
    for (i in 0 until (w + 1) / 2) {
      keluar[k++] = bytesV[j * v.rowStride + i * v.pixelStride]
      keluar[k++] = bytesU[j * u.rowStride + i * u.pixelStride]
    }
  }
  return keluar
}

// The upright JPEG (not mirrored) that is uploaded.
internal fun jadiFoto(g: Gambar): String {
  val mentah = ByteArrayOutputStream()
  YuvImage(g.nv21, ImageFormat.NV21, g.lebar, g.tinggi, null).compressToJpeg(Rect(0, 0, g.lebar, g.tinggi), 95, mentah)
  val byte = mentah.toByteArray()
  var bitmap = BitmapFactory.decodeByteArray(byte, 0, byte.size) ?: throw BelumAdaGambar()
  if (g.putar != 0) {
    bitmap = Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, Matrix().apply { postRotate(g.putar.toFloat()) }, true)
  }
  val keluar = ByteArrayOutputStream()
  bitmap.compress(Bitmap.CompressFormat.JPEG, 90, keluar)
  return "data:image/jpeg;base64," + Base64.encodeToString(keluar.toByteArray(), Base64.NO_WRAP)
}
