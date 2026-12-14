// Titik fokus thumbnail berita (2026-12-14). SALINAN IDENTIK web (src/utils) dan Mobile-App (src/utils): ubah keduanya sekaligus.
//
// Gambar thumbnail tampil di kotak berukuran tetap dengan mode "menutupi" (cover), jadi sebagian gambar pasti terpotong. Titik fokus
// (persen 0-100) menentukan bagian mana yang tetap terlihat: 50/50 = tengah (perilaku lama). Artinya sama persis dengan CSS
// `object-position: x% y%`, dan rumus di bawah memakai definisi yang sama supaya web dan aplikasi menampilkan bagian yang sama.

export interface Fokus { x: number; y: number }
export interface Ukuran { w: number; h: number }

export const FOKUS_TENGAH: Fokus = { x: 50, y: 50 };

const jepit = (n: number) => Math.min(100, Math.max(0, n));

function persen(nilai: unknown): number {
  if (nilai === null || nilai === undefined || nilai === "") return 50;
  const n = Number(nilai);
  return Number.isFinite(n) ? jepit(n) : 50;
}

/** Fokus dari baris media server (fokus_x/fokus_y); kosong atau tak sah = tengah. */
export function bacaFokus(media?: { fokus_x?: unknown; fokus_y?: unknown } | null): Fokus {
  if (!media) return FOKUS_TENGAH;
  return { x: persen(media.fokus_x), y: persen(media.fokus_y) };
}

/** Nilai CSS `object-position` (web). */
export function posisiObjek(f: Fokus): string {
  return `${f.x}% ${f.y}%`;
}

/** Ukuran gambar setelah diskalakan sampai MENUTUPI wadah (setara resizeMode/object-fit "cover"). */
export function ukuranMenutupi(wadah: Ukuran, gambar: Ukuran): Ukuran {
  const skala = Math.max(wadah.w / gambar.w, wadah.h / gambar.h);
  return { w: gambar.w * skala, h: gambar.h * skala };
}

/** Letak gambar di dalam wadah (untuk React Native, yang tidak punya object-position). Hasil bernilai piksel. */
export function tataLetakFokus(wadah: Ukuran, gambar: Ukuran, f: Fokus) {
  const d = ukuranMenutupi(wadah, gambar);
  return { width: d.w, height: d.h, left: -(d.w - wadah.w) * (f.x / 100), top: -(d.h - wadah.h) * (f.y / 100) };
}

/**
 * Fokus baru setelah gambar digeser (dx, dy piksel) oleh jari/mouse: gambar mengikuti jari, jadi menggeser ke kanan
 * memajukan bagian KIRI gambar (x turun). Sumbu yang gambarnya tidak melebihi wadah tidak berubah.
 */
export function fokusSetelahGeser(awal: Fokus, dx: number, dy: number, wadah: Ukuran, gambar: Ukuran): Fokus {
  const d = ukuranMenutupi(wadah, gambar);
  const lebihX = d.w - wadah.w;
  const lebihY = d.h - wadah.h;
  return {
    x: lebihX > 0.5 ? jepit(awal.x - (dx / lebihX) * 100) : awal.x,
    y: lebihY > 0.5 ? jepit(awal.y - (dy / lebihY) * 100) : awal.y,
  };
}

/** Bulatkan untuk disimpan/dikirim ke server (bilangan bulat 0-100). */
export function bulatkanFokus(f: Fokus): Fokus {
  return { x: Math.round(jepit(f.x)), y: Math.round(jepit(f.y)) };
}

export const samaFokus = (a: Fokus, b: Fokus) => Math.round(a.x) === Math.round(b.x) && Math.round(a.y) === Math.round(b.y);
