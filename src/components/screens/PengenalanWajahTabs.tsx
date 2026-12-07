// ============================================================
// PENGENALAN WAJAH - TAB WALI KELAS (2026-09-05, W10) - BARU. Wali kelas
// dapat 2 tab (pola tab identik PresensiScreen.tsx: "Daftarkan Wajah" =
// FaceEnrollmentScreen APA ADANYA, tidak diubah; "Siswa Terdaftar" = list
// baru). Guru/pegawai BUKAN wali kelas TIDAK PERNAH melihat komponen ini
// sama sekali - RootNavigator merender FaceEnrollmentScreen langsung
// tanpa tab utk mereka (lihat wiring di situ), perilaku lama 100%
// tidak berubah.
// ============================================================
import React, { useState } from "react";
import { View } from "react-native";
import { ScanFace, Users } from "lucide-react-native";
import { FaceEnrollmentScreen } from "./FaceEnrollmentScreen";
import { SiswaTerdaftarScreen } from "./SiswaTerdaftarScreen";
import { PanelGeser, TabRata } from "../ui/PanelGeser";
import { GayaRata } from "../ui/GayaRata";

type Tab = "daftar" | "siswa";

export function PengenalanWajahTabs({ onNavigate }: { onNavigate: (screen: string, params?: Record<string, unknown>) => void }) {
  const [activeTab, setActiveTab] = useState<Tab>("daftar");

  const aktif = activeTab === "daftar" ? 0 : 1;
  const pilih = (i: number) => setActiveTab(i === 0 ? "daftar" : "siswa");
  return (
    <View className="flex-1 bg-background">
      <TabRata tab={[{ label: "Daftarkan Wajah", Icon: ScanFace }, { label: "Siswa Terdaftar", Icon: Users }]} aktif={aktif} onPilih={pilih} />
      <PanelGeser aktif={aktif} onPilih={pilih} panel={[
        activeTab === "daftar" ? <FaceEnrollmentScreen onNavigate={onNavigate} target="self" /> : null,
        <GayaRata.Provider value><SiswaTerdaftarScreen /></GayaRata.Provider>,
      ]} />
    </View>
  );
}
