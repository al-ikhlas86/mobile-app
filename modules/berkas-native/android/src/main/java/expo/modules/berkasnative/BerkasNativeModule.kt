package expo.modules.berkasnative

import android.app.DownloadManager
import android.content.ContentValues
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.CancellationSignal
import android.os.Environment
import android.os.ParcelFileDescriptor
import android.print.PageRange
import android.print.PrintAttributes
import android.print.PrintDocumentAdapter
import android.print.PrintDocumentInfo
import android.print.PrintManager
import android.provider.MediaStore
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream

// Berkas di dalam aplikasi (2026-12-14), hanya memakai API bawaan Android: render halaman PDF untuk pratinjau, simpan ke folder
// Unduhan, cetak, dan unduhan lewat pengelola unduhan sistem. Semua berkas yang dibaca WAJIB berada di cache aplikasi.
class BerkasNativeModule : Module() {
  private val kunciPdf = Any()

  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private fun berkasCache(uri: String): File {
    val jalur = Uri.parse(uri).path ?: throw IllegalArgumentException("Alamat berkas tidak sah")
    val berkas = File(jalur).canonicalFile
    val akar = context.cacheDir.canonicalFile
    require(berkas.path.startsWith(akar.path + File.separator)) { "Berkas di luar cache aplikasi" }
    require(berkas.isFile) { "Berkas tidak ditemukan" }
    return berkas
  }

  private fun <T> denganPdf(berkas: File, aksi: (PdfRenderer) -> T): T = synchronized(kunciPdf) {
    ParcelFileDescriptor.open(berkas, ParcelFileDescriptor.MODE_READ_ONLY).use { fd ->
      val renderer = PdfRenderer(fd)
      try {
        aksi(renderer)
      } finally {
        renderer.close()
      }
    }
  }

  override fun definition() = ModuleDefinition {
    Name("BerkasNative")

    AsyncFunction("jumlahHalaman") { uri: String ->
      denganPdf(berkasCache(uri)) { it.pageCount }
    }

    // Satu halaman menjadi PNG berlatar putih di cache; dipanggil per halaman saat akan ditampilkan.
    AsyncFunction("renderHalaman") { uri: String, indeks: Int, lebar: Int ->
      val berkas = berkasCache(uri)
      val folder = File(context.cacheDir, "halaman-pdf").apply { mkdirs() }
      val hasil = File(folder, "${berkas.name}-${berkas.lastModified()}-$indeks-$lebar.png")
      if (!hasil.isFile) {
        if ((folder.listFiles()?.size ?: 0) > 40) folder.listFiles()?.forEach { it.delete() }
        denganPdf(berkas) { renderer ->
          require(indeks >= 0 && indeks < renderer.pageCount) { "Halaman tidak ada" }
          val halaman = renderer.openPage(indeks)
          try {
            var w = lebar.coerceIn(200, 2400)
            var h = (w.toLong() * halaman.height / halaman.width).toInt()
            // Halaman sangat tinggi diperkecil supaya tidak kehabisan memori.
            if (h > 3400) {
              w = (w.toLong() * 3400 / h).toInt()
              h = 3400
            }
            val gambar = Bitmap.createBitmap(w.coerceAtLeast(1), h.coerceAtLeast(1), Bitmap.Config.ARGB_8888)
            gambar.eraseColor(Color.WHITE)
            halaman.render(gambar, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
            FileOutputStream(hasil).use { gambar.compress(Bitmap.CompressFormat.PNG, 100, it) }
            gambar.recycle()
          } finally {
            halaman.close()
          }
        }
      }
      Uri.fromFile(hasil).toString()
    }

    // Salin ke folder Unduhan publik. Android 10+ tanpa izin; versi lebih lama mengembalikan false (aplikasi menawarkan Bagikan).
    AsyncFunction("simpanKeUnduhan") { uri: String, nama: String, mime: String ->
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return@AsyncFunction false
      val berkas = berkasCache(uri)
      val resolver = context.contentResolver
      val isian = ContentValues().apply {
        put(MediaStore.Downloads.DISPLAY_NAME, nama)
        put(MediaStore.Downloads.MIME_TYPE, mime)
        put(MediaStore.Downloads.IS_PENDING, 1)
      }
      val tujuan = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, isian)
        ?: throw IllegalStateException("Folder Unduhan tidak bisa ditulis")
      try {
        val keluar = resolver.openOutputStream(tujuan) ?: throw IllegalStateException("Folder Unduhan tidak bisa ditulis")
        keluar.use { out -> FileInputStream(berkas).use { it.copyTo(out) } }
        isian.clear()
        isian.put(MediaStore.Downloads.IS_PENDING, 0)
        resolver.update(tujuan, isian, null, null)
      } catch (e: Exception) {
        resolver.delete(tujuan, null, null)
        throw e
      }
      true
    }

    // Unduhan besar (pemasang komputer) lewat pengelola unduhan sistem: ada notifikasi kemajuan, tanpa browser.
    AsyncFunction("unduhLewatSistem") { url: String, nama: String ->
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return@AsyncFunction false
      require(url.startsWith("https://")) { "Hanya tautan https" }
      val permintaan = DownloadManager.Request(Uri.parse(url))
        .setTitle(nama)
        .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
        .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, nama)
      (context.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager).enqueue(permintaan)
      true
    }

    // Dialog cetak Android (printer atau "Simpan sebagai PDF").
    AsyncFunction("cetakPdf") { uri: String, nama: String ->
      val berkas = berkasCache(uri)
      val pengelola = appContext.throwingActivity.getSystemService(Context.PRINT_SERVICE) as PrintManager
      pengelola.print(nama, object : PrintDocumentAdapter() {
        override fun onLayout(
          lama: PrintAttributes?,
          baru: PrintAttributes,
          batal: CancellationSignal?,
          hasil: LayoutResultCallback,
          tambahan: Bundle?
        ) {
          if (batal?.isCanceled == true) {
            hasil.onLayoutCancelled()
            return
          }
          val info = PrintDocumentInfo.Builder(nama).setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT).build()
          hasil.onLayoutFinished(info, true)
        }

        override fun onWrite(
          halaman: Array<out PageRange>,
          tujuan: ParcelFileDescriptor,
          batal: CancellationSignal?,
          hasil: WriteResultCallback
        ) {
          try {
            FileInputStream(berkas).use { masuk -> FileOutputStream(tujuan.fileDescriptor).use { masuk.copyTo(it) } }
            hasil.onWriteFinished(arrayOf(PageRange.ALL_PAGES))
          } catch (e: Exception) {
            hasil.onWriteFailed(e.message)
          }
        }
      }, null)
      Unit // print() mengembalikan PrintJob yang tidak bisa dikirim ke JavaScript
    }.runOnQueue(Queues.MAIN)
  }
}
