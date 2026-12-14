package expo.modules.berkasnative

import android.app.DownloadManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ActivityNotFoundException
import android.content.ContentUris
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileInputStream

private const val KANAL_UNDUHAN = "unduhan"

// Berkas dari aplikasi (2026-12-14), hanya memakai API bawaan Android: simpan ke folder Unduhan + notifikasi, buka dengan aplikasi
// di HP (seperti WhatsApp), dan unduhan lewat pengelola unduhan sistem. Berkas yang disalin WAJIB berada di cache aplikasi.
class BerkasNativeModule : Module() {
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

  private fun niatBuka(uri: Uri, mime: String) =
    Intent(Intent.ACTION_VIEW).setDataAndType(uri, mime).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)

  // Berkas yang isinya persis sama sudah pernah disimpan aplikasi ini: dipakai lagi, tidak menumpuk "nama (1)", "nama (2)".
  private fun sudahAda(berkas: File): Uri? {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return null
    val resolver = context.contentResolver
    val akar = MediaStore.Downloads.EXTERNAL_CONTENT_URI
    resolver.query(akar, arrayOf(MediaStore.Downloads._ID), "${MediaStore.Downloads.SIZE}=?", arrayOf(berkas.length().toString()), null)?.use { baris ->
      val isi = berkas.readBytes()
      while (baris.moveToNext()) {
        val uri = ContentUris.withAppendedId(akar, baris.getLong(0))
        val sama = runCatching { resolver.openInputStream(uri)?.use { it.readBytes().contentEquals(isi) } }.getOrNull()
        if (sama == true) return uri
      }
    }
    return null
  }

  // Notifikasi "unduhan selesai"; diketuk = berkas langsung terbuka. false bila notifikasi aplikasi dimatikan pengguna.
  private fun beriTahu(uri: Uri, nama: String, mime: String): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return false
    val pengelola = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (!pengelola.areNotificationsEnabled()) return false
    pengelola.createNotificationChannel(NotificationChannel(KANAL_UNDUHAN, "Unduhan", NotificationManager.IMPORTANCE_HIGH))
    val ketuk = PendingIntent.getActivity(
      context,
      uri.hashCode(),
      niatBuka(uri, mime).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
    )
    val isi = Notification.Builder(context, KANAL_UNDUHAN)
      .setSmallIcon(android.R.drawable.stat_sys_download_done)
      .setContentTitle(nama)
      .setContentText("Unduhan selesai. Ketuk untuk membuka.")
      .setContentIntent(ketuk)
      .setAutoCancel(true)
      .build()
    pengelola.notify(KANAL_UNDUHAN, uri.hashCode(), isi)
    return true
  }

  override fun definition() = ModuleDefinition {
    Name("BerkasNative")

    // Salin ke folder Unduhan publik + notifikasi. Android 10+ tanpa izin; versi lebih lama mengembalikan null.
    AsyncFunction("simpanKeUnduhan") { uri: String, nama: String, mime: String ->
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return@AsyncFunction null
      val berkas = berkasCache(uri)
      val lama = sudahAda(berkas)
      if (lama != null) return@AsyncFunction mapOf("uri" to lama.toString(), "diberitahu" to false)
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
      mapOf("uri" to tujuan.toString(), "diberitahu" to beriTahu(tujuan, nama, mime))
    }

    // Buka dengan aplikasi di HP (muncul pilihan "Buka dengan" bila belum ada bawaan). false = tidak ada aplikasi yang cocok.
    AsyncFunction("buka") { uri: String, mime: String ->
      require(uri.startsWith("content://")) { "Hanya alamat content://" }
      try {
        appContext.throwingActivity.startActivity(niatBuka(Uri.parse(uri), mime))
        true
      } catch (e: ActivityNotFoundException) {
        false
      }
    }.runOnQueue(Queues.MAIN)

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
  }
}
