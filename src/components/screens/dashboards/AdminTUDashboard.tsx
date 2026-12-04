import { segar } from "../../../services/simpananData";
import React, { useEffect, useState, useLayoutEffect } from "react";
import { View, Text } from "react-native";
import { QrCode, GraduationCap, FileText, Clock, UserCog, BarChart3, MessageSquareWarning, Search, MapPin, Award } from "lucide-react-native";
import { SummaryCard } from "../../SummaryCard";
import { QuickMenuGrid, type MenuCategory } from "../../QuickMenuGrid";
import { SemuaMenuView } from "../../SemuaMenuView";
import { useIsFocused } from "@react-navigation/native";
import { useBackWhen } from "../../../hooks/useBackWhen";
import { api } from "../../../services/api";
import { DashboardLayout } from "../../DashboardLayout";
import { useAksesWebsite, dgnMenuWebsite } from "../../MenuKelolaWebsite";
import { rapikanKategori } from "../../../utils/kategoriMenu";

interface Props { onNavigate: (screen: string, params?: Record<string, unknown>) => void; }
interface Stats { totalSiswaAktif: number; totalPegawaiAktif: number; }

export function AdminTUDashboard({ onNavigate }: Props) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [showAllMenu, setShowAllMenu] = useState(false);
  // isFocused - lihat catatan lengkap di AdminITDashboard.tsx (pola sama
  // dipakai semua dashboard): tanpa ini, kembali dari layar hasil "Semua
  // Menu" butuh 2x klik & lompat ke Beranda (bukan balik ke Semua Menu).
  const isFocused = useIsFocused();
  useBackWhen(showAllMenu && isFocused, () => setShowAllMenu(false));
  const today = new Date().toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  useLayoutEffect(() => {
    (async () => {
      setLoading(true);
      await segar("statistik", () => api.stats(), (res: any) => {
        if (res.success) setStats(res.data);
        setLoading(false);
      });
    })();
  }, []);

  const menuDasar: MenuCategory[] = [
    { title: "Kesiswaan & Akademik", items: [
      { label: "Pendaftaran PSB", icon: <GraduationCap size={20} color="#15803d" />, colorScheme: "green", onPress: () => onNavigate("psb-online") },
      { label: "Nilai Raport", icon: <Award size={20} color="#7c3aed" />, colorScheme: "purple", onPress: () => onNavigate("nilai-raport") },
      { label: "Cari Siswa & Guru", icon: <Search size={20} color="#0f766e" />, colorScheme: "teal", onPress: () => onNavigate("cari-siswa-guru") },
    ] },
    { title: "Presensi", items: [
      { label: "Presensi", icon: <Clock size={20} color="#b45309" />, colorScheme: "orange", onPress: () => onNavigate("presensi-admin-tu") },
      { label: "Rekapitulasi Kehadiran", icon: <BarChart3 size={20} color="#7c3aed" />, colorScheme: "purple", onPress: () => onNavigate("rekapitulasi-kehadiran") },
      { label: "Ringkasan Presensi", icon: <BarChart3 size={20} color="#b45309" />, colorScheme: "orange", onPress: () => onNavigate("ringkasan") },
      { label: "Jam Keterlambatan", icon: <Clock size={20} color="#b45309" />, colorScheme: "orange", onPress: () => onNavigate("pengaturan-jam-keterlambatan") },
      { label: "Lokasi Presensi", icon: <MapPin size={20} color="#15803d" />, colorScheme: "green", onPress: () => onNavigate("pengaturan-lokasi") },
      { label: "Titik Scan", icon: <QrCode size={20} color="#0d9488" />, colorScheme: "teal", onPress: () => onNavigate("titik-scan") },
      { label: "Performa Individu", icon: <BarChart3 size={20} color="#0d9488" />, colorScheme: "teal", onPress: () => onNavigate("performa-cari") },
    ] },
    { title: "Konten & Komunikasi", items: [
      { label: "Berita", icon: <FileText size={20} color="#4338ca" />, colorScheme: "indigo", onPress: () => onNavigate("berita-acara") },
      { label: "Aduan Masuk", icon: <MessageSquareWarning size={20} color="#dc2626" />, colorScheme: "red", onPress: () => onNavigate("aduan-masuk") },
    ] },
  ];

  const bolehWebsite = useAksesWebsite();
  const menuCategories = rapikanKategori(dgnMenuWebsite(menuDasar, bolehWebsite, onNavigate));

  if (showAllMenu) return <SemuaMenuView categories={menuCategories} onBack={() => setShowAllMenu(false)} />;

  return (
    <DashboardLayout name="Admin TU" roleLabel="Administrasi Tata Usaha" date={today}>
      <View>
        <Text className="text-sm font-semibold text-muted-foreground mb-3 uppercase">Ringkasan</Text>
        {loading ? (
          <Text className="text-sm text-muted-foreground">Memuat...</Text>
        ) : stats ? (
          <View className="flex-row gap-3">
            <View className="flex-1"><SummaryCard label="Total Siswa Aktif" value={String(stats.totalSiswaAktif)} icon={<GraduationCap size={18} color="#1d4ed8" />} colorScheme="blue" subtitle="dari Hub API" /></View>
            <View className="flex-1"><SummaryCard label="Total Pegawai Aktif" value={String(stats.totalPegawaiAktif)} icon={<UserCog size={18} color="#16a34a" />} colorScheme="green" subtitle="dari Hub API" /></View>
          </View>
        ) : (
          <Text className="text-sm text-muted-foreground">Gagal memuat statistik.</Text>
        )}
      </View>
      <View>
        <Text className="text-sm font-semibold text-muted-foreground mb-3 uppercase">Menu Utama</Text>
        <QuickMenuGrid items={menuCategories.flatMap((c) => c.items)} onSeeAll={() => setShowAllMenu(true)} />
      </View>
    </DashboardLayout>
  );
}
