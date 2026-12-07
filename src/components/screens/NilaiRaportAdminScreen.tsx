import React, { useState } from "react";
import { View } from "react-native";
import { ClipboardList, Settings } from "lucide-react-native";
import { NilaiGuruScreen } from "./NilaiGuruScreen";
import { PengaturanNilaiScreen } from "./PengaturanNilaiScreen";
import { PanelGeser, TabRata } from "../ui/PanelGeser";
import { GayaRata } from "../ui/GayaRata";

type Tab = "isi" | "pengaturan";

// Menu "Nilai Raport" untuk Admin TU / Admin IT (2026-10-02) - port native dari webview
// NilaiRaportAdminScreen.tsx: tab 1 = lembar nilai semua kelas (isi/koreksi/terbitkan - dipakai
// ulang dari layar guru, server yang membatasi hak), tab 2 = pengaturan komponen, bobot, KKM,
// dan saklar fitur. Tiap tab merender layar penuh (scroll & padding sendiri) - tab bar ini
// di luar mereka, gaya sama dgn TabBar AkademikGuruScreen.
export function NilaiRaportAdminScreen() {
  const [tab, setTab] = useState<Tab>("isi");
  const [versi, setVersi] = useState(0); // settings may have changed: reload the score sheet
  const aktif = tab === "isi" ? 0 : 1;
  const pilih = (i: number) => {
    if (i === 0 && tab !== "isi") setVersi((v) => v + 1);
    setTab(i === 0 ? "isi" : "pengaturan");
  };
  return (
    <GayaRata.Provider value>
    <View className="flex-1 bg-background">
      <TabRata tab={[{ label: "Nilai & Terbit", Icon: ClipboardList }, { label: "Pengaturan", Icon: Settings }]} aktif={aktif} onPilih={pilih} />
      <PanelGeser aktif={aktif} onPilih={pilih} panel={[<NilaiGuruScreen key={versi} />, <PengaturanNilaiScreen />]} />
    </View>
    </GayaRata.Provider>
  );
}
