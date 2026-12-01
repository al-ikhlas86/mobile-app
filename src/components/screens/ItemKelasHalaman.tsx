// Halaman satu tugas/materi di dalam Kelas (2026-12-01) - port native dari webview (ItemKelasHalaman.tsx), meniru halaman tugas/materi
// Google Classroom (tampilan orang tua): bilah atas (kembali), judul besar, info, "Tambahkan komentar kelas", deskripsi, lampiran,
// panel "Tugas Anda" (tugas saja), lalu "Komentar kelas" dengan kolom tulis. Menggantikan seluruh tampilan kelas saat dibuka.
import React from "react";
import { View, Text, Pressable, Linking } from "react-native";
import { ArrowLeft, BookOpen, ClipboardList, FileText, MessageSquare } from "lucide-react-native";
import { API_URL } from "../../services/api";
import { KomentarKelas } from "./KomentarKelas";
import { useThemeColors } from "../../context/ThemeContext";

export interface ItemHalaman {
  id: number;
  jenis: "tugas" | "materi";
  judul: string;
  guru_nama?: string | null;
  mata_pelajaran_nama?: string | null;
  tanggal: string;
  deadline?: string | null;
  deadline_jam?: string | null;
  deskripsi?: string | null;
  lampiran_filename?: string | null;
  lampiran_nama_asli?: string | null;
  lampiran_ukuran?: number | null;
}

const tgl = (s: string) => new Date(s.slice(0, 10) + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
const ukuran = (b: number) => (b < 1024 ? `${b} B` : b < 1048576 ? `${Math.round(b / 1024)} KB` : `${(b / 1048576).toFixed(1)} MB`);

export function ItemKelasHalaman({ item, studentCacheId, panelTugasAnda, onKembali }: {
  item: ItemHalaman; studentCacheId: number; panelTugasAnda?: React.ReactNode; onKembali: () => void;
}) {
  const colors = useThemeColors();
  const Ikon = item.jenis === "tugas" ? ClipboardList : BookOpen;
  return (
    <View className="rounded-2xl bg-card border border-border overflow-hidden">
      <View className="flex-row items-center gap-1 px-2 py-2 border-b border-border">
        <Pressable onPress={onKembali} accessibilityLabel="Kembali ke daftar" hitSlop={8} className="p-2"><ArrowLeft size={20} color={colors.foreground} /></Pressable>
        <View className="flex-row items-center gap-1.5"><Ikon size={15} color={colors.mutedForeground} /><Text className="text-sm text-muted-foreground">{item.jenis === "tugas" ? "Tugas" : "Materi"}</Text></View>
      </View>
      <View className="px-4 pt-4 pb-3">
        <Text className="text-[22px] leading-7 text-foreground">{item.judul}</Text>
        <Text className="text-xs text-muted-foreground mt-1">{item.guru_nama ?? "Guru"}{item.mata_pelajaran_nama ? ` · ${item.mata_pelajaran_nama}` : ""} · Diposting {tgl(item.tanggal)}</Text>
        {item.jenis === "tugas" ? (
          <Text className="text-sm text-foreground mt-2">{item.deadline ? `Batas waktu ${tgl(item.deadline)}${item.deadline_jam ? `, ${String(item.deadline_jam).slice(0, 5)} WIB` : ""}` : "Tak ada batas waktu"}</Text>
        ) : null}
        <View className="mt-3 flex-row items-center gap-2"><MessageSquare size={16} color={colors.primary} /><Text className="text-sm font-medium text-primary">Komentar kelas ada di bagian bawah</Text></View>
      </View>
      <View className="h-px bg-border" />
      {item.deskripsi ? <Text className="px-4 py-4 text-sm text-foreground">{item.deskripsi}</Text> : null}
      {item.lampiran_filename ? (
        <View className="px-4 pb-4">
          <Text className="text-sm font-medium text-foreground mb-2">Lampiran</Text>
          <Pressable onPress={() => void Linking.openURL(`${API_URL}/uploads/tugas/${item.lampiran_filename}`)} accessibilityRole="link" className="flex-row items-center gap-3 rounded-xl border border-border px-3 py-3">
            <View className="w-9 h-9 rounded-lg bg-primary/10 items-center justify-center"><FileText size={18} color={colors.primary} /></View>
            <View className="flex-1">
              <Text numberOfLines={1} className="text-sm text-foreground">{item.lampiran_nama_asli ?? "Lampiran"}</Text>
              {typeof item.lampiran_ukuran === "number" ? <Text className="text-xs text-muted-foreground">{ukuran(item.lampiran_ukuran)} · ketuk untuk membuka atau mengunduh</Text> : null}
            </View>
          </Pressable>
        </View>
      ) : null}
      {panelTugasAnda}
      <View className="h-px bg-border" />
      <KomentarKelas tugasId={item.id} studentCacheId={studentCacheId} />
    </View>
  );
}
