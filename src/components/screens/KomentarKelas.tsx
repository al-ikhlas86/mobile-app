// Komentar KELAS pada tugas/materi (2026-12-01) - port native dari webview (KomentarKelas.tsx), sama dengan "Komentar kelas" Google Classroom:
// terlihat guru dan orang tua kelas itu; orang tua tampil sebagai "Orang tua <nama depan anak>". Data: backend routes/tugasKomentar.js (/kelas).
import { segar } from "../../services/simpananData";
import React, { useCallback, useEffect, useState, useLayoutEffect } from "react";
import { View, Text, TextInput, Pressable, ActivityIndicator } from "react-native";
import { ChevronDown, ChevronUp, MessageSquare, Send } from "lucide-react-native";
import { api } from "../../services/api";
import { Avatar } from "../Avatar";
import { useThemeColors } from "../../context/ThemeContext";

interface Komentar { id: number; peran: "guru" | "orang_tua"; nama: string; isi: string; waktu: string; saya: boolean; avatar_url?: string | null }
const MAKS = 1000;
const waktuPendek = (s: string) => new Date(s).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function KomentarKelas({ tugasId, studentCacheId }: { tugasId: number; studentCacheId?: number }) {
  const colors = useThemeColors();
  const [daftar, setDaftar] = useState<Komentar[] | null>(null);
  const [isi, setIsi] = useState("");
  const [mengirim, setMengirim] = useState(false);
  const [galat, setGalat] = useState("");

  const muat = useCallback(async () => {
    await segar(`komentar-kelas:${tugasId}:${studentCacheId}`, () => api.komentarKelasList(tugasId, studentCacheId), (res: any) => {
      if (res.success) setDaftar(res.data as Komentar[]); else { setDaftar([]); setGalat(res.message || "Gagal memuat komentar."); }
    });
  }, [tugasId, studentCacheId]);
  useLayoutEffect(() => { void muat(); }, [muat]);

  const kirim = async () => {
    const teks = isi.trim();
    if (!teks || mengirim) return;
    setMengirim(true); setGalat("");
    const res = await api.komentarKelasKirim(tugasId, studentCacheId, teks);
    setMengirim(false);
    if (!res.success) { setGalat(res.message || "Gagal mengirim komentar."); return; }
    setIsi("");
    await muat();
  };

  return (
    <View accessibilityLabel="Komentar kelas">
      {daftar !== null && daftar.length > 0 ? (
        <View className="flex-row items-center gap-2 px-4 pt-3 pb-1"><MessageSquare size={15} color={colors.primary} /><Text className="text-sm font-medium text-foreground">{daftar.length} komentar kelas</Text></View>
      ) : null}
      {daftar === null ? (
        <View className="flex-row items-center gap-2 px-4 py-3"><ActivityIndicator size="small" /><Text className="text-sm text-muted-foreground">Memuat...</Text></View>
      ) : daftar.length === 0 ? null : daftar.map((k) => (
        <View key={k.id} className="flex-row gap-3 px-4 py-2.5">
          <Avatar nama={k.nama} url={k.avatar_url} ukuran={32} tonjol={k.peran === "guru"} />
          <View className="flex-1">
            <Text className="text-sm text-foreground"><Text className="font-medium">{k.saya ? "Anda" : k.nama}</Text>{k.peran === "guru" && !k.saya ? <Text className="text-muted-foreground"> · Guru</Text> : null}<Text className="text-xs text-muted-foreground"> · {waktuPendek(k.waktu)}</Text></Text>
            <Text className="text-sm text-foreground">{k.isi}</Text>
          </View>
        </View>
      ))}
      {galat ? <Text className="px-4 text-xs text-red-600">{galat}</Text> : null}
      <View className={`${daftar && daftar.length === 0 ? "border-t border-border" : ""} px-3 py-2 flex-row items-center gap-2`}>
        <TextInput value={isi} onChangeText={(v) => setIsi(v.slice(0, MAKS))} placeholder="Tambahkan komentar kelas" placeholderTextColor={colors.mutedForeground} accessibilityLabel="Tambahkan komentar kelas"
          className="flex-1 bg-input-background border border-border rounded-full px-4 py-2.5 text-sm text-foreground" returnKeyType="send" onSubmitEditing={() => void kirim()} />
        <Pressable onPress={() => void kirim()} disabled={mengirim || isi.trim() === ""} accessibilityLabel="Kirim komentar" hitSlop={8} className={`h-10 w-10 items-center justify-center ${mengirim || isi.trim() === "" ? "opacity-40" : ""}`}>
          {mengirim ? <ActivityIndicator size="small" /> : <Send size={18} color={colors.primary} />}
        </Pressable>
      </View>
    </View>
  );
}

/** Untuk guru: tombol "Komentar kelas" di tiap tugas/materi (daftar kelola); dibuka menampilkan percakapan kelas dan kolom balas. */
export function KomentarKelasToggle({ tugasId }: { tugasId: number }) {
  const colors = useThemeColors();
  const [buka, setBuka] = useState(false);
  return (
    <View className="mt-2 pt-2 border-t border-border">
      <Pressable onPress={() => setBuka(!buka)} accessibilityState={{ expanded: buka }} className="flex-row items-center gap-1.5 self-start py-1">
        <MessageSquare size={13} color={colors.primary} /><Text className="text-xs font-medium text-primary">Komentar kelas</Text>
        {buka ? <ChevronUp size={13} color={colors.primary} /> : <ChevronDown size={13} color={colors.primary} />}
      </Pressable>
      {buka ? <View className="mt-2 rounded-xl border border-border bg-card overflow-hidden"><KomentarKelas tugasId={tugasId} /></View> : null}
    </View>
  );
}
