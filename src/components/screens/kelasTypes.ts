// Tipe dan pembantu bersama untuk fitur Kelas ala Google Classroom (2026-12-01).
// "Kunci" = layar tugas/materi lama dikunci ke SATU kelas (kelas + mata pelajaran) saat dipakai di dalam halaman kelas.

export interface KunciKelas { kelasId: number; mataPelajaranSourceId: number | null }

/** Nilai untuk SimplePicker guru: "umum" mewakili mata pelajaran null (Umum/Wali Kelas) - sama dengan SENTINEL_UMUM di layar guru. */
export const nilaiMapelPicker = (k: KunciKelas): string => (k.mataPelajaranSourceId === null ? "umum" : String(k.mataPelajaranSourceId));

/** Nilai filter mapel di layar siswa/orang tua: "null" = Umum, selain itu id mata pelajaran. */
export const kunciMapelFilter = (k: KunciKelas): string => (k.mataPelajaranSourceId === null ? "null" : String(k.mataPelajaranSourceId));

export interface KelasItem {
  kelasId: number;
  mataPelajaranSourceId: number | null;
  kelasNama: string;
  tingkat: string | null;
  judul: string;
  subjudul: string;
  jadwal: string;
  jumlahSiswa: number;
  jumlahTugasAktif: number;
  jumlahTotal: number;
  belumDikerjakan: number | null;
  baru?: number; // jumlah tugas/materi yang belum pernah dibuka (orang tua)
  guruNama: string | null;
  diarsipkan: boolean;
  tema: number;
}

// Gradasi banner per tema (8 warna, meniru palet kartu Google Classroom). Indeks datang dari server (stabil per kelas).
export const TEMA_KELAS: { dari: string; ke: string }[] = [
  { dari: "#2f5fd0", ke: "#4a7be0" }, // biru
  { dari: "#1f9d55", ke: "#3fbf78" }, // hijau
  { dari: "#0c8f87", ke: "#17b0a5" }, // toska
  { dari: "#b4533a", ke: "#e8845f" }, // terakota
  { dari: "#7a4bd0", ke: "#9b72e6" }, // ungu
  { dari: "#c2457f", ke: "#e3699f" }, // magenta
  { dari: "#c58a12", ke: "#e6ad3a" }, // emas
  { dari: "#3a6f8f", ke: "#5a97b8" }, // baja
];
