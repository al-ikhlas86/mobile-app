import React, { useEffect, useState, useLayoutEffect } from "react";
import { View, Text } from "react-native";
import { QrCode, Mail, Users, Shield, HardDrive, FileText, CreditCard, Clock, RefreshCw, GraduationCap, UserCog, MessageCircle, Megaphone, Ban, Activity, History, BarChart3, MessageSquareWarning, MapPin, Users2, Server, Award, Globe, Download, KeyRound, ShieldCheck, UserPlus, Presentation } from "lucide-react-native";
import { SummaryCard } from "../../SummaryCard";
import { QuickMenuGrid, type MenuCategory } from "../../QuickMenuGrid";
import { SemuaMenuView } from "../../SemuaMenuView";
import { useIsFocused } from "@react-navigation/native";
import { useBackWhen } from "../../../hooks/useBackWhen";
import { api } from "../../../services/api";
import { DashboardLayout } from "../../DashboardLayout";
import { segar } from "../../../services/simpananData";

interface Props { onNavigate: (screen: string, params?: Record<string, unknown>) => void; }
interface Stats { totalSiswaAktif: number; totalPenggunaAktif: number; totalPegawaiAktif: number; lastSyncAt: string | null; }

function formatSync(ts: string | null): string {
  if (!ts) return "Belum pernah sync";
  const d = new Date(ts.replace(" ", "T"));
  return d.toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function AdminITDashboard({ onNavigate }: Props) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [showAllMenu, setShowAllMenu] = useState(false);
  // isFocused WAJIB - tanpa ini, useBackWhen TETAP "mendengarkan" tombol
  // kembali walau Dashboard sedang TIDAK terlihat (mis. user sudah pindah
  // ke layar lain dari "Semua Menu", spt Jadwal Kerja) krn komponen ini
  // tidak pernah unmount saat navigasi STACK (cuma di-tumpuk). Tanpa
  // pengecekan fokus, klik kembali PERTAMA dari layar C cuma diam-diam
  // menutup showAllMenu yg sudah tidak kelihatan (efek: "ga terjadi apa2"),
  // BUKAN navigasi sungguhan - dilaporkan user 2026-09-01 (A->B->C, kembali
  // dari C harusnya balik ke B, ternyata butuh 2x klik & malah lompat ke A).
  const isFocused = useIsFocused();
  useBackWhen(showAllMenu && isFocused, () => setShowAllMenu(false));

  useLayoutEffect(() => {
    void segar("statistik", () => api.stats(), (res: any) => {
      if (res.success) setStats(res.data);
      setLoading(false);
    });
  }, []);

  const today = new Date().toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  const menuCategories: MenuCategory[] = [
    { title: "Perangkat & Infrastruktur", items: [
      { label: "Koneksi Bot WhatsApp", icon: <MessageCircle size={20} color="#15803d" />, colorScheme: "green", onPress: () => onNavigate("koneksi-wa-bot") },
      { label: "Perangkat", icon: <Activity size={20} color="#7c3aed" />, colorScheme: "purple", onPress: () => onNavigate("status-sinkronisasi") },
      { label: "Infrastruktur", icon: <Download size={20} color="#4338ca" />, colorScheme: "indigo", onPress: () => onNavigate("infrastruktur") },
      { label: "Selengkapnya", icon: <Presentation size={20} color="#7c3aed" />, colorScheme: "purple", onPress: () => onNavigate("selengkapnya") },
    ] },
    { title: "Pengguna & Akses", items: [
      { label: "Manajemen Pengguna", icon: <Users size={20} color="#1d4ed8" />, colorScheme: "blue", onPress: () => onNavigate("manajemen-pengguna") },
      { label: "Kapasitas Tambahan", icon: <Users2 size={20} color="#0f766e" />, colorScheme: "teal", onPress: () => onNavigate("kapasitas-tambahan") },
      { label: "Role & Hak Akses", icon: <Shield size={20} color="#7c3aed" />, colorScheme: "purple", onPress: () => onNavigate("role-hak-akses") },
      { label: "Pengguna Diblokir", icon: <Ban size={20} color="#be123c" />, colorScheme: "red", onPress: () => onNavigate("blokiran-komentar") },
    ] },
    { title: "Konten & Komunikasi", items: [
      { label: "Buat Pengumuman", icon: <Megaphone size={20} color="#b45309" />, colorScheme: "orange", onPress: () => onNavigate("buat-pengumuman") },
      { label: "Berita", icon: <FileText size={20} color="#1d4ed8" />, colorScheme: "blue", onPress: () => onNavigate("berita-acara") },
      { label: "Kelola Website", icon: <Globe size={20} color="#0f766e" />, colorScheme: "teal", onPress: () => onNavigate("kelola-website") },
      { label: "Aduan Masuk", icon: <MessageSquareWarning size={20} color="#dc2626" />, colorScheme: "red", onPress: () => onNavigate("aduan-masuk") },
    ] },
    { title: "Akademik & Kesiswaan", items: [
      { label: "Pendaftaran PSB", icon: <GraduationCap size={20} color="#15803d" />, colorScheme: "green", onPress: () => onNavigate("psb-online") },
      { label: "Rekrutmen Pegawai", icon: <UserPlus size={20} color="#1d4ed8" />, colorScheme: "blue", onPress: () => onNavigate("rekrutmen") },
      { label: "Nilai Raport", icon: <Award size={20} color="#7c3aed" />, colorScheme: "purple", onPress: () => onNavigate("nilai-raport") },
    ] },
    { title: "Presensi", items: [
      { label: "Presensi", icon: <Clock size={20} color="#b45309" />, colorScheme: "orange", onPress: () => onNavigate("presensi-admin-tu") },
      { label: "Rekapitulasi Kehadiran", icon: <BarChart3 size={20} color="#7c3aed" />, colorScheme: "purple", onPress: () => onNavigate("rekapitulasi-kehadiran") },
      { label: "Ringkasan Presensi", icon: <BarChart3 size={20} color="#b45309" />, colorScheme: "orange", onPress: () => onNavigate("ringkasan") },
      { label: "Performa Individu", icon: <BarChart3 size={20} color="#0d9488" />, colorScheme: "teal", onPress: () => onNavigate("performa-cari") },
      { label: "Pengaturan Lokasi Presensi", icon: <MapPin size={20} color="#15803d" />, colorScheme: "green", onPress: () => onNavigate("pengaturan-lokasi") },
      { label: "Jam Keterlambatan", icon: <Clock size={20} color="#b45309" />, colorScheme: "orange", onPress: () => onNavigate("pengaturan-jam-keterlambatan") },
      { label: "Titik Scan", icon: <QrCode size={20} color="#0d9488" />, colorScheme: "teal", onPress: () => onNavigate("titik-scan") },
    ] },
    { title: "Keuangan", items: [
      { label: "Keuangan", icon: <CreditCard size={20} color="#15803d" />, colorScheme: "green", onPress: () => onNavigate("keuangan-admin") },
    ] },
    { title: "Sistem & Pemeliharaan", items: [
      { label: "Backup Database", icon: <HardDrive size={20} color="#0f766e" />, colorScheme: "teal", onPress: () => onNavigate("backup-database") },
      { label: "Log Aktivitas", icon: <History size={20} color="#1d4ed8" />, colorScheme: "blue", onPress: () => onNavigate("log-aktivitas") },
      { label: "Kondisi VPS", icon: <Server size={20} color="#4338ca" />, colorScheme: "indigo", onPress: () => onNavigate("kondisi-vps") },
      { label: "Keamanan", icon: <ShieldCheck size={20} color="#b91c1c" />, colorScheme: "red", onPress: () => onNavigate("keamanan") },
      { label: "Kunci Layanan", icon: <KeyRound size={20} color="#c2410c" />, colorScheme: "orange", onPress: () => onNavigate("kunci-layanan") },
      { label: "Email & Kontak", icon: <Mail size={20} color="#0f766e" />, colorScheme: "teal", onPress: () => onNavigate("email-kontak") },
    ] },
  ];

  if (showAllMenu) return <SemuaMenuView categories={menuCategories} onBack={() => setShowAllMenu(false)} />;

  return (
    <DashboardLayout name="Admin IT" roleLabel="Pusat Kendali Sistem" date={today}>
      <View>
        <Text className="text-sm font-semibold text-muted-foreground mb-3 uppercase">Status Sistem</Text>
        {loading ? (
          <Text className="text-sm text-muted-foreground">Memuat statistik...</Text>
        ) : stats ? (
          <View className="flex-row flex-wrap gap-3">
            <View style={{ width: "47%" }}><SummaryCard label="Total Siswa Aktif" value={String(stats.totalSiswaAktif)} icon={<GraduationCap size={18} color="#1d4ed8" />} colorScheme="blue" subtitle="dari Hub API" /></View>
            <View style={{ width: "47%" }}><SummaryCard label="Total Pengguna Aktif" value={String(stats.totalPenggunaAktif)} icon={<Users size={18} color="#7c3aed" />} colorScheme="purple" subtitle="akun aplikasi ini" /></View>
            <View style={{ width: "47%" }}><SummaryCard label="Total Pegawai Aktif" value={String(stats.totalPegawaiAktif)} icon={<UserCog size={18} color="#16a34a" />} colorScheme="green" subtitle="dari Hub API" /></View>
            <View style={{ width: "47%" }}><SummaryCard label="Sinkronisasi Terakhir" value={formatSync(stats.lastSyncAt)} icon={<RefreshCw size={18} color="#b45309" />} colorScheme="orange" subtitle="Hub API + Absen" /></View>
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
