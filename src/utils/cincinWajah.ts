// Logika murni pendaftaran wajah CINCIN ARAH (2026-12-01): hadap lurus dulu, lalu cincin putih di sekeliling lingkaran dilengkapi (jadi hijau) dengan menoleh ke
// delapan arah (kanan, serong kanan atas, atas, serong kiri atas, kiri, serong kiri bawah, bawah, serong kanan bawah), seperti verifikasi wajah Sumsub/Face ID.
// SALINAN IDENTIK ada di Mobile-App/src/utils/cincinWajah.ts: jaga keduanya sejajar. Tanpa React/DOM supaya mudah diuji.
//
// Konvensi (diukur dari model, lihat facerecog/arah.py): pose_yaw + = hidung ke kanan GAMBAR mentah, pose_pitch + = mendongak. Pratinjau kamera depan adalah CERMIN,
// jadi "kanan" selalu berarti kanan LAYAR yang dilihat pengguna. `tandaYaw` mengubah pose_yaw menjadi yaw layar (+ = kanan layar): -1 untuk foto mentah (web),
// +1 bila foto sudah dicerminkan seperti pratinjau. Semua sudut diukur RELATIF terhadap pose saat hadap lurus (`Acuan`), karena kamera laptop/HP jarang tepat sejajar mata.
// Satu sumber kebenaran: arah yang DISOROT/diinstruksikan, arah yang DINILAI, dan sektor cincin yang DIISI adalah indeks sektor yang sama.
import { lingkaran, wajahDiKotak, BLUR_MIN, TERANG_MIN, TERANG_MAKS, type AnalisisWajah, type Ukuran } from "./faceGeometry";

export type KodeArah = "right" | "upright" | "up" | "upleft" | "left" | "downleft" | "down" | "downright";

export interface Arah {
  kode: KodeArah;
  /** Sudut pusat sektor di cincin, derajat matematika (0 = kanan layar, 90 = atas). */
  derajat: number;
  nama: string;
  perintah: string;
}

/** Urutan panduan (berlawanan arah jarum jam dari kanan). Indeks = nomor sektor. */
export const ARAH: Arah[] = [
  { kode: "right", derajat: 0, nama: "kanan", perintah: "Tengok perlahan ke kanan" },
  { kode: "upright", derajat: 45, nama: "kanan atas", perintah: "Tengok serong ke kanan atas" },
  { kode: "up", derajat: 90, nama: "atas", perintah: "Dongakkan kepala perlahan" },
  { kode: "upleft", derajat: 135, nama: "kiri atas", perintah: "Tengok serong ke kiri atas" },
  { kode: "left", derajat: 180, nama: "kiri", perintah: "Tengok perlahan ke kiri" },
  { kode: "downleft", derajat: 225, nama: "kiri bawah", perintah: "Tengok serong ke kiri bawah" },
  { kode: "down", derajat: 270, nama: "bawah", perintah: "Tundukkan kepala perlahan" },
  { kode: "downright", derajat: 315, nama: "kanan bawah", perintah: "Tengok serong ke kanan bawah" },
];

export const JUMLAH_ARAH = ARAH.length;
export const TIK_PER_SEKTOR = 8;
export const TOTAL_TIK = JUMLAH_ARAH * TIK_PER_SEKTOR;

// Skala gerak: 1.0 = yaw 16 derajat ATAU pitch 10 derajat (diagonal: tiap sumbu sekitar 70%). Server memakai lantai lebih rendah (arah.py), klien yang bilang pas pasti diterima.
export const YAW_REF = 16;
export const PITCH_REF = 10;
export const MAG_MIN = 0.85;
export const MAG_MAKS = 2.8;
/** Kepala boleh melenceng sejauh ini dari pusat sektor yang BELUM terisi dan tetap mengisinya (sektor tetangga yang sudah hijau tidak "menelan" gerakan). */
export const TOLERANSI_ISI = 40;
// Komponen minimal per sumbu (skala ternormalisasi), sedikit di atas lantai server (arah.py: tunggal yaw 8 / pitch 5, serong 5.5 / 3.5).
const SUMBU_MIN_TUNGGAL = 0.57;
const SUMBU_MIN_SERONG = 0.38;
/** Kepala harus bergeser sejauh ini (skala ternormalisasi, ~6-8 derajat) dari pose foto arah sebelumnya: satu pose diam tidak boleh mengisi dua sektor dengan foto kembar. */
export const GESER_MIN = 0.45;

export interface Acuan { yaw: number; pitch: number }
export interface VektorKepala {
  /** Gerak horizontal ternormalisasi (+ = kanan layar) dan vertikal (+ = atas). */
  xn: number;
  yn: number;
  mag: number;
  /** Sudut arah kepala, derajat matematika 0..360. */
  derajat: number;
}

/** Pose mentah dari server, null bila belum ada. */
export function poseMentah(a: AnalisisWajah): Acuan | null {
  if (a.pose_yaw == null || a.pose_pitch == null || !Number.isFinite(a.pose_yaw) || !Number.isFinite(a.pose_pitch)) return null;
  return { yaw: a.pose_yaw, pitch: a.pose_pitch };
}

export function vektorKepala(a: AnalisisWajah, acuan: Acuan, tandaYaw: 1 | -1): VektorKepala | null {
  const p = poseMentah(a);
  if (!p) return null;
  const xn = (tandaYaw * (p.yaw - acuan.yaw)) / YAW_REF;
  const yn = (p.pitch - acuan.pitch) / PITCH_REF;
  const mag = Math.hypot(xn, yn);
  const derajat = (((Math.atan2(yn, xn) * 180) / Math.PI) % 360 + 360) % 360;
  return { xn, yn, mag, derajat };
}

const selisihSudut = (a: number, b: number) => Math.abs((((a - b) % 360) + 540) % 360 - 180);

/** Sektor terdekat dengan sudut itu dan selisihnya (derajat) dari pusat sektor. */
export function sektorTerdekat(derajat: number): { indeks: number; selisih: number } {
  const indeks = ((Math.round(derajat / 45) % JUMLAH_ARAH) + JUMLAH_ARAH) % JUMLAH_ARAH;
  return { indeks, selisih: selisihSudut(derajat, ARAH[indeks].derajat) };
}

/** Sudut (derajat matematika) tanda ke-i pada cincin; sektor k memuat tanda 8k-4 .. 8k+3, simetris di sekitar pusat sektor. */
export function sudutTik(i: number): number {
  return (((i + 0.5) * 360) / TOTAL_TIK) % 360;
}
export function sektorUntukTik(i: number): number {
  return Math.floor((((i + TIK_PER_SEKTOR / 2) % TOTAL_TIK) + TOTAL_TIK) % TOTAL_TIK / TIK_PER_SEKTOR);
}

export interface HasilCatat {
  /** Sektor belum terisi yang dipenuhi pembacaan ini, -1 bila tidak ada. */
  indeks: number;
  /** Foto arah diambil pada pembacaan ini (langsung, tanpa ditahan). */
  siap: boolean;
}

/** Apakah gerak kepala cukup untuk sektor k menurut aturan server? */
export function cukupUntuk(k: number, v: VektorKepala): boolean {
  const rad = (ARAH[k].derajat * Math.PI) / 180;
  const dx = Math.round(Math.cos(rad));
  const dy = Math.round(Math.sin(rad));
  const min = dx !== 0 && dy !== 0 ? SUMBU_MIN_SERONG : SUMBU_MIN_TUNGGAL;
  return (dx === 0 || dx * v.xn >= min) && (dy === 0 || dy * v.yn >= min);
}

/** Pelacak delapan sektor. Sektor terisi SEKETIKA begitu kepala mengarah ke sana (satu pembacaan, tanpa ditahan), urutan bebas. */
export class PelacakArah {
  readonly selesai: boolean[] = Array(JUMLAH_ARAH).fill(false);
  private terakhirSelesai = -1;
  private poseTerekam: { xn: number; yn: number } | null = null;
  private poseDilihat: { xn: number; yn: number } | null = null;

  reset(): void {
    this.selesai.fill(false);
    this.terakhirSelesai = -1;
    this.poseTerekam = null;
    this.poseDilihat = null;
  }

  jumlahSelesai(): number { return this.selesai.filter(Boolean).length; }
  semuaSelesai(): boolean { return this.jumlahSelesai() === JUMLAH_ARAH; }

  /** Sektor panduan berikutnya: yang belum selesai pertama setelah sektor terakhir selesai (gerak melingkar yang alami). -1 bila semua selesai. */
  tujuan(): number {
    for (let n = 1; n <= JUMLAH_ARAH; n++) {
      const k = (((this.terakhirSelesai + n) % JUMLAH_ARAH) + JUMLAH_ARAH) % JUMLAH_ARAH;
      if (!this.selesai[k]) return k;
    }
    return -1;
  }

  /** 0 atau 1 untuk pengisian tanda di sektor k. */
  progresSektor(k: number): number { return this.selesai[k] ? 1 : 0; }

  /** Satu pembacaan baik: sektor belum terisi yang paling dekat dengan arah kepala dan gerakannya cukup. `v` null = wajah tidak valid. */
  catat(v: VektorKepala | null): HasilCatat {
    if (!v || v.mag < MAG_MIN || v.mag > MAG_MAKS) return { indeks: -1, siap: false };
    if (this.poseTerekam && Math.hypot(v.xn - this.poseTerekam.xn, v.yn - this.poseTerekam.yn) < GESER_MIN) return { indeks: -1, siap: false };
    this.poseDilihat = { xn: v.xn, yn: v.yn };
    let terbaik = -1;
    let selisihTerbaik = TOLERANSI_ISI;
    for (let k = 0; k < JUMLAH_ARAH; k++) {
      if (this.selesai[k] || !cukupUntuk(k, v)) continue;
      const d = selisihSudut(v.derajat, ARAH[k].derajat);
      if (d <= selisihTerbaik) { terbaik = k; selisihTerbaik = d; }
    }
    return { indeks: terbaik, siap: terbaik >= 0 };
  }

  /** Foto arah terekam: sektor selesai. */
  selesaikan(k: number): void {
    this.poseTerekam = this.poseDilihat;
    this.selesai[k] = true;
    this.terakhirSelesai = k;
  }

  /** Server menolak foto sektor yang sudah terlanjur ditandai selesai: buka lagi. */
  batalSelesai(k: number): void {
    this.poseTerekam = null;
    this.selesai[k] = false;
    if (this.terakhirSelesai === k) this.terakhirSelesai = k - 1;
  }
}

/** Kepala sudah mengarah ke sektor tujuan tetapi belum cukup jauh (pesan "sedikit lagi"). */
export function hampir(tujuan: number, v: VektorKepala): boolean {
  return tujuan >= 0 && v.mag >= 0.4 && selisihSudut(v.derajat, ARAH[tujuan].derajat) <= TOLERANSI_ISI;
}

const LEBAR_MIN_FASE2 = 0.5;   // lebih longgar daripada fase hadap lurus (0.55-0.95): menoleh mengubah lebar kotak wajah
const LEBAR_MAKS_FASE2 = 1.1;
const SIMPANGAN_MAKS_FASE2 = 0.85; // pusat kotak wajah boleh bergeser sejauh ini dari pusat lingkaran (kelipatan jari-jari)

/** Fase menoleh: wajah masih cukup di lingkaran, terang, dan tajam? Satu petunjuk atau null bila boleh dinilai arahnya. */
export function nilaiKetampakan(a: AnalisisWajah, frame: Ukuran, box: Ukuran, opsi: { cermin: boolean; potong?: boolean }): string | null {
  const lk = lingkaran(box);
  const wajah = wajahDiKotak(a, frame, box, opsi);
  if (wajah) {
    const rasio = wajah.lebar / (lk.r * 2);
    if (rasio < LEBAR_MIN_FASE2) return "Dekatkan wajah";
    if (rasio > LEBAR_MAKS_FASE2) return "Mundur sedikit";
    if (Math.hypot(wajah.x - lk.cx, wajah.y - lk.cy) > SIMPANGAN_MAKS_FASE2 * lk.r) return "Kembali ke dalam lingkaran";
  }
  if (a.brightness != null && a.brightness < TERANG_MIN) return "Cari tempat yang lebih terang";
  if (a.brightness != null && a.brightness > TERANG_MAKS) return "Terlalu silau, kurangi cahaya langsung ke wajah";
  if (a.blur != null && a.blur < BLUR_MIN) return "Pelan-pelan, tahan sebentar";
  return null;
}

/** Kalimat petunjuk tahap menoleh, selalu sejalan dengan sektor yang disorot (`tujuan`). */
export function petunjukArah(tujuan: number, sedikitLagi: boolean): string {
  if (tujuan < 0) return "Selesai";
  return sedikitLagi ? `Sedikit lagi ke ${ARAH[tujuan].nama}` : ARAH[tujuan].perintah;
}

export interface HasilKirim { ok: boolean; alasan?: string; /** gagal jaringan/server: boleh dicoba lagi */ ulang?: boolean; /** wajah sudah terdaftar atas nama orang lain: sesi harus dihentikan */ duplikat?: boolean }
export const TOTAL_FOTO_SESI = JUMLAH_ARAH + 1; // front + delapan arah
const JEDA_ULANG_MS = 700;

/**
 * Pengiriman foto pendaftaran. Foto DEPAN dikirim dan DITUNGGU (`kirimDepan`): server memeriksa wajah ganda/mutu dulu, pengguna belum boleh lanjut sebelum diterima
 * (bug 2026-12-03: layar hijau padahal server menolak). Foto arah dikirim di LATAR BELAKANG berurutan (`tambah`): cincin langsung hijau, pengguna terus bergerak;
 * yang ditolak dilaporkan lewat `ditolak` supaya sektornya dibuka lagi. `terakhir` dihitung saat dikirim: hanya foto yang melengkapi sembilan.
 */
export class AntreanKirim {
  private daftar: { kode: string; gambar: string }[] = [];
  private jalan = false;
  private mati = false;
  readonly diterima = new Set<string>();

  constructor(
    private readonly kirim: (kode: string, gambar: string, terakhir: boolean) => Promise<HasilKirim>,
    private readonly kejadian: { ditolak: (kode: string, alasan: string) => void; berubah: () => void },
    private readonly jedaUlangMs = JEDA_ULANG_MS,
  ) {}

  tambah(kode: string, gambar: string): void {
    this.daftar.push({ kode, gambar });
    void this.proses();
  }

  /** Foto yang belum selesai dikirim (termasuk yang sedang dikirim). */
  menunggu(): number { return this.daftar.length; }
  lengkap(): boolean { return this.diterima.size >= TOTAL_FOTO_SESI; }
  /** Foto depan: dikirim sekarang dan ditunggu jawabannya. */
  async kirimDepan(gambar: string): Promise<HasilKirim> {
    const hasil = await this.coba("front", gambar, false);
    if (hasil.ok && !this.mati) { this.diterima.add("front"); this.kejadian.berubah(); }
    return hasil;
  }

  private async coba(kode: string, gambar: string, terakhir: boolean): Promise<HasilKirim> {
    let hasil: HasilKirim = { ok: false };
    for (let n = 0; n < 3; n++) {
      try { hasil = await this.kirim(kode, gambar, terakhir); }
      catch { hasil = { ok: false, ulang: true, alasan: "Gagal menghubungi server" }; }
      if (hasil.ok || !hasil.ulang || this.mati) break;
      await new Promise((r) => setTimeout(r, this.jedaUlangMs));
    }
    return hasil;
  }

  /** Sesi ditutup/diulang: hasil yang datang belakangan diabaikan. */
  matikan(): void { this.mati = true; this.daftar = []; }

  private async proses(): Promise<void> {
    if (this.jalan) return;
    this.jalan = true;
    while (this.daftar.length > 0 && !this.mati) {
      const item = this.daftar[0];
      const terakhir = item.kode !== "front" && !this.diterima.has(item.kode) && this.diterima.size === TOTAL_FOTO_SESI - 1;
      const hasil = await this.coba(item.kode, item.gambar, terakhir);
      if (this.mati) break;
      this.daftar.shift();
      if (hasil.ok) this.diterima.add(item.kode);
      else {
        this.kejadian.ditolak(item.kode, hasil.alasan ?? "Foto tidak memenuhi syarat");
      }
      this.kejadian.berubah();
    }
    this.jalan = false;
  }
}
