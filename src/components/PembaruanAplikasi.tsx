// Pembaruan aplikasi (2026-12-14): dua tingkat, dipicu SERVER (bukan Play):
//  - versi < terbaru  -> spanduk kecil "Pembaruan tersedia" (bisa ditutup, pengguna tetap memakai aplikasi)
//  - versi < minimum  -> layar penuh WAJIB update (hanya untuk kerentanan / bug keuangan / tak kompatibel)
// Gagal jaringan TIDAK PERNAH memblokir pengguna. Versi dev (tanpa versionCode) tidak dicek.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Linking, Pressable, Text, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { API_URL } from "../services/api";

interface InfoVersi { minimum: number; terbaru: number; pesan: string; toko: string }
const KUNCI_TUTUP = "pembaruan_ditutup_untuk";
const JEDA_CEK_MS = 10 * 60 * 1000;

const versiSaatIni = Number(Constants.expoConfig?.android?.versionCode) || 0;

async function ambilInfo(): Promise<InfoVersi | null> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 8000);
  try {
    const res = await fetch(`${API_URL}/api/public/app-versi`, { signal: ctl.signal });
    const j = await res.json();
    if (!j?.success || typeof j.data?.minimum !== "number" || typeof j.data?.terbaru !== "number") return null;
    return j.data as InfoVersi;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

export function PembaruanAplikasi() {
  const insets = useSafeAreaInsets();
  const [info, setInfo] = useState<InfoVersi | null>(null);
  const [ditutup, setDitutup] = useState<number>(0);
  const terakhir = useRef(0);

  const cek = useCallback(async () => {
    if (!versiSaatIni || Date.now() - terakhir.current < JEDA_CEK_MS) return;
    terakhir.current = Date.now();
    const data = await ambilInfo();
    if (data) setInfo(data);
  }, []);

  useEffect(() => {
    AsyncStorage.getItem(KUNCI_TUTUP).then((v) => setDitutup(Number(v) || 0)).catch(() => {});
    cek();
    const sub = AppState.addEventListener("change", (s) => { if (s === "active") cek(); });
    return () => sub.remove();
  }, [cek]);

  if (!info || !versiSaatIni) return null;
  const bukaToko = () => { Linking.openURL(info.toko).catch(() => {}); };

  if (versiSaatIni < info.minimum) {
    return (
      <View className="absolute inset-0 bg-background items-center justify-center px-8" style={{ zIndex: 1000, elevation: 1000 }}>
        <Text className="text-xl font-bold text-foreground text-center">Perbarui aplikasi untuk melanjutkan</Text>
        <Text className="text-sm text-muted-foreground text-center mt-3">
          {info.pesan || "Versi aplikasi Anda sudah tidak didukung demi keamanan dan keakuratan data."}
        </Text>
        <Pressable onPress={bukaToko} className="bg-primary rounded-xl px-6 py-3 mt-6" accessibilityRole="button">
          <Text className="text-primary-foreground font-semibold">Perbarui di Play Store</Text>
        </Pressable>
      </View>
    );
  }

  if (versiSaatIni < info.terbaru && ditutup < info.terbaru) {
    return (
      <View className="absolute left-3 right-3 bg-card border border-border rounded-xl flex-row items-center px-4 py-3 gap-3" style={{ bottom: 12 + insets.bottom, zIndex: 900, elevation: 900 }}>
        <View className="flex-1">
          <Text className="text-sm font-semibold text-foreground">Pembaruan tersedia</Text>
          <Text className="text-xs text-muted-foreground">{info.pesan || "Versi baru aplikasi sudah tersedia di Play Store."}</Text>
        </View>
        <Pressable onPress={bukaToko} className="bg-primary rounded-lg px-3 py-2" accessibilityRole="button">
          <Text className="text-primary-foreground text-xs font-semibold">Perbarui</Text>
        </Pressable>
        <Pressable
          onPress={() => { setDitutup(info.terbaru); AsyncStorage.setItem(KUNCI_TUTUP, String(info.terbaru)).catch(() => {}); }}
          hitSlop={8} accessibilityLabel="Tutup"
        >
          <Text className="text-muted-foreground text-base">✕</Text>
        </Pressable>
      </View>
    );
  }
  return null;
}
