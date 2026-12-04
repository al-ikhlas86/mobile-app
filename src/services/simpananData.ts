// Simpanan data layar (2026-12-05): "tampilkan data terakhir dulu, perbarui di belakang". Pasangan src/services/simpananData.ts di web.
//
//   await segar("kunci:unik", () => api.apaPun(), (res) => { ...isi state... });
// `pakai` dipanggil LANGSUNG (sebelum await pertama) dengan simpanan bila ada, lalu lagi hanya bila jawaban server berbeda. Panggil dari
// useLayoutEffect. Simpanan di memori (dimuat sekali dari AsyncStorage saat aplikasi mulai). Dipisah per akun + tahun ajaran; Admin IT tidak
// disimpan; ditolak server = dibuang; semua simpanan akun dibuang saat keluar.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { DeviceEventEmitter } from "react-native";
import { getActiveSession } from "./authService";
import { getViewingYear } from "./viewingYearService";

const AWALAN = "alikhlas86_data_";
const MAKS_HURUF = 250_000;
const memori = new Map<string, string>();
let dimuat: Promise<void> | null = null;

type Jawaban = { success?: boolean; offline?: boolean };

/** Dipanggil saat modul ini pertama diimpor: baca simpanan ke memori supaya pembacaan berikutnya seketika. */
function muat(): Promise<void> {
  return (dimuat ??= (async () => {
    try {
      const kunci = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(AWALAN));
      for (const [k, v] of await AsyncStorage.multiGet(kunci)) if (v !== null && !memori.has(k.slice(AWALAN.length))) memori.set(k.slice(AWALAN.length), v);
    } catch { /* penyimpanan bermasalah: mulai kosong */ }
  })());
}
muat();

function kunciPenuh(kunci: string): string | null {
  const s = getActiveSession();
  if (!s || s.role === "Admin IT") return null;
  return `${s.accountId}|${getViewingYear()?.id ?? 0}|${kunci}`;
}

function buang(penuh: string): void {
  memori.delete(penuh);
  AsyncStorage.removeItem(AWALAN + penuh).catch(() => {});
}

export function hapusSimpanan(accountId?: string): void {
  const awalan = accountId ? `${accountId}|` : "";
  for (const k of [...memori.keys()]) if (k.startsWith(awalan)) memori.delete(k);
  AsyncStorage.getAllKeys().then((semua) => AsyncStorage.multiRemove(semua.filter((k) => k.startsWith(AWALAN + awalan)))).catch(() => {});
}

export async function segar<T extends Jawaban>(kunci: string, ambil: () => Promise<T>, pakai: (res: T) => void): Promise<void> {
  const penuh = kunciPenuh(kunci);
  if (!penuh) { pakai(await ambil()); return; }
  const lama = memori.get(penuh) ?? null;
  if (lama !== null) {
    try { pakai(JSON.parse(lama) as T); } catch { buang(penuh); }
  }
  const res = await ambil();
  if (kunciPenuh(kunci) !== penuh) return;
  if (res?.success) {
    DeviceEventEmitter.emit("data-luring", false);
    const json = JSON.stringify(res);
    if (json === lama) return;
    if (json.length <= MAKS_HURUF) {
      memori.set(penuh, json);
      AsyncStorage.setItem(AWALAN + penuh, json).catch(() => {});
    }
    pakai(res);
  } else if (res?.offline && lama !== null) {
    DeviceEventEmitter.emit("data-luring", true);
  } else {
    if (!res?.offline) buang(penuh);
    pakai(res);
  }
}

export async function gabung(a: Promise<any>, b: Promise<any>) {
  const [x, y] = await Promise.all([a, b]);
  return { success: Boolean(x.success && y.success), offline: Boolean(x.offline || y.offline), message: x.message ?? y.message, bagian: [x, y] };
}
