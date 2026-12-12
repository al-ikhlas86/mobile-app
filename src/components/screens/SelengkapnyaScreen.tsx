import React, { useCallback, useEffect, useState } from "react";
import { View, Text, ScrollView, ActivityIndicator, Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AlertTriangle } from "lucide-react-native";
import { Card } from "../ui/Card";
import { Button } from "../ui/Button";
import { api } from "../../services/api";
import { useThemeColors } from "../../context/ThemeContext";

// Menu Admin IT "Selengkapnya": materi presentasi sistem. Isi dikirim server (services/materiSelengkapnya.js), bukan dibundel di aplikasi,
// karena memuat detail keamanan. Padanan layar web SelengkapnyaScreen.tsx: bentuk blok sama.
type Nada = "ok" | "warn" | "bad" | "info";
type Blok =
  | { t: "p"; teks: string }
  | { t: "poin"; judul?: string; isi: string[] }
  | { t: "alur"; judul?: string; langkah: { judul: string; ket: string }[] }
  | { t: "tabel"; judul?: string; kolom: string[]; baris: string[][] }
  | { t: "banding"; judul?: string; sebelum: string[]; sesudah: string[] }
  | { t: "peta"; judul?: string; lapisan: { nama: string; isi: { nama: string; ket: string }[] }[] }
  | { t: "layar"; judul?: string; ket?: string; layar: { judul: string; baris: { kiri: string; kanan: string; nada: Nada }[]; catatan?: string } };
interface Bagian { id: string; judul: string; ringkas: string; blok: Blok[] }

const KELAS_NADA: Record<Nada, { wadah: string; teks: string }> = {
  ok: { wadah: "bg-green-100", teks: "text-green-800" },
  warn: { wadah: "bg-amber-100", teks: "text-amber-800" },
  bad: { wadah: "bg-red-100", teks: "text-red-800" },
  info: { wadah: "bg-blue-100", teks: "text-blue-800" },
};

function Judul({ teks }: { teks?: string }) {
  return teks ? <Text className="text-sm font-semibold text-foreground mb-2">{teks}</Text> : null;
}

function BlokView({ b }: { b: Blok }) {
  if (b.t === "p") return <Text className="text-sm text-muted-foreground leading-5">{b.teks}</Text>;
  if (b.t === "poin") {
    return (
      <View>
        <Judul teks={b.judul} />
        <View className="gap-1.5">
          {b.isi.map((x, i) => (
            <View key={i} className="flex-row gap-2"><Text className="text-sm text-green-600">✓</Text><Text className="text-sm text-foreground flex-1">{x}</Text></View>
          ))}
        </View>
      </View>
    );
  }
  if (b.t === "alur") {
    return (
      <View>
        <Judul teks={b.judul} />
        {b.langkah.map((l, i) => (
          <View key={i}>
            <View className="rounded-xl border border-border bg-card p-3">
              <View className="flex-row items-center gap-2">
                <View className="h-6 w-6 items-center justify-center rounded-full bg-primary"><Text className="text-xs font-bold text-primary-foreground">{i + 1}</Text></View>
                <Text className="text-sm font-semibold text-foreground flex-1">{l.judul}</Text>
              </View>
              <Text className="mt-1 pl-8 text-sm text-muted-foreground">{l.ket}</Text>
            </View>
            {i < b.langkah.length - 1 ? <Text className="text-center text-muted-foreground my-0.5">↓</Text> : null}
          </View>
        ))}
      </View>
    );
  }
  if (b.t === "tabel") {
    return (
      <View>
        <Judul teks={b.judul} />
        <View className="gap-2">
          {b.baris.map((r, i) => (
            <View key={i} className="rounded-xl border border-border bg-card p-3">
              <Text className="text-sm font-semibold text-foreground">{r[0]}</Text>
              {r.slice(1).map((c, j) => (
                <Text key={j} className="mt-0.5 text-sm text-foreground">
                  <Text className="text-xs uppercase text-muted-foreground">{b.kolom[j + 1]}: </Text>{c}
                </Text>
              ))}
            </View>
          ))}
        </View>
      </View>
    );
  }
  if (b.t === "banding") {
    return (
      <View className="gap-3">
        <Judul teks={b.judul} />
        <View className="rounded-xl border border-red-200 bg-red-50 p-3">
          <Text className="mb-2 text-sm font-semibold text-red-800">Konvensional</Text>
          <View className="gap-1.5">{b.sebelum.map((x, i) => (<View key={i} className="flex-row gap-2"><Text className="text-sm text-red-900">✕</Text><Text className="text-sm text-red-900 flex-1">{x}</Text></View>))}</View>
        </View>
        <View className="rounded-xl border border-green-200 bg-green-50 p-3">
          <Text className="mb-2 text-sm font-semibold text-green-800">Digital</Text>
          <View className="gap-1.5">{b.sesudah.map((x, i) => (<View key={i} className="flex-row gap-2"><Text className="text-sm text-green-900">✓</Text><Text className="text-sm text-green-900 flex-1">{x}</Text></View>))}</View>
        </View>
      </View>
    );
  }
  if (b.t === "peta") {
    return (
      <View>
        <Judul teks={b.judul} />
        {b.lapisan.map((l, i) => (
          <View key={i}>
            <View className="rounded-2xl border-2 border-dashed border-border p-3">
              <Text className="mb-2 text-xs font-bold uppercase text-muted-foreground">{l.nama}</Text>
              <View className="gap-2">
                {l.isi.map((n, j) => (
                  <View key={j} className="rounded-xl bg-primary/10 p-3">
                    <Text className="text-sm font-semibold text-foreground">{n.nama}</Text>
                    <Text className="text-xs text-muted-foreground">{n.ket}</Text>
                  </View>
                ))}
              </View>
            </View>
            {i < b.lapisan.length - 1 ? <Text className="text-center text-muted-foreground my-0.5">↓</Text> : null}
          </View>
        ))}
      </View>
    );
  }
  // layar: gambar simulasi tampilan HP
  return (
    <View>
      <Judul teks={b.judul} />
      {b.ket ? <Text className="mb-2 text-xs text-muted-foreground">{b.ket}</Text> : null}
      <View className="self-center w-full rounded-[28px] border-4 border-slate-800 bg-white p-3" style={{ maxWidth: 320 }}>
        <View className="self-center mb-2 h-1.5 w-16 rounded-full bg-slate-300" />
        <Text className="mb-2 px-1 text-sm font-bold text-slate-900">{b.layar.judul}</Text>
        <View className="gap-1.5">
          {b.layar.baris.map((r, i) => (
            <View key={i} className="flex-row items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-2">
              <Text className="text-xs text-slate-900 flex-1">{r.kiri}</Text>
              <View className={`rounded-full px-2 py-0.5 ${KELAS_NADA[r.nada].wadah}`}><Text className={`text-[11px] font-semibold ${KELAS_NADA[r.nada].teks}`}>{r.kanan}</Text></View>
            </View>
          ))}
        </View>
        {b.layar.catatan ? <Text className="mt-2 px-1 text-[11px] text-slate-500">{b.layar.catatan}</Text> : null}
      </View>
    </View>
  );
}

export function SelengkapnyaScreen() {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [bagian, setBagian] = useState<Bagian[] | null>(null);
  const [galat, setGalat] = useState("");
  const [aktif, setAktif] = useState(0);

  const muat = useCallback(async () => {
    setGalat("");
    const res = await api.adminSelengkapnya();
    if (res.success && res.data) setBagian((res.data as { bagian: Bagian[] }).bagian);
    else setGalat(res.message || "Gagal memuat materi.");
  }, []);
  useEffect(() => { void muat(); }, [muat]);

  if (galat) {
    return (
      <View className="flex-1 bg-background px-4 py-8 gap-3">
        <View className="flex-row items-center gap-2"><AlertTriangle size={16} color="#dc2626" /><Text className="text-sm text-red-600 flex-1">{galat}</Text></View>
        <View className="flex-row"><Button size="sm" variant="outline" onPress={() => void muat()}>Coba lagi</Button></View>
      </View>
    );
  }
  if (!bagian) {
    return <View className="flex-1 bg-background items-center justify-center gap-2"><ActivityIndicator color={colors.primary} /><Text className="text-sm text-muted-foreground">Memuat materi...</Text></View>;
  }

  const b = bagian[Math.min(aktif, bagian.length - 1)];
  return (
    <ScrollView className="flex-1 bg-background" contentContainerStyle={{ paddingBottom: 32 + insets.bottom }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} className="py-3" contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
        {bagian.map((x, i) => (
          <Pressable
            key={x.id}
            onPress={() => setAktif(i)}
            accessibilityRole="tab"
            accessibilityState={{ selected: i === aktif }}
            className={`rounded-full border px-3.5 py-1.5 ${i === aktif ? "bg-primary border-primary" : "bg-card border-border"}`}
          >
            <Text className={`text-sm font-medium ${i === aktif ? "text-primary-foreground" : "text-foreground"}`}>{x.judul}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <View className="px-4 gap-4">
        <View>
          <Text className="text-lg font-bold text-foreground">{b.judul}</Text>
          <Text className="text-sm text-muted-foreground">{b.ringkas}</Text>
        </View>
        {b.blok.map((k, i) => <BlokView key={`${b.id}-${i}`} b={k} />)}
      </View>
    </ScrollView>
  );
}
