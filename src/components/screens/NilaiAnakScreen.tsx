import { segar } from "../../services/simpananData";
import React, { useEffect, useState, useLayoutEffect } from "react";
import { View, Text, ScrollView, ActivityIndicator } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AlertCircle } from "lucide-react-native";
import { ChildSwitcher } from "../ChildSwitcher";
import { SiswaNilaiScreen } from "./SiswaNilaiScreen";
import { api } from "../../services/api";
import { pilihAnak, useAnakTerpilih } from "../../services/anakTerpilihService";
import { useThemeColors } from "../../context/ThemeContext";
import { GayaRata } from "../ui/GayaRata";

interface ChildData { id: number; nama: string; kelas_nama: string | null }

// Layar "Nilai Anak" orang tua (2026-10-02) - jalan pintas dari beranda ke nilai anak, selain tab
// "Nilai" di dalam Akademik. Isinya sama (SiswaNilaiScreen), dibungkus pemilih anak.
export function NilaiAnakScreen() {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [children, setChildren] = useState<ChildData[]>([]);
  const [activeChildId, setActiveChildId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useLayoutEffect(() => {
    (async () => {
      await segar("anak", () => api.myChildren(), (res: any) => {
      if (res.success) {
        setChildren(res.data);
        setActiveChildId((lama) => pilihAnak(res.data, lama));
      } else {
        setError(res.message ?? "Gagal memuat data anak.");
      }
      setLoading(false);
      });
    })();
  }, []);

  const anakTerpilih = useAnakTerpilih();
  useEffect(() => {
    if (anakTerpilih !== null && children.some((c) => c.id === anakTerpilih)) setActiveChildId(anakTerpilih);
  }, [anakTerpilih, children]);

  const child = children.find((c) => c.id === activeChildId) ?? null;
  if (loading) {
    return <View className="flex-1 items-center justify-center bg-background"><ActivityIndicator color={colors.primary} /></View>;
  }
  if (error || !child) {
    return (
      <View className="flex-1 items-center justify-center bg-background gap-3 px-8">
        <AlertCircle size={32} color={colors.mutedForeground} />
        <Text className="text-sm text-muted-foreground text-center">{error || "Belum ada data anak yang tertaut ke akun ini."}</Text>
      </View>
    );
  }
  return (
    <GayaRata.Provider value>
    <View className="flex-1 bg-background">
      <ScrollView className="flex-1 px-4" contentContainerStyle={{ paddingBottom: 32 + insets.bottom, gap: 4 }}>
        <View className="-mx-4"><ChildSwitcher children={children} activeId={activeChildId} onChange={setActiveChildId} /></View>
        <SiswaNilaiScreen key={child.id} studentCacheId={child.id} studentNama={child.nama} />
      </ScrollView>
    </View>
    </GayaRata.Provider>
  );
}
