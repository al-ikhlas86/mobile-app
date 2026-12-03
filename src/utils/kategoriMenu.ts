// Kategori bawaan yang konsisten untuk semua role (2026-12-03). SALINAN IDENTIK ada di Mobile-App/src/utils/kategoriMenu.ts. Dashboard mendefinisikan menunya
// seperti biasa; di sini nama kategori diseragamkan, menu tertentu dipindah ke kategori yang tepat, dan urutan kategori disamakan.

const URUTAN = [
  "Presensi Saya", "Mengajar", "Kesiswaan & Akademik", "Rekap Kehadiran", "Persetujuan & Aduan", "Tata Usaha", "Keuangan", "Tagihan & Kas",
  "Konten & Komunikasi", "Website", "Pengaturan Presensi", "Kepegawaian", "Anak Saya", "Informasi", "Akun",
];
const GANTI_NAMA: Record<string, string> = {
  "Presensi & Wajah": "Presensi Saya", "Kehadiran & Rekap": "Rekap Kehadiran", "Tata Usaha & Akademik": "Tata Usaha", Administrasi: "Kepegawaian",
};
const PINDAH: Record<string, string> = {
  "Jam Keterlambatan": "Pengaturan Presensi", "Lokasi Presensi": "Pengaturan Presensi", "Titik Scan": "Pengaturan Presensi",
  Tagihan: "Tagihan & Kas", "Pembayaran Masuk": "Tagihan & Kas", Tunggakan: "Tagihan & Kas", Pemasukan: "Tagihan & Kas", Pengeluaran: "Tagihan & Kas",
  "Berita (Lihat)": "Informasi",
};

export function rapikanKategori<K extends { title: string; items: { label: string }[] }>(kategori: K[]): { title: string; items: K["items"][number][] }[] {
  type I = K["items"][number];
  const hasil = new Map<string, I[]>();
  let pertama = "";
  for (const k of kategori) {
    // "Presensi" berisi rekap (admin) atau presensi diri (staf keuangan): namanya mengikuti isinya.
    const judul = k.title === "Presensi" ? (k.items.some((i) => i.label === "Ringkasan Presensi") ? "Rekap Kehadiran" : "Presensi Saya") : GANTI_NAMA[k.title] ?? k.title;
    for (const item of k.items) {
      const tujuan = PINDAH[item.label] ?? judul;
      if (!pertama) pertama = tujuan; // kategori utama peran ini tetap paling atas
      if (!hasil.has(tujuan)) hasil.set(tujuan, []);
      hasil.get(tujuan)!.push(item);
    }
  }
  const nilai = (t: string) => (t === pertama ? -1 : URUTAN.indexOf(t) >= 0 ? URUTAN.indexOf(t) : URUTAN.indexOf("Akun") - 0.5);
  return Array.from(hasil, ([title, items]) => ({ title, items })).sort((a, b) => nilai(a.title) - nilai(b.title));
}
