import React, { useState } from "react";
import { View, Text, Pressable, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ArrowLeft, Search, Settings2 } from "lucide-react-native";
import { Input } from "./ui/Input";
import { QuickMenuButton, useBerandaPreferensi, type MenuCategory } from "./QuickMenuGrid";
import { AturMenu, type HasilAtur } from "./AturMenu";
import { rapikanSusunan, urutanDatar } from "../utils/susunanMenu";
import { useTheme, useThemeColors } from "../context/ThemeContext";

// Mode "Atur Tampilan Beranda" (2026-09-03, diminta user) - padanan native
// dari webview SemuaMenuView.tsx, lihat catatan lengkap di sana soal
// kenapa pengaturan ini ditaruh di sini (bukan layar Setting terpisah).
export function SemuaMenuView({ categories, onBack, hasBerita = false }: { categories: MenuCategory[]; onBack: () => void; hasBerita?: boolean }) {
  const [search, setSearch] = useState("");
  const [mode, setMode] = useState<"lihat" | "atur">("lihat");
  const insets = useSafeAreaInsets();
  const { isDark } = useTheme();
  const colors = useThemeColors();
  const backIconColor = isDark ? "#F1F1F2" : "#17201B";
  const { prefs, loading, belumAda, simpan } = useBerandaPreferensi();

  const peta = new Map(categories.flatMap((c) => c.items).map((i) => [i.label, i]));
  const susunan = rapikanSusunan(prefs.susunan, categories.map((c) => ({ title: c.title, item: c.items.map((i) => i.label) })), prefs);
  // Ditampilkan menurut folder/kategori milik pengguna; menu yang kini tidak tersedia dilewati.
  const filtered = susunan.kategori
    .map((k) => ({ id: k.id, title: k.nama, items: k.item.flatMap((l) => peta.get(l) ?? []).filter((i) => i.label.toLowerCase().includes(search.toLowerCase())) }))
    .filter((c) => c.items.length > 0);

  async function simpanAtur(h: HasilAtur): Promise<boolean> {
    const ok = await simpan({
      // menuOrder/hiddenMenu tetap diisi supaya aplikasi versi lama (tanpa folder) mengikuti urutan Beranda.
      hiddenMenu: [],
      menuOrder: h.susunan ? urutanDatar(h.susunan) : [],
      hideBeritaTerbaru: h.hideBeritaTerbaru,
      hideBeritaTerpopuler: h.hideBeritaTerpopuler,
      susunan: h.susunan,
    });
    if (ok) setMode("lihat");
    return ok;
  }

  if (mode === "atur") {
    return (
      <AturMenu categories={categories} awal={susunan} hasBerita={hasBerita} hideTerbaru={prefs.hideBeritaTerbaru} hideTerpopuler={prefs.hideBeritaTerpopuler}
        onBatal={() => setMode("lihat")} onSimpan={simpanAtur} />
    );
  }

  return (
    <ScrollView className="flex-1 bg-background px-4 pt-14" contentContainerStyle={{ paddingBottom: insets.bottom + 56 + 24, gap: 20 }}>
      <View className="flex-row items-center justify-between -ml-1">
        <View className="flex-row items-center gap-2">
          <Pressable onPress={onBack} className="p-1.5 rounded-full">
            <ArrowLeft size={18} color={backIconColor} />
          </Pressable>
          <Text className="text-base font-bold text-foreground">Semua Menu</Text>
        </View>
        <Pressable onPress={() => setMode("atur")} disabled={loading} className="flex-row items-center gap-1.5 px-2 py-1.5">
          <Settings2 size={14} color={colors.primary} />
          <Text className="text-xs font-medium" style={{ color: colors.primary }}>Atur Menu</Text>
        </Pressable>
      </View>

      <Input placeholder="Cari menu..." value={search} onChangeText={setSearch} icon={<Search size={18} color={colors.mutedForeground} />} />

      {belumAda ? null : filtered.length === 0 ? (
        <Text className="text-sm text-muted-foreground text-center py-8">Menu tidak ditemukan.</Text>
      ) : (
        filtered.map((cat) => (
          <View key={cat.id}>
            <Text className="text-base font-bold text-foreground mb-3">{cat.title}</Text>
            <View className="flex-row flex-wrap">
              {cat.items.map((item, idx) => (
                <QuickMenuButton key={idx} item={item} />
              ))}
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}
