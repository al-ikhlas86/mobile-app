import React, { useCallback, useRef, useState, useLayoutEffect } from "react";
import { View, Text, ScrollView, ActivityIndicator, Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  AlertTriangle, ArrowDown, ArrowRight, ArrowLeft, Check, X, Circle, ShieldCheck,
  Globe, Smartphone, Server, Network, ScanFace, MessageCircle, Database, Wallet, Camera, MonitorSmartphone, Clock, UserCheck,
  BadgeCheck, Ban, KeyRound, ShieldAlert, RefreshCw, Gauge, Lock, Layers, FolderLock, BellRing, Download,
} from "lucide-react-native";
import { Card } from "../ui/Card";
import { Button } from "../ui/Button";
import { api } from "../../services/api";
import { useThemeColors } from "../../context/ThemeContext";
import { segar } from "../../services/simpananData";

// Menu Admin IT "Selengkapnya": materi presentasi sistem. Isi dikirim server (services/materiSelengkapnya.js), bukan dibundel di aplikasi,
// karena memuat detail keamanan. Padanan layar web SelengkapnyaScreen.tsx: bentuk blok sama.
type Nada = "ok" | "warn" | "bad" | "info";
type Blok =
  | { t: "p"; teks: string }
  | { t: "poin"; judul?: string; isi: string[] }
  | { t: "alur"; judul?: string; langkah: { judul: string; ket: string; ikon?: string }[] }
  | { t: "tabel"; judul?: string; kolom: string[]; baris: string[][] }
  | { t: "banding"; judul?: string; sebelum: string[]; sesudah: string[] }
  | { t: "peta"; judul?: string; lapisan: { nama: string; panah?: string; isi: { nama: string; ket: string; ikon?: string }[] }[] }
  | { t: "layar"; judul?: string; ket?: string; layar: { judul: string; baris: { kiri: string; kanan: string; nada: Nada }[]; catatan?: string } }
  | { t: "angka"; item: { nilai: string; label: string }[] }
  | { t: "kartu"; judul?: string; kartu: { ikon?: string; judul: string; butir: string[] }[] };
interface Bagian { id: string; judul: string; ringkas: string; blok: Blok[] }

const IKON: Record<string, React.ComponentType<{ size?: number; color?: string }>> = {
  Globe, Smartphone, Server, Network, ScanFace, MessageCircle, Database, Wallet, Camera, MonitorSmartphone, Clock, UserCheck,
  BadgeCheck, Ban, KeyRound, ShieldAlert, ShieldCheck, RefreshCw, Gauge, Lock, Layers, FolderLock, BellRing, Download,
};
function Ikon({ nama, size = 18, color }: { nama?: string; size?: number; color: string }) {
  const C = (nama && IKON[nama]) || Circle;
  return <C size={size} color={color} />;
}
/** Kotak berisi ikon, penanda visual yang sama di peta, langkah, dan kartu. */
function Lencana({ nama, warna, latar }: { nama?: string; warna: string; latar: string }) {
  return <View className="h-9 w-9 items-center justify-center rounded-xl" style={{ backgroundColor: latar }}><Ikon nama={nama} color={warna} /></View>;
}

const KELAS_NADA: Record<Nada, { wadah: string; teks: string }> = {
  ok: { wadah: "bg-green-100", teks: "text-green-800" },
  warn: { wadah: "bg-amber-100", teks: "text-amber-800" },
  bad: { wadah: "bg-red-100", teks: "text-red-800" },
  info: { wadah: "bg-blue-100", teks: "text-blue-800" },
};
// Aksen tiap lapisan peta (atas ke bawah): pengguna, server, sekolah.
const AKSEN = [
  { garis: "#0ea5e9", latar: "rgba(14,165,233,0.08)", ikon: "rgba(14,165,233,0.18)" },
  { garis: "#10b981", latar: "rgba(16,185,129,0.08)", ikon: "rgba(16,185,129,0.18)" },
  { garis: "#f59e0b", latar: "rgba(245,158,11,0.08)", ikon: "rgba(245,158,11,0.18)" },
];

function Kotak({ judul, children }: { judul?: string; children: React.ReactNode }) {
  return (
    <Card padding="lg">
      {judul ? <Text className="text-base font-semibold text-foreground mb-3">{judul}</Text> : null}
      {children}
    </Card>
  );
}

function BlokView({ b }: { b: Blok }) {
  const colors = useThemeColors();
  if (b.t === "p") return <Text className="text-[15px] text-muted-foreground leading-6">{b.teks}</Text>;
  if (b.t === "angka") {
    return (
      <View className="flex-row flex-wrap" style={{ gap: 10 }}>
        {b.item.map((x, i) => (
          <View key={i} className="rounded-2xl border border-border bg-card p-3.5" style={{ width: "48%" }}>
            <Text className="text-3xl font-extrabold text-primary">{x.nilai}</Text>
            <Text className="mt-1 text-xs text-muted-foreground">{x.label}</Text>
          </View>
        ))}
      </View>
    );
  }
  if (b.t === "poin") {
    return (
      <Kotak judul={b.judul}>
        <View style={{ gap: 10 }}>
          {b.isi.map((x, i) => (
            <View key={i} className="flex-row" style={{ gap: 10 }}><Check size={16} color="#16a34a" /><Text className="text-sm text-foreground flex-1">{x}</Text></View>
          ))}
        </View>
      </Kotak>
    );
  }
  if (b.t === "alur") {
    return (
      <Kotak judul={b.judul}>
        {b.langkah.map((l, i) => (
          <View key={i}>
            <View className="rounded-2xl border border-border bg-muted/30 p-3.5">
              <View className="flex-row items-center justify-between mb-2.5">
                <Lencana nama={l.ikon} warna={colors.primary} latar="rgba(120,120,120,0.15)" />
                <Text className="text-xs font-bold text-muted-foreground">Langkah {i + 1}</Text>
              </View>
              <Text className="text-sm font-semibold text-foreground">{l.judul}</Text>
              <Text className="mt-1 text-xs text-muted-foreground leading-5">{l.ket}</Text>
            </View>
            {i < b.langkah.length - 1 ? <View className="items-center py-1.5"><ArrowDown size={18} color={colors.primary} /></View> : null}
          </View>
        ))}
      </Kotak>
    );
  }
  if (b.t === "tabel") {
    return (
      <Kotak judul={b.judul}>
        <View style={{ gap: 8 }}>
          {b.baris.map((r, i) => (
            <View key={i} className="rounded-xl border border-border p-3">
              <Text className="text-sm font-semibold text-foreground">{r[0]}</Text>
              {r.slice(1).map((c, j) => (
                <View key={j} className="mt-1.5">
                  <Text className="text-[11px] uppercase text-muted-foreground">{b.kolom[j + 1]}</Text>
                  <Text className="text-sm text-foreground">{c}</Text>
                </View>
              ))}
            </View>
          ))}
        </View>
      </Kotak>
    );
  }
  if (b.t === "banding") {
    return (
      <Kotak judul={b.judul}>
        <View style={{ gap: 10 }}>
          <View className="rounded-2xl border border-red-300 bg-red-500/10 p-3.5">
            <Text className="mb-2.5 text-sm font-bold uppercase text-red-600">Konvensional</Text>
            <View style={{ gap: 8 }}>{b.sebelum.map((x, i) => (<View key={i} className="flex-row" style={{ gap: 8 }}><X size={16} color="#dc2626" /><Text className="text-sm text-foreground flex-1">{x}</Text></View>))}</View>
          </View>
          <View className="items-center"><ArrowDown size={20} color={colors.primary} /></View>
          <View className="rounded-2xl border border-green-300 bg-green-500/10 p-3.5">
            <Text className="mb-2.5 text-sm font-bold uppercase text-green-600">Digital</Text>
            <View style={{ gap: 8 }}>{b.sesudah.map((x, i) => (<View key={i} className="flex-row" style={{ gap: 8 }}><Check size={16} color="#16a34a" /><Text className="text-sm text-foreground flex-1">{x}</Text></View>))}</View>
          </View>
        </View>
      </Kotak>
    );
  }
  if (b.t === "kartu") {
    return (
      <Kotak judul={b.judul}>
        <View style={{ gap: 10 }}>
          {b.kartu.map((k, i) => (
            <View key={i} className="rounded-2xl border border-border bg-muted/30 p-3.5">
              <View className="flex-row items-center mb-2.5" style={{ gap: 12 }}>
                <Lencana nama={k.ikon} warna={colors.primary} latar="rgba(120,120,120,0.15)" />
                <Text className="text-sm font-semibold text-foreground flex-1">{k.judul}</Text>
              </View>
              <View style={{ gap: 6 }}>
                {k.butir.map((x, j) => (
                  <View key={j} className="flex-row" style={{ gap: 8 }}><View className="mt-2 h-1.5 w-1.5 rounded-full bg-primary" /><Text className="text-[13px] text-muted-foreground flex-1 leading-5">{x}</Text></View>
                ))}
              </View>
            </View>
          ))}
        </View>
      </Kotak>
    );
  }
  if (b.t === "peta") {
    return (
      <Kotak judul={b.judul}>
        {b.lapisan.map((l, i) => {
          const a = AKSEN[i % AKSEN.length];
          return (
            <View key={i}>
              <View className="rounded-2xl border border-border p-3.5" style={{ borderLeftWidth: 4, borderLeftColor: a.garis, backgroundColor: a.latar }}>
                <Text className="mb-2.5 text-[11px] font-bold uppercase" style={{ color: a.garis }}>{l.nama}</Text>
                <View style={{ gap: 10 }}>
                  {l.isi.map((n, j) => (
                    <View key={j} className="flex-row rounded-xl border border-border bg-card p-3" style={{ gap: 12 }}>
                      <Lencana nama={n.ikon} warna={a.garis} latar={a.ikon} />
                      <View className="flex-1">
                        <Text className="text-sm font-semibold text-foreground">{n.nama}</Text>
                        <Text className="mt-0.5 text-xs text-muted-foreground leading-4">{n.ket}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              </View>
              {i < b.lapisan.length - 1 ? (
                <View className="items-center py-1.5">
                  {l.panah ? <View className="rounded-full border border-border bg-card px-3 py-1"><Text className="text-[11px] text-muted-foreground">{l.panah}</Text></View> : null}
                  <ArrowDown size={16} color={colors.primary} />
                </View>
              ) : null}
            </View>
          );
        })}
      </Kotak>
    );
  }
  // layar: gambar simulasi tampilan HP
  return (
    <View>
      {b.judul ? <Text className="text-base font-semibold text-foreground">{b.judul}</Text> : null}
      {b.ket ? <Text className="mb-3 text-xs text-muted-foreground">{b.ket}</Text> : null}
      <View className="self-center w-full overflow-hidden rounded-[32px] border-[6px] border-slate-800 bg-white" style={{ maxWidth: 280 }}>
        <View className="flex-row justify-between bg-slate-50 px-5 pt-2.5 pb-1"><Text className="text-[10px] font-semibold text-slate-700">09.41</Text><Text className="text-[10px] font-semibold text-slate-700">100%</Text></View>
        <View className="bg-primary px-4 py-3"><Text className="text-sm font-bold text-primary-foreground">{b.layar.judul}</Text></View>
        <View className="bg-white p-3" style={{ gap: 6 }}>
          {b.layar.baris.map((r, i) => (
            <View key={i} className="flex-row items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5" style={{ gap: 8 }}>
              <Text className="text-xs font-medium text-slate-900 flex-1">{r.kiri}</Text>
              <View className={`rounded-full px-2 py-0.5 ${KELAS_NADA[r.nada].wadah}`}><Text className={`text-[11px] font-semibold ${KELAS_NADA[r.nada].teks}`}>{r.kanan}</Text></View>
            </View>
          ))}
          {b.layar.catatan ? <Text className="px-1 pt-1 text-[11px] text-slate-500">{b.layar.catatan}</Text> : null}
        </View>
      </View>
    </View>
  );
}

export function SelengkapnyaScreen() {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const gulir = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [bagian, setBagian] = useState<Bagian[] | null>(null);
  const [galat, setGalat] = useState("");
  const [aktif, setAktif] = useState(0);

  const muat = useCallback(async () => {
    setGalat("");
    await segar("selengkapnya", () => api.adminSelengkapnya(), (res: any) => {
      if (res.success && res.data) setBagian((res.data as { bagian: Bagian[] }).bagian);
      else setGalat(res.message || "Gagal memuat materi.");
    });
  }, []);
  useLayoutEffect(() => { void muat(); }, [muat]);

  const pindah = (i: number) => { setAktif(i); gulir.current?.scrollTo({ y: 0, animated: false }); };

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

  const idx = Math.min(aktif, bagian.length - 1);
  const b = bagian[idx];
  const sebelum = bagian[idx - 1];
  const sesudah = bagian[idx + 1];
  return (
    <ScrollView ref={gulir} className="flex-1 bg-background" stickyHeaderIndices={[1]} contentContainerStyle={{ paddingBottom: 32 + insets.bottom }}>
      <View className="mx-4 mt-3 rounded-3xl border border-border bg-primary/10 p-4">
        <View className="flex-row items-center self-start rounded-full bg-primary/15 px-2.5 py-1" style={{ gap: 6 }}>
          <ShieldCheck size={13} color={colors.primary} /><Text className="text-[11px] font-bold uppercase text-primary">Khusus Admin IT</Text>
        </View>
        <Text className="mt-2 text-xl font-extrabold text-foreground">Ekosistem Al-Ikhlas 86</Text>
        <Text className="mt-1 text-sm text-muted-foreground">Ringkasan sistem untuk presentasi: bagaimana semuanya tersambung, apa kelebihannya, dan bagaimana keamanannya dijaga.</Text>
      </View>
      <View className="bg-background">
        <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator={false} className="py-3" contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
          {bagian.map((x, i) => (
            <Pressable
              key={x.id}
              onPress={() => pindah(i)}
              accessibilityRole="tab"
              accessibilityState={{ selected: i === idx }}
              className={`flex-row items-center rounded-full border px-3.5 py-1.5 ${i === idx ? "bg-primary border-primary" : "bg-card border-border"}`}
              style={{ gap: 8 }}
            >
              <View className={`h-5 w-5 items-center justify-center rounded-full ${i === idx ? "bg-white/25" : "bg-muted"}`}><Text className={`text-[11px] font-bold ${i === idx ? "text-primary-foreground" : "text-muted-foreground"}`}>{i + 1}</Text></View>
              <Text className={`text-sm font-medium ${i === idx ? "text-primary-foreground" : "text-foreground"}`}>{x.judul}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
      <View className="px-4" style={{ gap: 16 }}>
        <View>
          <Text className="text-xs font-bold uppercase text-primary">Bagian {idx + 1} dari {bagian.length}</Text>
          <Text className="mt-1 text-2xl font-extrabold text-foreground">{b.judul}</Text>
          <Text className="mt-1 text-sm text-muted-foreground">{b.ringkas}</Text>
        </View>
        {b.blok.map((k, i) => <BlokView key={`${b.id}-${i}`} b={k} />)}
        <View className="border-t border-border pt-4" style={{ gap: 10 }}>
          {sesudah ? (
            <Pressable onPress={() => pindah(idx + 1)} accessibilityRole="button" className="flex-row items-center justify-center rounded-xl bg-primary px-4 py-3" style={{ gap: 8 }}>
              <Text className="text-sm font-semibold text-primary-foreground">{sesudah.judul}</Text><ArrowRight size={16} color="#ffffff" />
            </Pressable>
          ) : null}
          {sebelum ? (
            <Pressable onPress={() => pindah(idx - 1)} accessibilityRole="button" className="flex-row items-center justify-center rounded-xl border border-border bg-card px-4 py-3" style={{ gap: 8 }}>
              <ArrowLeft size={16} color={colors.primary} /><Text className="text-sm font-medium text-foreground">{sebelum.judul}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </ScrollView>
  );
}
