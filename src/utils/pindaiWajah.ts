// What one live reading means while the person turns their head (app only: the web and the kiosk read photos their own way).
import { MAG_MAKS, PelacakArah, hampir, nilaiKetampakan, vektorKepala, type Acuan } from "./cincinWajah";
import type { AnalisisWajah, Ukuran } from "./faceGeometry";

export interface BacaanPutar extends AnalisisWajah { face_detected: boolean; face_count: number }

export interface HasilPutar {
  /** Why this reading cannot be used, or null. A moving head causes these for an instant, so show them only when they persist. */
  masalah: string | null;
  /** Sector this reading fills (already marked done in the tracker), -1 for none. */
  indeks: number;
  /** Head already points at the highlighted sector but not far enough. */
  sedikitLagi: boolean;
}

// The phone reads the raw, unmirrored frame: screen right is the image's left.
const TANDA_FOTO_MENTAH = -1;

export function bacaPutar(data: BacaanPutar, acuan: Acuan, pelacak: PelacakArah, frame: Ukuran, box: Ukuran): HasilPutar {
  const tolak = (masalah: string): HasilPutar => ({ masalah, indeks: -1, sedikitLagi: false });
  if (!data.face_detected) return tolak("Wajah keluar dari lingkaran");
  if (data.face_count > 1) return tolak("Hanya satu wajah dalam lingkaran");
  const tampak = nilaiKetampakan(data, frame, box, { cermin: false, potong: true });
  if (tampak) return tolak(tampak);
  const v = vektorKepala(data, acuan, TANDA_FOTO_MENTAH);
  if (!v) return tolak("Pose wajah belum terbaca");
  if (v.mag > MAG_MAKS) return tolak("Terlalu jauh menoleh, kembali sedikit");
  const h = pelacak.catat(v);
  if (h.siap) pelacak.selesaikan(h.indeks);
  return { masalah: null, indeks: h.siap ? h.indeks : -1, sedikitLagi: !h.siap && hampir(pelacak.tujuan(), v) };
}
