// Kontak bantuan (CS) pusat: nomor WhatsApp + email yang diatur Admin IT (menu Email & Kontak). Dipakai tombol "Hubungi Admin".
// Salinan terakhir disimpan di perangkat supaya tombol tetap ada saat internet putus. Struktur sama dengan webview-app/src/utils/bantuan.ts.
import { Linking, Platform } from "react-native";
import Constants from "expo-constants";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { API_URL } from "../services/api";
import { getActiveSession } from "../services/authService";

export interface KontakBantuan { nama: string; wa: string; email: string }
const KUNCI = "alikhlas86_kontak_bantuan";
let ingatan: KontakBantuan | null = null;

function sahKontak(x: unknown): x is KontakBantuan {
  const k = x as KontakBantuan | null;
  return !!k && typeof k.wa === "string" && typeof k.email === "string" && typeof k.nama === "string";
}

export async function muatKontakBantuan(): Promise<KontakBantuan | null> {
  if (ingatan) return ingatan;
  try {
    const r = await fetch(`${API_URL}/api/public/kontak-bantuan`);
    const j = await r.json();
    if (j?.success && sahKontak(j.data)) { ingatan = j.data; AsyncStorage.setItem(KUNCI, JSON.stringify(j.data)).catch(() => {}); return ingatan; }
  } catch { /* tanpa internet: pakai salinan terakhir */ }
  try { const s = JSON.parse((await AsyncStorage.getItem(KUNCI)) || "null"); return sahKontak(s) ? s : null; } catch { return null; }
}

/** Pesan awal berisi identitas dan versi, supaya Admin tidak perlu bertanya ulang. Pengguna tinggal menulis masalahnya. */
export function susunPesan(konteks?: string): string {
  const s = getActiveSession();
  const baris = ["Halo Admin Al-Ikhlas 86, saya butuh bantuan.", ""];
  if (s) baris.push(`Nama: ${s.fullName}`, `Akun: ${s.username}`, `Peran: ${s.role}`);
  baris.push(`Versi: ${Constants.expoConfig?.version ?? ""} (${Platform.OS === "ios" ? "iPhone" : "Android"} ${Platform.Version})`);
  if (konteks) baris.push(`Layar: ${konteks}`);
  baris.push("", "Masalah saya:", "");
  return baris.join("\n");
}

export function bukaWhatsApp(k: KontakBantuan, konteks?: string) {
  Linking.openURL(`https://wa.me/${k.wa}?text=${encodeURIComponent(susunPesan(konteks))}`).catch(() => {});
}
export function bukaEmail(k: KontakBantuan, konteks?: string) {
  Linking.openURL(`mailto:${k.email}?subject=${encodeURIComponent("Bantuan aplikasi Al-Ikhlas 86")}&body=${encodeURIComponent(susunPesan(konteks))}`).catch(() => {});
}
