// Tipe dan aturan tampilan toko Seragam. SALINAN IDENTIK di web (src/utils) dan Mobile-App (src/utils).

export interface UkuranSeragam { kode: string; label: string; harga: number; tersedia: number; detail: { nama: string; cm: number }[] }
export interface ProdukSeragam { kode: string; nama: string; kategori: string; deskripsi: string | null; foto: string | null; ukuran: UkuranSeragam[] }
export interface PesananSeragam {
  kode: string; status: "menunggu" | "selesai" | "batal" | "hangus"; dibuatAt: string | null; kedaluwarsaAt: string | null;
  items: { namaProduk: string; ukuran: string; jumlah: number; harga: number }[];
}
export interface TokoSeragam {
  anak: { id: number; nama: string; kelas: string | null }[];
  aktifId: number | null;
  tersedia: boolean;
  demo?: boolean;
  diperbarui: string | null;
  pengaturan: { masaHari: number; maksBarang: number; maksPesananAktif: number; instruksi: string } | null;
  produk: ProdukSeragam[];
  pesanan: PesananSeragam[];
}
export interface BarisKeranjang { ukuran: string; namaProduk: string; label: string; harga: number; jumlah: number; maks: number }

export const STATUS_SERAGAM: Record<PesananSeragam["status"], string> = {
  menunggu: "Menunggu fitting", selesai: "Selesai", batal: "Dibatalkan", hangus: "Hangus",
};

const unik = (daftar: string[]) => [...new Set(daftar)];
export const daftarKategori = (produk: ProdukSeragam[]) => unik(produk.map((p) => p.kategori));
export const daftarUkuran = (produk: ProdukSeragam[]) => unik(produk.flatMap((p) => p.ukuran.map((u) => u.label)));

export const saring = (produk: ProdukSeragam[], kategori: string | null, ukuran: string | null) =>
  produk.filter((p) => (!kategori || p.kategori === kategori) && (!ukuran || p.ukuran.some((u) => u.label === ukuran)));

/** Ada stok? Bila ukuran dipilih di saringan, hanya ukuran itu yang dihitung. */
export const siapStok = (p: ProdukSeragam, ukuran: string | null) => p.ukuran.some((u) => (!ukuran || u.label === ukuran) && u.tersedia > 0);

export function rentangHarga(p: ProdukSeragam, format: (n: number) => string): string {
  if (p.ukuran.length === 0) return "-";
  const h = p.ukuran.map((u) => u.harga);
  const [kecil, besar] = [Math.min(...h), Math.max(...h)];
  return kecil === besar ? format(kecil) : `${format(kecil)} - ${format(besar)}`;
}

/** Nama kolom tabel ukuran (cm) = gabungan semua ukuran produk. */
export const kolomDetail = (p: ProdukSeragam) => unik(p.ukuran.flatMap((u) => u.detail.map((d) => d.nama)));

export const jumlahBarang = (k: BarisKeranjang[]) => k.reduce((n, b) => n + b.jumlah, 0);
export const totalHarga = (k: { jumlah: number; harga: number }[]) => k.reduce((n, b) => n + b.jumlah * b.harga, 0);

/** Tambah ke keranjang dengan menghormati stok ukuran dan batas barang per pesanan. */
export function tambahKeranjang(k: BarisKeranjang[], baru: BarisKeranjang, maksBarang: number): BarisKeranjang[] {
  const ada = k.find((b) => b.ukuran === baru.ukuran);
  const ruang = Math.max(0, maksBarang - jumlahBarang(k));
  const jumlah = Math.min((ada?.jumlah ?? 0) + Math.min(baru.jumlah, ruang), baru.maks);
  if (jumlah < 1) return k;
  return ada ? k.map((b) => (b.ukuran === baru.ukuran ? { ...baru, jumlah } : b)) : [...k, { ...baru, jumlah }];
}

export const tanggalPanjang = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Jakarta" }) : "-";
