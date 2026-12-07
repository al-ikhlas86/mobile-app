import React, { useState } from "react";
import { View } from "react-native";
import { CalendarDays, GraduationCap } from "lucide-react-native";
import { JadwalPelajaranScreen } from "./JadwalPelajaranScreen";
import { KelasScreen } from "./KelasScreen";
import { PanelGeser, TabRata } from "../ui/PanelGeser";
import { GayaRata } from "../ui/GayaRata";

type AkademikTab = "jadwal" | "kelas";

const TABS: { key: AkademikTab; label: string; Icon: React.ComponentType<{ size?: number; color?: string }> }[] = [
  { key: "jadwal", label: "Jadwal & Kalender", Icon: CalendarDays },
  { key: "kelas", label: "Kelas", Icon: GraduationCap },
];

// Akademik guru: Jadwal & Kalender / Kelas, bisa digeser. Port dari versi web.
export function AkademikGuruScreen() {
  const [activeTab, setActiveTab] = useState<AkademikTab>("jadwal");

  const aktif = activeTab === "kelas" ? 1 : 0;
  const pilih = (i: number) => setActiveTab(TABS[i].key);
  return (
    <GayaRata.Provider value>
    <View className="flex-1 bg-background">
      <TabRata tab={TABS} aktif={aktif} onPilih={pilih} />
      <PanelGeser aktif={aktif} onPilih={pilih} panel={[<JadwalPelajaranScreen mode="guru" />, <KelasScreen mode="guru" />]} />
    </View>
    </GayaRata.Provider>
  );
}
