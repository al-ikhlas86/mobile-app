import { DeviceEventEmitter } from "react-native";

// Membuka berkas (foto aduan/izin, lampiran tugas/materi, PDF rekap, berkas pendaftar) tanpa dilempar ke browser (2026-12-14).
// Gambar tampil di dalam aplikasi; dokumen diunduh lalu dibuka dengan aplikasi di HP. Penampilnya: components/PratinjauBerkas.tsx.
// Tautan situs (YouTube, Instagram, website), telepon, Play Store, dan izin Google TETAP lewat Linking: memang tujuannya di luar aplikasi.

export const PERISTIWA_BUKA_BERKAS = "buka-berkas";

export type JenisBerkas = "gambar" | "dokumen";

export interface PermintaanBerkas {
  url: string;
  /** Nama berkas saat disimpan/dibagikan, sudah aman dan berekstensi. */
  nama: string;
  jenis: JenisBerkas;
  /** Header otorisasi untuk berkas pribadi (mis. berkas pendaftar PSB). */
  headers?: Record<string, string>;
  /** Semua foto dalam satu kumpulan (mis. foto berita) supaya bisa digeser antar foto; `url` termasuk di dalamnya. */
  galeri?: string[];
}

export interface OpsiBuka {
  /** Nama asli/usulan (mis. nama lampiran yang diunggah guru). Wajib bila URL tidak berakhiran nama berkas. */
  nama?: string | null;
  headers?: Record<string, string>;
  galeri?: string[];
}

const EKSTENSI_GAMBAR = ["jpg", "jpeg", "png", "webp", "gif"];

export function ekstensiDari(teks: string): string {
  const tanpaKueri = teks.split(/[?#]/)[0];
  const akhir = tanpaKueri.split("/").pop() ?? "";
  const i = akhir.lastIndexOf(".");
  return i > 0 ? akhir.slice(i + 1).toLowerCase() : "";
}

/** Nama berkas aman untuk disimpan: tanpa jalur dan tanpa karakter yang ditolak Android; ekstensi dipertahankan. */
export function namaAman(url: string, usulan?: string | null, ekstensi = ""): string {
  let asal = usulan || (url.split(/[?#]/)[0].split("/").pop() ?? "");
  if (!usulan) { try { asal = decodeURIComponent(asal); } catch { /* biarkan apa adanya */ } }
  let bersih = asal.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "_").replace(/^[\s._]+/, "").trim() || "berkas";
  const eks = ekstensi || ekstensiDari(bersih);
  const batang = eks && ekstensiDari(bersih) === eks ? bersih.slice(0, -(eks.length + 1)) : bersih;
  return eks ? `${batang.slice(0, 80)}.${eks}` : batang.slice(0, 80);
}

export function jenisDari(ekstensi: string): JenisBerkas {
  return EKSTENSI_GAMBAR.includes(ekstensi) ? "gambar" : "dokumen";
}

export function bukaBerkas(url: string, opsi: OpsiBuka = {}) {
  // Ekstensi URL lebih dipercaya daripada nama asli (nama asli bisa tanpa ekstensi).
  const ekstensi = ekstensiDari(url) || ekstensiDari(opsi.nama ?? "");
  const permintaan: PermintaanBerkas = { url, nama: namaAman(url, opsi.nama, ekstensi), jenis: jenisDari(ekstensi), headers: opsi.headers, galeri: opsi.galeri && opsi.galeri.length > 1 ? opsi.galeri : undefined };
  DeviceEventEmitter.emit(PERISTIWA_BUKA_BERKAS, permintaan);
}
