import { segar } from "../../services/simpananData";
import React, { useEffect, useState, useLayoutEffect } from "react";
import { View, Text, ActivityIndicator } from "react-native";
import { CalendarDays, GraduationCap, AlertCircle } from "lucide-react-native";
import { ChildSwitcher } from "../ChildSwitcher";
import { JadwalPelajaranScreen } from "./JadwalPelajaranScreen";
import { KelasScreen } from "./KelasScreen";
import { api } from "../../services/api";
import { pilihAnak, useAnakTerpilih } from "../../services/anakTerpilihService";
import { useThemeColors } from "../../context/ThemeContext";
import { PanelGeser, TabRata, Halaman } from "../ui/PanelGeser";
import { GayaRata } from "../ui/GayaRata";

interface ChildData {
  id: number;
  nama: string;
  kelas_nama: string | null;
}

type Tab = "jadwal" | "kelas";

// Akademik orang tua: pemilih anak sekali di atas (hanya diketuk), lalu menu
// Jadwal & Kalender / Kelas yang bisa digeser. Port dari versi web.
export function AkademikSiswaScreen() {
  const colors = useThemeColors();
  const [activeTab, setActiveTab] = useState<Tab>("jadwal");
  const [children, setChildren] = useState<ChildData[]>([]);
  const [activeChildId, setActiveChildId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useLayoutEffect(() => {
    (async () => {
      setLoading(true);
      setError("");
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

  function handleSelectChild(id: number) {
    setActiveChildId(id);
  }

  const child = children.find((c) => c.id === activeChildId) ?? null;

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (error || !child) {
    return (
      <View className="flex-1 items-center justify-center bg-background gap-3 px-8">
        <AlertCircle size={32} color={colors.mutedForeground} />
        <Text className="text-sm text-muted-foreground text-center">{error || "Belum ada data anak yang tertaut ke akun ini."}</Text>
      </View>
    );
  }

  const aktif = activeTab === "kelas" ? 1 : 0;
  const pilih = (i: number) => setActiveTab(i === 1 ? "kelas" : "jadwal");
  return (
    <GayaRata.Provider value>
    <View className="flex-1 bg-background">
      <ChildSwitcher children={children} activeId={activeChildId} onChange={handleSelectChild} />
      <TabRata tab={[{ label: "Jadwal & Kalender", Icon: CalendarDays }, { label: "Kelas", Icon: GraduationCap }]} aktif={aktif} onPilih={pilih} />
      <PanelGeser aktif={aktif} onPilih={pilih} panel={[
        <JadwalPelajaranScreen mode="anak" tanpaPemilihAnak />,
        <Halaman><KelasScreen mode="ortu" studentCacheId={child.id} studentNama={child.nama} kelasNama={child.kelas_nama} /></Halaman>,
      ]} />
    </View>
    </GayaRata.Provider>
  );
}
