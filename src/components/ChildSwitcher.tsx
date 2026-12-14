import React, { useContext } from "react";
import { GayaRata } from "./ui/GayaRata";
import { ScrollView, Pressable, Text, View } from "react-native";
import { useThemeColors } from "../context/ThemeContext";
import { setAnakTerpilih } from "../services/anakTerpilihService";

export interface ChildOption {
  id: number;
  nama: string;
  kelas_nama?: string | null;
}

interface Props {
  children: ChildOption[];
  activeId: number | null;
  onChange: (id: number) => void;
}

// Dipakai di SEMUA layar Orang Tua yang menampilkan/mengirim data atas nama
// 1 anak (Presensi Anak, Jadwal Pelajaran, Kirim Aduan, Pengenalan Wajah,
// Dashboard) - akun Orang Tua bisa punya lebih dari 1 anak (tabel
// parent_students), jadi harus SELALU jelas anak MANA yang sedang aktif
// sebelum data ditampilkan/dikirim (keputusan desain user 2026-08-30:
// "HARAM banget kalo sampe salah pembacaan/salah pendataan"). Sengaja
// disembunyikan total (return null) kalau cuma 1 anak - tidak menambah
// noise UI untuk mayoritas akun yang memang cuma py 1 anak.
export function ChildSwitcher({ children, activeId, onChange }: Props) {
  const colors = useThemeColors();
  // Tabbed pages: flush and only tinted, so it is not mistaken for the swipeable menu below it.
  const rata = useContext(GayaRata);
  if (children.length <= 1) return null;
  return (
    // style flexGrow/flexShrink 0 + alignItems flex-start WAJIB - tanpa ini,
    // ScrollView (yang defaultnya TUMBUH mengisi ruang tersisa) ikut
    // memanjang vertikal saat dipakai di layar yang induknya flex column
    // "flex-1" (mis. FaceEnrollmentScreen), lalu tiap tombol anak ikut
    // ter-stretch setinggi layar krn contentContainer default alignItems-nya
    // "stretch" - dilaporkan user 2026-09-02 ("tombolnya kegedean, BUG
    // kacau"). Di Dashboard tidak kelihatan krn induknya ScrollView
    // (tinggi mengikuti konten), jadi bug ini cuma muncul di sebagian layar.
    <ScrollView
      horizontal
      nestedScrollEnabled
      showsHorizontalScrollIndicator={false}
      style={{ flexGrow: 0, flexShrink: 0 }}
      contentContainerStyle={{ gap: rata ? 0 : 8, paddingVertical: rata ? 0 : 2, alignItems: "flex-start", flexGrow: children.length <= 2 ? 1 : 0 }}
    >
      {children.map((c) => {
        const active = c.id === activeId;
        return (
          <Pressable
            key={c.id}
            onPress={() => { setAnakTerpilih(c.id); onChange(c.id); }}
            style={children.length <= 2 ? { flex: 1, minWidth: 0 } : undefined}
            accessibilityState={{ selected: active }}
            className={`px-3.5 py-2 ${rata ? "border-b-2" : "rounded-xl border"} ${children.length <= 2 ? "items-center" : ""} ${active ? (rata ? "bg-primary/10 border-primary" : "bg-primary border-primary") : "bg-card border-border"}`}
          >
            <Text numberOfLines={1} className={`text-sm font-medium ${active ? (rata ? "text-primary" : "text-primary-foreground") : "text-foreground"}`}>{c.nama}</Text>
            {c.kelas_nama ? (
              <Text numberOfLines={1} style={{ fontSize: 10, color: active ? (rata ? colors.primary : colors.primaryForeground) : colors.mutedForeground, opacity: active ? 0.8 : 1 }}>
                Kelas {c.kelas_nama}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
