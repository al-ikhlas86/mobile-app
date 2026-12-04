// Lencana angka di menu dan tab (2026-12-03). SALINAN IDENTIK ada di Mobile-App/src/utils/lencana.ts: jaga keduanya sejajar.
// Angka per menu dihitung SERVER (backend services/lencanaMenu.js); di sini hanya disimpan, dipetakan ke label menu, dan diteruskan saat menu dibuka.
// Dua jenis: (1) notifikasi belum dibaca; (2) tugas WAJIB yang belum selesai (pendaftaran wajah) - tetap tampil sampai benar-benar dikerjakan.
import { useSyncExternalStore } from "react";
import { api } from "../services/api";
import { getLinkedParentAccount } from "../services/authService";

export type Menu = "akademik" | "nilai" | "aduan" | "izin" | "izinGuru" | "presensiAnak" | "presensi" | "berita" | "jadwal";
export interface DataLencana {
  /** Akun sesi ini. */
  menu: Partial<Record<Menu, number>>;
  /** Akun Orang Tua tertaut (sesi staf yang juga orang tua). */
  anak: Partial<Record<Menu, number>>;
  wajah: number;
  wajahAnak: number;
}

const KOSONG: DataLencana = { menu: {}, anak: {}, wajah: 0, wajahAnak: 0 };
let data: DataLencana = KOSONG;
let wajahTerakhir = 0;
const pendengar = new Set<() => void>();
const berlangganan = (f: () => void) => { pendengar.add(f); return () => { pendengar.delete(f); }; };
const simpan = (baru: DataLencana) => {
  if (JSON.stringify(baru) === JSON.stringify(data)) return;
  data = baru;
  pendengar.forEach((f) => f());
};

export const useLencana = (): DataLencana => useSyncExternalStore(berlangganan, () => data, () => data);

/** Ambil ulang dari server. Gagal jaringan = angka lama dipertahankan (jangan menghapus lencana hanya karena offline). */
export async function muatLencana(): Promise<void> {
  const punyaAnak = !!getLinkedParentAccount();
  const [diri, anak] = await Promise.all([
    api.notificationsUnreadCount().catch(() => null),
    punyaAnak ? api.notificationsUnreadCount(true).catch(() => null) : Promise.resolve(null),
  ]);
  let { wajah, wajahAnak } = data;
  if (Date.now() - wajahTerakhir > 60000) {
    wajahTerakhir = Date.now();
    const [w, wa] = await Promise.all([api.faceBelum().catch(() => null), api.faceChildBelum().catch(() => null)]);
    if (w?.success) wajah = Number(w.jumlah) || 0;
    if (wa?.success) wajahAnak = Number(wa.jumlah) || 0;
  }
  simpan({
    menu: diri?.success ? diri.menu ?? {} : data.menu,
    anak: !punyaAnak ? {} : anak?.success ? anak.menu ?? {} : data.anak,
    wajah,
    wajahAnak,
  });
}

/** Ganti akun / keluar: lencana akun lama tidak boleh terbawa. */
export function resetLencana(): void {
  wajahTerakhir = 0;
  simpan(KOSONG);
}

const MENU_LAYAR: Record<string, Menu> = {
  akademik: "akademik", "akademik-anak": "akademik", "nilai-anak": "nilai", "aduan-masuk": "aduan", "persetujuan-izin": "izin",
  "persetujuan-izin-guru": "izinGuru", "presensi-anak": "presensiAnak", presensi: "presensi", "berita-acara": "berita", "jadwal-kerja": "jadwal",
};

/** Dipanggil setiap kali sebuah layar dibuka: notifikasi milik menu itu ditandai terbaca (aturan ada di server). */
export async function bukaLayar(layar: string): Promise<void> {
  wajahTerakhir = 0; // setelah berpindah layar (mis. selesai daftar wajah) status wajah diperiksa ulang pada muatan berikutnya
  const menu = MENU_LAYAR[layar];
  if (!menu) return;
  const diri = (data.menu[menu] ?? 0) > 0;
  const anak = (data.anak[menu] ?? 0) > 0 && !!getLinkedParentAccount();
  if (!diri && !anak) return;
  await Promise.all([
    diri ? api.notificationsBacaMenu(menu).catch(() => null) : null,
    anak ? api.notificationsBacaMenu(menu, true).catch(() => null) : null,
  ]);
  await muatLencana();
}

/** Angka untuk sebuah tombol menu menurut LABELNYA; undefined = label ini tidak diatur di sini. */
export function lencanaLabel(label: string, d: DataLencana): number | undefined {
  const diri = (m: Menu) => d.menu[m] ?? 0;
  const anak = (m: Menu) => d.anak[m] ?? 0;
  switch (label) {
    case "Akademik": return diri("akademik");
    case "Akademik Anak": return anak("akademik");
    case "Nilai Anak": return diri("nilai") + anak("nilai");
    case "Aduan Masuk": return diri("aduan");
    case "Persetujuan Izin": return diri("izin");
    case "Persetujuan Izin Guru":
    case "Izin Kepsek & Pengurus": return diri("izinGuru");
    case "Kehadiran Anak": return diri("presensiAnak") + anak("presensiAnak");
    case "Presensi":
    case "Presensi Pegawai": return diri("presensi");
    case "Berita":
    case "Berita (Lihat)": return diri("berita") + anak("berita");
    case "Jadwal Kerja": return diri("jadwal");
    case "Pengenalan Wajah": return d.wajah;
    case "Pengenalan Wajah Anak": return d.wajahAnak;
    default: return undefined;
  }
}
