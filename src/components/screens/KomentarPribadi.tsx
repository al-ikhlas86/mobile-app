// Komentar pribadi pada tugas/materi (2026-12-01) - port native dari webview (src/app/components/screens/KomentarPribadi.tsx).
// Satu utas per (tugas, anak) antara guru pembuat dan orang tua anak itu. Data: backend routes/tugasKomentar.js.
import { segar } from "../../services/simpananData";
import React, { useCallback, useEffect, useState, useLayoutEffect } from "react";
import { View, Text, TextInput, Pressable, ActivityIndicator } from "react-native";
import { ChevronDown, ChevronUp, MessageCircle, Send } from "lucide-react-native";
import { api } from "../../services/api";
import { Avatar } from "../Avatar";
import { useThemeColors } from "../../context/ThemeContext";

interface Komentar { id: number; peran: "guru" | "orang_tua"; nama: string; isi: string; waktu: string; saya: boolean; avatar_url?: string | null }
const MAKS = 1000;
const waktuPendek = (s: string) => new Date(s).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function KomentarPribadi({ tugasId, studentCacheId, untukGuru = false }: { tugasId: number; studentCacheId: number; untukGuru?: boolean }) {
  const colors = useThemeColors();
  const [daftar, setDaftar] = useState<Komentar[] | null>(null);
  const [isi, setIsi] = useState("");
  const [mengirim, setMengirim] = useState(false);
  const [galat, setGalat] = useState("");

  const muat = useCallback(async () => {
    await segar(`komentar-pribadi:${tugasId}:${studentCacheId}`, () => api.komentarTugasList(tugasId, studentCacheId), (res: any) => {
      if (res.success) setDaftar(res.data as Komentar[]); else { setDaftar([]); setGalat(res.message || "Gagal memuat komentar."); }
    });
  }, [tugasId, studentCacheId]);
  useLayoutEffect(() => { void muat(); }, [muat]);

  const kirim = async () => {
    const teks = isi.trim();
    if (!teks || mengirim) return;
    setMengirim(true); setGalat("");
    const res = await api.komentarTugasKirim(tugasId, studentCacheId, teks);
    setMengirim(false);
    if (!res.success) { setGalat(res.message || "Gagal mengirim komentar."); return; }
    setIsi("");
    await muat();
  };

  return (
    <View className="rounded-md border border-border bg-card p-4 gap-3" accessibilityLabel="Komentar pribadi">
      <View>
        <View className="flex-row items-center gap-1.5"><MessageCircle size={15} color={colors.primary} /><Text className="text-sm font-semibold text-foreground">Komentar pribadi</Text></View>
        <Text className="text-[11px] text-muted-foreground">{untukGuru ? "Percakapan pribadi dengan orang tua siswa ini." : "Hanya terlihat oleh Anda dan guru. Tanyakan hal tentang tugas atau materi ini."}</Text>
      </View>
      {daftar === null ? (
        <View className="flex-row items-center gap-2"><ActivityIndicator size="small" /><Text className="text-xs text-muted-foreground">Memuat...</Text></View>
      ) : daftar.length === 0 ? (
        <Text className="text-xs text-muted-foreground">Belum ada komentar.</Text>
      ) : (
        <View className="gap-2">
          {daftar.map((k) => (
            <View key={k.id} className={`max-w-[92%] flex-row items-end gap-1.5 ${k.saya ? "self-end flex-row-reverse" : "self-start"}`}>
              <Avatar nama={k.nama} url={k.avatar_url} ukuran={26} tonjol={k.peran === "guru"} />
              <View className={`flex-shrink rounded-md px-3 py-2 ${k.saya ? "bg-primary" : "bg-muted"}`}>
              <Text className={`text-[10px] mb-0.5 ${k.saya ? "text-primary-foreground/80" : "text-muted-foreground"}`}>{k.saya ? "Anda" : k.peran === "guru" ? `${k.nama} (guru)` : k.nama} · {waktuPendek(k.waktu)}</Text>
              <Text className={`text-sm ${k.saya ? "text-primary-foreground" : "text-foreground"}`}>{k.isi}</Text>
              </View>
            </View>
          ))}
        </View>
      )}
      {galat ? <Text className="text-xs text-red-600">{galat}</Text> : null}
      <View className="flex-row items-end gap-2">
        <TextInput value={isi} onChangeText={(v) => setIsi(v.slice(0, MAKS))} multiline placeholder="Tulis komentar..." placeholderTextColor={colors.mutedForeground} accessibilityLabel="Tulis komentar"
          className="flex-1 bg-input-background border border-border rounded-md px-3 py-2 text-sm text-foreground" style={{ minHeight: 44, maxHeight: 120, textAlignVertical: "top" }} />
        <Pressable onPress={() => void kirim()} disabled={mengirim || isi.trim() === ""} accessibilityLabel="Kirim komentar" className={`h-11 w-11 rounded-full bg-primary items-center justify-center ${mengirim || isi.trim() === "" ? "opacity-50" : ""}`}>
          {mengirim ? <ActivityIndicator color="#fff" size="small" /> : <Send size={16} color="#fff" />}
        </Pressable>
      </View>
      {isi.length > MAKS - 100 ? <Text className="text-[11px] text-muted-foreground text-right">{isi.length}/{MAKS}</Text> : null}
    </View>
  );
}

/** Untuk guru: tombol "Komentar orang tua" di tiap tugas/materi; dibuka menampilkan siswa yang berkomentar, ketuk satu untuk membalas. */
export function KomentarGuruToggle({ tugasId }: { tugasId: number }) {
  const colors = useThemeColors();
  const [buka, setBuka] = useState(false);
  const [ringkas, setRingkas] = useState<{ studentCacheId: number; nama: string; jumlah: number; dariOrtu: number }[] | null>(null);
  const [pilih, setPilih] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (!buka) return;
    let batal = false;
    void segar(`komentar-ringkas:${tugasId}`, () => api.komentarTugasRingkas(tugasId), (res: any) => {
      if (!batal) setRingkas(res.success ? res.data : []);
    });
    return () => { batal = true; };
  }, [buka, tugasId, pilih]);
  return (
    <View className="mt-2 pt-2 border-t border-border">
      <Pressable onPress={() => { setBuka(!buka); setPilih(null); }} accessibilityState={{ expanded: buka }} className="flex-row items-center gap-1.5 self-start py-1">
        <MessageCircle size={13} color={colors.primary} /><Text className="text-xs font-medium text-primary">Komentar orang tua</Text>
        {buka ? <ChevronUp size={13} color={colors.primary} /> : <ChevronDown size={13} color={colors.primary} />}
      </Pressable>
      {buka ? (
        <View className="mt-2 gap-2">
          {pilih !== null ? (
            <>
              <Pressable onPress={() => setPilih(null)} className="self-start py-1"><Text className="text-xs text-primary">← Semua percakapan</Text></Pressable>
              <KomentarPribadi tugasId={tugasId} studentCacheId={pilih} untukGuru />
            </>
          ) : ringkas === null ? (
            <Text className="text-xs text-muted-foreground">Memuat...</Text>
          ) : ringkas.length === 0 ? (
            <Text className="text-xs text-muted-foreground">Belum ada komentar dari orang tua.</Text>
          ) : ringkas.map((r) => (
            <Pressable key={r.studentCacheId} onPress={() => setPilih(r.studentCacheId)} className="rounded-md border border-border px-3 py-2 flex-row items-center justify-between gap-2">
              <Text numberOfLines={1} className="text-sm text-foreground flex-1">Orang tua {r.nama}</Text>
              <Text className="text-[11px] text-muted-foreground">{r.jumlah} komentar</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** Panel "Tugas Anda": komentar pribadi ke guru disembunyikan di balik tautan (seperti Classroom), dibuka bila perlu. */
export function KomentarPribadiLipat({ tugasId, studentCacheId }: { tugasId: number; studentCacheId: number }) {
  const colors = useThemeColors();
  const [buka, setBuka] = useState(false);
  return (
    <View className="gap-2">
      <Pressable onPress={() => setBuka(!buka)} accessibilityState={{ expanded: buka }} className="flex-row items-center gap-2 self-start py-1">
        <MessageCircle size={16} color={colors.primary} /><Text className="text-sm font-medium text-primary">Tambahkan komentar pribadi</Text>
      </Pressable>
      {buka ? <KomentarPribadi tugasId={tugasId} studentCacheId={studentCacheId} /> : null}
    </View>
  );
}
