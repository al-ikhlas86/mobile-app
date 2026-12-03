// Susunan menu milik pengguna (2026-12-03): Beranda (favorit, maks 8) dan kategori/folder di "Semua Menu", diatur seperti layar depan Android
// (seret untuk memindah, jatuhkan ikon di atas ikon lain untuk membuat folder, ganti nama, tombol Default). Logika murni tanpa React/DOM.
// SALINAN IDENTIK ada di Mobile-App/src/utils/susunanMenu.ts: jaga keduanya sejajar. Menu dikenali lewat LABEL (unik dalam satu dashboard).
// Label yang sedang tidak tersedia (fitur dimatikan, alumni, ganti jabatan) TETAP disimpan di tempatnya supaya kembali ke posisi semula.

export interface Kategori { id: string; nama: string; item: string[] }
export interface Susunan { beranda: string[]; kategori: Kategori[] }
export interface KategoriDasar { title: string; item: string[] }
export interface PreferensiLama { menuOrder?: string[]; hiddenMenu?: string[] }

export const MAKS_BERANDA = 8;
export const MAKS_NAMA = 40;

/** Label yang pernah berganti nama: susunan tersimpan memakai label baru bila tersedia di dashboard ini. */
const NAMA_LAMA: Record<string, string[]> = {
  "Status Sinkronisasi": ["Perangkat"],
  "Rincian Biaya": ["Pembayaran", "Pembayaran Anak"],
};

const unik = (daftar: string[]) => Array.from(new Set(daftar));
const idDari = (nama: string) => "bawaan-" + nama.toLowerCase().replace(/[^a-z0-9]+/g, "-");

/** Susunan awal dari kategori dashboard. Preferensi lama (urutan/sembunyi, sebelum ada kategori buatan sendiri) menentukan isi Beranda. */
export function susunanBawaan(dasar: KategoriDasar[], lama?: PreferensiLama): Susunan {
  const kategori = dasar.filter((k) => k.item.length > 0).map((k) => ({ id: idDari(k.title), nama: k.title, item: unik(k.item) }));
  const semua = unik(kategori.flatMap((k) => k.item));
  const ganti = (l: string) => (semua.includes(l) ? l : NAMA_LAMA[l]?.find((b) => semua.includes(b)) ?? l);
  const tersembunyi = new Set((lama?.hiddenMenu ?? []).map(ganti));
  const urutan = (lama?.menuOrder ?? []).map(ganti);
  const posisi = new Map(urutan.map((l, i) => [l, i]));
  const tampil = semua.filter((l) => !tersembunyi.has(l));
  if (urutan.length > 0) tampil.sort((a, b) => (posisi.get(a) ?? Infinity) - (posisi.get(b) ?? Infinity));
  return { beranda: tampil.slice(0, MAKS_BERANDA), kategori };
}

/**
 * Susunan yang dipakai: milik pengguna bila ada (disesuaikan dengan menu yang kini tersedia), kalau tidak bawaan. Menu baru yang belum pernah diatur
 * ditaruh di kategori bawaannya (atau kategori bernama sama), tidak otomatis masuk Beranda.
 */
export function rapikanSusunan(tersimpan: Susunan | null | undefined, dasar: KategoriDasar[], lama?: PreferensiLama): Susunan {
  const bawaan = susunanBawaan(dasar, lama);
  if (!tersimpan || !Array.isArray(tersimpan.kategori) || tersimpan.kategori.length === 0) return bawaan;
  const semua = bawaan.kategori.flatMap((k) => k.item);
  const ganti = (l: string) => (semua.includes(l) ? l : NAMA_LAMA[l]?.find((b) => semua.includes(b)) ?? l);
  const sudah = new Set<string>();
  const kategori: Kategori[] = tersimpan.kategori.map((k) => ({
    id: String(k.id),
    nama: String(k.nama).slice(0, MAKS_NAMA),
    item: (k.item ?? []).map(ganti).filter((l) => (sudah.has(l) ? false : (sudah.add(l), true))),
  }));
  for (const asal of bawaan.kategori) {
    const baru = asal.item.filter((l) => !sudah.has(l));
    if (baru.length === 0) continue;
    const tujuan = kategori.find((k) => k.id === asal.id) ?? kategori.find((k) => k.nama === asal.nama);
    if (tujuan) tujuan.item.push(...baru);
    else kategori.push({ ...asal, item: baru });
    baru.forEach((l) => sudah.add(l));
  }
  return { beranda: unik((tersimpan.beranda ?? []).map(ganti)), kategori: kategori.filter((k) => k.item.length > 0) };
}

const salin = (s: Susunan): Susunan => ({ beranda: [...s.beranda], kategori: s.kategori.map((k) => ({ ...k, item: [...k.item] })) });
const buangKosong = (s: Susunan): Susunan => ({ ...s, kategori: s.kategori.filter((k) => k.item.length > 0) });
const sisip = (daftar: string[], label: string, sebelum?: string | null) => {
  const i = sebelum ? daftar.indexOf(sebelum) : -1;
  if (i < 0) daftar.push(label);
  else daftar.splice(i, 0, label);
};

export const kategoriDari = (s: Susunan, label: string): Kategori | undefined => s.kategori.find((k) => k.item.includes(label));

/** Pindahkan menu ke kategori `idTujuan`, sebelum menu `sebelum` (null = di akhir). */
export function pindahItem(s: Susunan, label: string, idTujuan: string, sebelum?: string | null): Susunan {
  if (label === sebelum) return s;
  const hasil = salin(s);
  const tujuan = hasil.kategori.find((k) => k.id === idTujuan);
  if (!tujuan || !kategoriDari(hasil, label)) return s;
  hasil.kategori.forEach((k) => { k.item = k.item.filter((l) => l !== label); });
  sisip(tujuan.item, label, sebelum);
  return buangKosong(hasil);
}

/** Jatuhkan `sumber` di atas `target`: keduanya menjadi satu folder baru tepat setelah kategori `target`. Tidak berubah bila sudah berdua saja. */
export function gabungJadiKategori(s: Susunan, sumber: string, target: string, idBaru: string, nama = "Folder Baru"): Susunan {
  const asalTarget = kategoriDari(s, target);
  if (sumber === target || !asalTarget || !kategoriDari(s, sumber)) return s;
  if (asalTarget.item.length === 2 && asalTarget.item.includes(sumber)) return s;
  const hasil = salin(s);
  const posisi = hasil.kategori.findIndex((k) => k.id === asalTarget.id);
  hasil.kategori.forEach((k) => { k.item = k.item.filter((l) => l !== sumber && l !== target); });
  hasil.kategori.splice(posisi + 1, 0, { id: idBaru, nama, item: [target, sumber] });
  return buangKosong(hasil);
}

/** Folder baru berisi satu menu, di akhir daftar. */
export function kategoriBaru(s: Susunan, label: string, idBaru: string, nama = "Folder Baru"): Susunan {
  const asal = kategoriDari(s, label);
  if (!asal || (asal.item.length === 1)) return s;
  const hasil = salin(s);
  hasil.kategori.forEach((k) => { k.item = k.item.filter((l) => l !== label); });
  hasil.kategori.push({ id: idBaru, nama, item: [label] });
  return buangKosong(hasil);
}

export function gantiNama(s: Susunan, id: string, nama: string): Susunan {
  const hasil = salin(s);
  const k = hasil.kategori.find((x) => x.id === id);
  if (k) k.nama = nama.slice(0, MAKS_NAMA);
  return hasil;
}

export function geserKategori(s: Susunan, id: string, arah: -1 | 1): Susunan {
  const i = s.kategori.findIndex((k) => k.id === id);
  const j = i + arah;
  if (i < 0 || j < 0 || j >= s.kategori.length) return s;
  const hasil = salin(s);
  [hasil.kategori[i], hasil.kategori[j]] = [hasil.kategori[j], hasil.kategori[i]];
  return hasil;
}

/** Tampilkan di Beranda (atau pindahkan urutannya). `tersedia` = menu yang bisa tampil sekarang; yang tak tersedia tidak memakan jatah 8. */
export function taruhBeranda(s: Susunan, label: string, tersedia: Set<string>, sebelum?: string | null): Susunan {
  if (label === sebelum) return s;
  const ada = s.beranda.includes(label);
  if (!ada && s.beranda.filter((l) => tersedia.has(l)).length >= MAKS_BERANDA) return s;
  const hasil = salin(s);
  hasil.beranda = hasil.beranda.filter((l) => l !== label);
  sisip(hasil.beranda, label, sebelum);
  return hasil;
}

export function keluarkanBeranda(s: Susunan, label: string): Susunan {
  return { ...salin(s), beranda: s.beranda.filter((l) => l !== label) };
}

/** Nama kosong dirapikan sebelum disimpan. */
export function siapSimpan(s: Susunan): Susunan {
  return buangKosong({ beranda: s.beranda, kategori: s.kategori.map((k) => ({ ...k, nama: k.nama.trim() || "Folder" })) });
}

/** urutan datar untuk klien lama yang hanya mengenal menuOrder: Beranda dulu, lalu sisanya. */
export function urutanDatar(s: Susunan): string[] {
  return unik([...s.beranda, ...s.kategori.flatMap((k) => k.item)]);
}
