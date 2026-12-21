// Simpanan data layar: "tampilkan data terakhir dulu, perbarui di belakang". Pasangan src/services/simpananData.ts di web.
//
//   await segar("kunci:unik", () => api.apaPun(), (res) => { ...isi state... });
// `pakai` dipanggil LANGSUNG (sebelum await pertama) dengan simpanan bila ada, lalu lagi hanya bila jawaban server berbeda. Panggil dari
// useLayoutEffect supaya simpanan terpasang sebelum layar digambar. `pakai` harus aman dipanggil dua kali.
//
// Aturan (2026-12-14):
// - Dipisah per akun + tahun ajaran. Admin IT dan pengguna yang mematikan "Simpan data di HP" hanya disimpan di MEMORI (hilang saat
//   aplikasi ditutup); tidak ada yang ditulis ke HP.
// - Berbatas: tiap data, jumlah total, dan umur; yang paling lama tidak dipakai dibuang duluan.
// - Setelah menyimpan/mengirim, hanya data yang BERKAITAN dengan alamat itu yang dibuang (batalkanSimpanan), bukan semuanya.
// - Ditolak server (bukan gangguan jaringan) = dibuang; keluar akun = semua milik akun dibuang.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { DeviceEventEmitter } from "react-native";
import { getActiveSession } from "./authService";
import { getViewingYear } from "./viewingYearService";

const AWALAN = "alikhlas86_data_";
const KUNCI_SETELAN = "alikhlas86_simpan_data_di_hp";
export const BATAS = {
  satuDiHp: 250_000, totalDiHp: 3_000_000, jumlahDiHp: 150,
  satuDiMemori: 2_000_000, totalDiMemori: 8_000_000, jumlahDiMemori: 300,
  umurMs: 7 * 86_400_000,
};
// Perubahan di satu bagian juga membuat bagian ini basi (segmen pertama alamat setelah /api/).
const TERKAIT: Record<string, string[]> = {
  leave: ["attendance", "ringkasan"], attendance: ["leave", "ringkasan"], "attendance-settings": ["attendance", "ringkasan"],
  "attendance-locations": ["attendance"], scan: ["attendance", "ringkasan"], "scan-admin": ["scan"], face: ["students", "employees", "kelas"],
  auth: ["admin", "profil-tim"], admin: ["auth", "employees", "students", "attendance"], tugas: ["tugas-komentar", "kelas"],
  "tugas-komentar": ["tugas", "kelas"], seragam: ["keuangan-saya"], "profil-tim": ["website"], "berita-acara": ["website"],
  "psb-admin": [], push: [],
};

interface Entri { j: string; t: number; asal: string[]; diHp: boolean }
// Urutan Map = urutan pakai (paling lama di depan).
const memori = new Map<string, Entri>();
let ukuranMemori = 0;
let putaran = 0; // bertambah tiap ada perubahan
let putaranSemua = 0; // saat terakhir semuanya dibuang
const putaranBagian = new Map<string, number>(); // saat terakhir tiap bagian berubah
let simpanDiHp = true;
const asalRespons = new WeakMap<object, string[]>();

type Jawaban = { success?: boolean; offline?: boolean };

const bagianDari = (alamat: string) => /\/api\/([a-z0-9-]+)/i.exec(alamat)?.[1] ?? "";

/** Dipanggil lapisan API: catat dari bagian mana sebuah jawaban berasal. */
export function tandaiAsal(res: unknown, alamat: string): void {
  if (res && typeof res === "object") asalRespons.set(res, [bagianDari(alamat)]);
}

function hapusDiHp(kunci: string[]): void {
  if (kunci.length) AsyncStorage.multiRemove(kunci.map((k) => AWALAN + k)).catch(() => {});
}

function buang(penuh: string): void {
  const e = memori.get(penuh);
  if (!e) return;
  memori.delete(penuh);
  ukuranMemori -= e.j.length;
  if (e.diHp) hapusDiHp([penuh]);
}

/** Buang yang paling lama tidak dipakai sampai batas memori dan batas di HP terpenuhi. */
function rapikan(): void {
  for (const [k] of memori) {
    if (memori.size <= BATAS.jumlahDiMemori && ukuranMemori <= BATAS.totalDiMemori) break;
    buang(k);
  }
  let jumlah = 0;
  let total = 0;
  for (const e of memori.values()) if (e.diHp) { jumlah += 1; total += e.j.length; }
  const lepas: string[] = [];
  for (const [k, e] of memori) {
    if (jumlah <= BATAS.jumlahDiHp && total <= BATAS.totalDiHp) break;
    if (!e.diHp) continue;
    e.diHp = false; jumlah -= 1; total -= e.j.length; lepas.push(k);
  }
  hapusDiHp(lepas);
}

function taruh(penuh: string, j: string, asal: string[], bolehDiHp: boolean, t = Date.now()): void {
  const lama = memori.get(penuh);
  if (lama) { memori.delete(penuh); ukuranMemori -= lama.j.length; }
  if (j.length > BATAS.satuDiMemori) { if (lama?.diHp) hapusDiHp([penuh]); return; }
  const diHp = bolehDiHp && j.length <= BATAS.satuDiHp;
  memori.set(penuh, { j, t, asal, diHp });
  ukuranMemori += j.length;
  if (diHp) AsyncStorage.setItem(AWALAN + penuh, `${t}|${asal.join(",")}|${j}`).catch(() => {});
  else if (lama?.diHp) hapusDiHp([penuh]);
}

let dimuat: Promise<void> | null = null;
/** Sekali saat modul diimpor: baca simpanan ke memori supaya pembacaan berikutnya seketika. */
export function muatSimpanan(): Promise<void> {
  return (dimuat ??= (async () => {
    try {
      simpanDiHp = (await AsyncStorage.getItem(KUNCI_SETELAN)) !== "0";
      const kunci = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(AWALAN));
      const sampah: string[] = [];
      const ada: { k: string; t: number; asal: string[]; j: string }[] = [];
      for (const [k, v] of await AsyncStorage.multiGet(kunci)) {
        const m = v === null ? null : /^(\d+)\|([^|]*)\|/.exec(v);
        const t = m ? Number(m[1]) : 0;
        // Format lama, kedaluwarsa, atau penyimpanan dimatikan: dibuang dari HP.
        if (!m || !simpanDiHp || Date.now() - t > BATAS.umurMs) sampah.push(k);
        else ada.push({ k: k.slice(AWALAN.length), t, asal: m[2] ? m[2].split(",") : [], j: (v as string).slice(m[0].length) });
      }
      if (sampah.length) await AsyncStorage.multiRemove(sampah);
      ada.sort((a, b) => a.t - b.t);
      for (const e of ada) {
        if (memori.has(e.k)) continue; // sudah diisi jawaban server yang lebih baru
        memori.set(e.k, { j: e.j, t: e.t, asal: e.asal, diHp: true });
        ukuranMemori += e.j.length;
      }
      rapikan();
    } catch { /* penyimpanan bermasalah: mulai kosong */ }
  })());
}
void muatSimpanan();

function kunciPenuh(kunci: string): string | null {
  const s = getActiveSession();
  if (!s) return null;
  return `${s.accountId}|${getViewingYear()?.id ?? 0}|${kunci}`;
}

/** Semua milik satu akun, atau semuanya bila tanpa argumen. */
export function hapusSimpanan(accountId?: string): void {
  const awalan = accountId ? `${accountId}|` : "";
  putaranSemua = ++putaran;
  for (const k of [...memori.keys()]) if (k.startsWith(awalan)) buang(k);
  AsyncStorage.getAllKeys().then((semua) => AsyncStorage.multiRemove(semua.filter((k) => k.startsWith(AWALAN + awalan)))).catch(() => {});
}

/** Dipanggil lapisan API saat menyimpan/mengirim sesuatu ke `alamat`: hanya data yang berkaitan yang dibuang. */
export function batalkanSimpanan(alamat: string): void {
  const bagian = bagianDari(alamat);
  const kena = new Set([bagian, ...(TERKAIT[bagian] ?? [])]);
  putaran += 1;
  for (const b of kena) putaranBagian.set(b, putaran);
  // Data yang asalnya tidak diketahui ikut dibuang (aman).
  for (const [k, e] of [...memori]) if (e.asal.length === 0 || e.asal.some((a) => kena.has(a))) buang(k);
}

export const simpanDiPerangkat = () => simpanDiHp;

export async function aturSimpanDiPerangkat(nyala: boolean): Promise<void> {
  await muatSimpanan();
  simpanDiHp = nyala;
  await AsyncStorage.setItem(KUNCI_SETELAN, nyala ? "1" : "0").catch(() => {});
  if (!nyala) hapusSimpanan();
}

/** Perkiraan ukuran data yang tersimpan di HP (byte). */
export function ukuranSimpanan(): number {
  let total = 0;
  for (const e of memori.values()) if (e.diHp) total += e.j.length;
  return total;
}

/** Perbarui isi simpanan di tempat (mis. tandai dibaca) supaya kunjungan berikutnya tidak sempat menampilkan keadaan lama. */
export function ubahSimpanan<T>(kunci: string, ubah: (isi: T) => T): void {
  const penuh = kunciPenuh(kunci);
  const e = penuh ? memori.get(penuh) : undefined;
  if (!penuh || !e) return;
  try { taruh(penuh, JSON.stringify(ubah(JSON.parse(e.j) as T)), e.asal, e.diHp, e.t); } catch { buang(penuh); }
}

let luringKini = false;
/** Server terbukti terjangkau (ada jawaban dari panggilan API apa pun): spanduk "Tidak ada internet" dicabut saat itu juga, tidak menunggu layar lain yang memakai simpanan. */
export function tandaiTerhubung(): void {
  if (!luringKini) return;
  luringKini = false;
  DeviceEventEmitter.emit("data-luring", false);
}

export async function segar<T extends Jawaban>(kunci: string, ambil: () => Promise<T>, pakai: (res: T) => void): Promise<void> {
  const penuh = kunciPenuh(kunci);
  if (!penuh) { pakai(await ambil()); return; }
  const lama = memori.get(penuh);
  let terpakai: string | null = null;
  if (lama) {
    try {
      const isi = JSON.parse(lama.j) as T;
      memori.delete(penuh); memori.set(penuh, lama); // baru saja dipakai: pindah ke belakang antrean buang
      terpakai = lama.j;
      pakai(isi);
    } catch { buang(penuh); }
  }
  const awal = putaran;
  const res = await ambil();
  if (kunciPenuh(kunci) !== penuh) return;
  // Basi hanya bila yang berkaitan diubah selagi menunggu (asal tak diketahui: perubahan apa pun).
  const asal = (res && asalRespons.get(res)) || [];
  const basi = putaranSemua > awal || (asal.length ? asal.some((a) => (putaranBagian.get(a) ?? 0) > awal) : putaran > awal);
  if (res?.success) {
    luringKini = false;
    DeviceEventEmitter.emit("data-luring", false);
    const json = JSON.stringify(res);
    if (!basi) taruh(penuh, json, asal, simpanDiHp && getActiveSession()?.role !== "Admin IT");
    if (json === terpakai || (basi && terpakai !== null)) return;
    pakai(res);
    rapikan();
  } else if (res?.offline && terpakai !== null) {
    luringKini = true;
    DeviceEventEmitter.emit("data-luring", true);
  } else {
    if (!res?.offline) buang(penuh);
    pakai(res);
  }
}

export async function gabung(a: Promise<any>, b: Promise<any>) {
  const [x, y] = await Promise.all([a, b]);
  const hasil = { success: Boolean(x.success && y.success), offline: Boolean(x.offline || y.offline), message: x.message ?? y.message, bagian: [x, y] };
  asalRespons.set(hasil, [...(asalRespons.get(x) ?? []), ...(asalRespons.get(y) ?? [])]);
  return hasil;
}

/** Isian formulir mengikuti data server terbaru hanya bila pengguna belum mengubahnya (`lama` = nilai server sebelumnya; kosong = pakai baru). */
export function ikutiServer<T>(draf: T, lama: T | undefined, baru: T): T {
  return lama === undefined || JSON.stringify(draf) === JSON.stringify(lama) ? baru : draf;
}
