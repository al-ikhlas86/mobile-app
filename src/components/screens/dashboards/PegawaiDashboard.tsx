import { segar, gabung } from "../../../services/simpananData";
import React, { useCallback, useEffect, useState, useLayoutEffect } from "react";
import { View, Text, Pressable, DeviceEventEmitter } from "react-native";
import { useIsFocused } from "@react-navigation/native";
import { Clock, Calendar, FileText, User, CheckCircle, Award, Users, ClipboardCheck, BarChart3, PieChart, MessageSquareWarning, Search, Ban, CreditCard, ClipboardList, ScanFace, GraduationCap, Shirt, UserPlus } from "lucide-react-native";
import { SummaryCard } from "../../SummaryCard";
import { QuickMenuGrid, type MenuCategory } from "../../QuickMenuGrid";
import { SemuaMenuView } from "../../SemuaMenuView";
import { useBackWhen } from "../../../hooks/useBackWhen";
import { NewsCarousel, useNewsList } from "../../NewsCarousel";
import { api } from "../../../services/api";
import { useUnreadNotificationCount } from "../../../hooks/useUnreadNotificationCount";
import { useRaportAktif } from "../../../hooks/useRaportAktif";
import { useAutoRefresh } from "../../../hooks/useAutoRefresh";
import { getActiveSession, getLinkedParentAccount, useSessionRefreshTick, GANTI_AKUN_EVENT } from "../../../services/authService";
import { getTodayLocal } from "../../../utils/formatters";
import { DashboardLayout } from "../../DashboardLayout";
import { useThemeColors } from "../../../context/ThemeContext";
import { useAksesWebsite, dgnMenuWebsite } from "../../MenuKelolaWebsite";
import { rapikanKategori } from "../../../utils/kategoriMenu";

interface Props { onNavigate: (screen: string, params?: Record<string, unknown>) => void; }
interface AttendanceRow { tanggal: string; status: string; }

export function PegawaiDashboard({ onNavigate }: Props) {
  const colors = useThemeColors();
  const punyaAkunOrangTua = getLinkedParentAccount() !== null; // pegawai yang juga orang tua murid -> kategori "Anak Saya"
  const tampilNilai = useRaportAktif();
  // Lencana kartu sisi anak (kategori Anak Saya) - hitungan akun Orang Tua tertaut.
  const { akademikAnak: akademikAnakBadge, raportAnak: nilaiAnakBadge } = useUnreadNotificationCount();
  const [records, setRecords] = useState<AttendanceRow[]>([]);
  const [daysPresent, setDaysPresent] = useState(0);
  const [loading, setLoading] = useState(true);
  const [showAllMenu, setShowAllMenu] = useState(false);
  // isFocused - lihat catatan lengkap di AdminITDashboard.tsx (pola sama
  // dipakai semua dashboard): tanpa ini, kembali dari layar hasil "Semua
  // Menu" butuh 2x klik & lompat ke Beranda (bukan balik ke Semua Menu).
  const isFocused = useIsFocused();
  useBackWhen(showAllMenu && isFocused, () => setShowAllMenu(false));
  // useSessionRefreshTick() (2026-09-04) - lihat catatan lengkap di
  // webview GuruDashboard.tsx.
  useSessionRefreshTick();
  const session = getActiveSession();
  // Kepala Sekolah (2026-09-04) - FLAG di atas role dasar, BUKAN dashboard
  // terpisah lagi. Lihat catatan lengkap di webview PegawaiDashboard.tsx.
  const isKepalaSekolah = session?.isKepalaSekolah === true;
  const isKetua = session?.isKetuaYayasan === true;
  // Manajemen Pengguna multi-flag (2026-09-04) - lihat catatan lengkap di
  // webview GuruDashboard.tsx.
  const capabilities = session?.capabilities ?? [];
  const hasCap = (cap: string) => capabilities.includes(cap);
  // admin_tu_sd/tk & admin_media_sd/tk DIGABUNG jadi generik (2026-09-14,
  // Sistem Katalog) - lihat catatan sama di GuruDashboard.tsx.
  const isTuLike = hasCap("admin_tu") || hasCap("supervisor");
  // Supervisor (capability) juga lolos requireManage di backend routes/beritaAcara.js - lihat GuruDashboard.tsx.
  // Kelola Berita: admin_media (berita acara) dan keuangan/supervisor (berita keuangan); server beritaAcara.js menjaga haknya per kategori dan katalog.
  const isMediaLike = hasCap("admin_media") || hasCap("supervisor") || hasCap("keuangan");
  // Pengaturan Nilai Raport: backend (routes/raport.js) hanya admin_it/admin_tu - supervisor TIDAK termasuk.
  const isAdminTuCap = hasCap("admin_tu");
  const isKeuangan = hasCap("keuangan");
  const news = useNewsList();

  // fetchAttendanceData murni fetch (TIDAK setState sendiri) - dipakai 2
  // pemanggil dgn kebutuhan guard beda, lihat catatan lengkap di
  // GuruDashboard.tsx (pola identik).
  const fetchAttendanceData = useCallback(() => Promise.all([api.attendanceMe(), api.attendanceStatistikMe()]), []);

  // bottom-tabs TIDAK unmount layar saat pindah tab, jadi data absen di sini akan basi kalau cuma fetch sekali saat
  // mount: user checkin di tab Presensi lalu balik ke tab Beranda, angka "Presensi Bulan Ini" tetap angka LAMA
  // (laporan bug user, root cause). Dulu diatasi useFocusEffect yang memuat ulang DENGAN flag loading tiap fokus; sekarang
  // muat pertama saja di sini, sisanya (kembali fokus / aplikasi aktif lagi / tiap 30 dtk) ditangani useAutoRefresh yang
  // SENYAP.
  useLayoutEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      await segar("presensi-saya", () => gabung(api.attendanceMe(), api.attendanceStatistikMe()), ({ bagian: [res, statRes] }: any) => {
        if (!active) return;
        if (res.success) setRecords(res.data);
        if (statRes.success && statRes.data) setDaysPresent(statRes.data.days_present);
        setLoading(false);
      });
    })();
    return () => { active = false; };
  }, [fetchAttendanceData]);

  // Presensi hari ini ikut segar sendiri (kiosk wajah / HP lain) - lihat hooks/useAutoRefresh.ts.
  const muatAbsenSenyap = useCallback(async () => {
    const [res, statRes] = await fetchAttendanceData();
    if (res.success) setRecords(res.data);
    if (statRes.success && statRes.data) setDaysPresent(statRes.data.days_present);
  }, [fetchAttendanceData]);
  useAutoRefresh(muatAbsenSenyap, 30000);

  // Pull-to-refresh Beranda (2026-09-05, W5) - tarik ke bawah refetch data
  // absen HARI INI + berita (news.refresh), lihat DashboardLayout::onRefresh.
  const handleRefresh = useCallback(async () => {
    const [[res, statRes]] = await Promise.all([fetchAttendanceData(), news.refresh()]);
    if (res.success) setRecords(res.data);
    if (statRes.success && statRes.data) setDaysPresent(statRes.data.days_present);
  }, [fetchAttendanceData, news.refresh]);

  const today = getTodayLocal();
  // "Hadir" HANYA Hadir/Terlambat (dulu cuma cek ADA baris, "Izin" ikut
  // tampil "Hadir" - bug nyata). "Presensi Bulan Ini" pakai sumber SAMA dgn
  // layar Statistik (days_present, cuma Hadir/Terlambat di hari sekolah
  // resmi) - dulu count semua baris attendance_cache apa adanya, ikut
  // menghitung "Izin" & Sabtu/Minggu sbg "hadir" (bug nyata, laporan user
  // 2026-08-31: Statistik "2/n" vs Beranda "5" utk data yang sama).
  const todayRecord = records.find((r) => r.tanggal === today);
  const hadirHariIni = todayRecord?.status === 'Hadir' || todayRecord?.status === 'Terlambat';
  const hadirBulanIni = daysPresent;
  const todayLabel = new Date().toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  const menuDasar: MenuCategory[] = [
    { title: "Presensi & Wajah", items: [
      { label: "Presensi Pegawai", icon: <Clock size={20} color="#1d4ed8" />, colorScheme: "blue", onPress: () => onNavigate("presensi") },
      { label: "Pengenalan Wajah", icon: <User size={20} color="#7c3aed" />, colorScheme: "purple", onPress: () => onNavigate("pengenalan-wajah") },
      // Ringkasan milik sendiri. Yang memegang rekap sudah mendapat menu ini di kategori rekap (tab "Saya" ada di dalamnya).
      ...(isTuLike || isKepalaSekolah || isKetua ? [] : [
        { label: "Ringkasan Presensi", icon: <PieChart size={20} color="#b45309" />, colorScheme: "orange" as const, onPress: () => onNavigate("ringkasan") },
      ]),
    ] },
    { title: "Kehadiran & Rekap", items: [
      ...(isTuLike || isKepalaSekolah || isKetua ? [
        { label: "Kehadiran Siswa", icon: <Users size={20} color="#0f766e" />, colorScheme: "teal" as const, onPress: () => onNavigate("presensi-admin-tu") },
        { label: "Rekapitulasi Kehadiran", icon: <BarChart3 size={20} color="#4338ca" />, colorScheme: "indigo" as const, onPress: () => onNavigate("rekapitulasi-kehadiran") },
        { label: "Ringkasan Presensi", icon: <PieChart size={20} color="#b45309" />, colorScheme: "orange" as const, onPress: () => onNavigate("ringkasan") },
      ] : []),
      ...(isTuLike || isKepalaSekolah || isKetua ? [
        { label: "Performa Individu", icon: <BarChart3 size={20} color="#0d9488" />, colorScheme: "teal" as const, onPress: () => onNavigate("performa-cari") },
      ] : []),
    ] },
    { title: "Persetujuan & Aduan", items: [
      ...(isKepalaSekolah || isKetua ? [
        { label: isKepalaSekolah ? "Persetujuan Izin Guru" : "Izin Kepsek & Pengurus", icon: <ClipboardCheck size={20} color="#1d4ed8" />, colorScheme: "blue" as const, onPress: () => onNavigate("persetujuan-izin-guru") },
      ] : []),
      // Kepsek TANPA capability TU juga butuh lihat Aduan Masuk (sejak Aduan
      // Pegawai ada, 2026-09-14) - blok isTuLike di bawah SUDAH menyertakan
      // "Aduan Masuk" utk kepsek yg KEBETULAN juga TU, di sini KHUSUS kepsek
      // murni supaya tidak dobel.
      ...(isKepalaSekolah && !isTuLike ? [
        { label: "Aduan Masuk", icon: <MessageSquareWarning size={20} color="#dc2626" />, colorScheme: "red" as const, onPress: () => onNavigate("aduan-masuk") },
      ] : []),
      ...(isTuLike ? [
        { label: "Aduan Masuk", icon: <MessageSquareWarning size={20} color="#dc2626" />, colorScheme: "red" as const, onPress: () => onNavigate("aduan-masuk") },
      ] : []),
    ] },
    { title: "Tata Usaha & Akademik", items: [
      // Kapasitas Admin TU SD/TK/Supervisor (2026-09-04).
      ...(isAdminTuCap && tampilNilai ? [
        { label: "Pengaturan Nilai Raport", icon: <Award size={20} color="#7c3aed" />, colorScheme: "purple" as const, onPress: () => onNavigate("nilai-raport") },
      ] : []),
      ...(isTuLike || isKepalaSekolah || isKetua ? [
        { label: "Pendaftaran PSB", icon: <GraduationCap size={20} color="#15803d" />, colorScheme: "green" as const, onPress: () => onNavigate("psb-online") },
        { label: "Cari Siswa & Guru", icon: <Search size={20} color="#0f766e" />, colorScheme: "teal" as const, onPress: () => onNavigate("cari-siswa-guru") },
      ] : []),
      ...(hasCap("admin_rekrutmen") || isKetua ? [
        { label: "Rekrutmen Pegawai", icon: <UserPlus size={20} color="#1d4ed8" />, colorScheme: "blue" as const, onPress: () => onNavigate("rekrutmen") },
      ] : []),
    ] },
    { title: "Konten & Komunikasi", items: [
      // Kapasitas Admin Media SD/TK (2026-09-04).
      ...(isMediaLike ? [
        { label: "Kelola Berita", icon: <FileText size={20} color="#1d4ed8" />, colorScheme: "blue" as const, onPress: () => onNavigate("berita-acara-admin") },
        { label: "Pengguna Diblokir", icon: <Ban size={20} color="#dc2626" />, colorScheme: "red" as const, onPress: () => onNavigate("blokiran-komentar") },
      ] : []),
      // Statistik Konten khusus berita ACARA (Admin Media); Keuangan/Supervisor tidak mengelola berita acara.
      ...(hasCap("admin_media") ? [{ label: "Statistik Konten", icon: <BarChart3 size={20} color="#7c3aed" />, colorScheme: "purple" as const, onPress: () => onNavigate("statistik-konten") }] : []),
    ] },
    { title: "Keuangan", items: [
      // Kapasitas Keuangan (2026-09-04).
      ...(isKeuangan ? [
        { label: "Data Pembayaran Siswa", icon: <CreditCard size={20} color="#1d4ed8" />, colorScheme: "blue" as const, onPress: () => onNavigate("keuangan-admin") },
      ] : []),
    ] },
    ...(punyaAkunOrangTua ? [{ title: "Anak Saya", items: [
      { label: "Kehadiran Anak", icon: <Clock size={20} color="#b45309" />, colorScheme: "orange" as const, onPress: () => onNavigate("presensi-anak") },
      { label: "Akademik Anak", icon: <ClipboardList size={20} color="#1d4ed8" />, colorScheme: "blue" as const, onPress: () => onNavigate("akademik-anak"), badgeCount: akademikAnakBadge },
      ...(tampilNilai ? [{ label: "Nilai Anak", icon: <Award size={20} color="#7c3aed" />, colorScheme: "purple" as const, onPress: () => onNavigate("nilai-anak"), badgeCount: nilaiAnakBadge }] : []),
      { label: "Pembayaran Anak", icon: <CreditCard size={20} color="#15803d" />, colorScheme: "green" as const, onPress: () => onNavigate("detail-pembayaran") },
      { label: "Seragam Anak", icon: <Shirt size={20} color="#c2410c" />, colorScheme: "orange" as const, onPress: () => onNavigate("seragam") },
      { label: "Pengenalan Wajah Anak", icon: <ScanFace size={20} color="#7c3aed" />, colorScheme: "purple" as const, onPress: () => onNavigate("pengenalan-wajah-anak") },
      { label: "Kirim Aduan Sekolah", icon: <MessageSquareWarning size={20} color="#b91c1c" />, colorScheme: "red" as const, onPress: () => onNavigate("kirim-aduan") },
      // Pindah ke akun Orang Tua tertaut (satu orang = satu akun): RootNavigator mendengarkan event ini & memanggil
      // handleSwitchAccount. Kembali ke akun staf lewat Ganti Akun (entri staf tampil saat akun orang tua aktif).
      { label: "Tampilan Orang Tua", icon: <Users size={20} color="#0f766e" />, colorScheme: "teal" as const, onPress: () => { const o = getLinkedParentAccount(); if (o) DeviceEventEmitter.emit(GANTI_AKUN_EVENT, o.id); } },
    ] }] : []),
    { title: "Informasi", items: [
      { label: "Berita", icon: <FileText size={20} color="#0f766e" />, colorScheme: "teal", onPress: () => onNavigate("berita-acara") },
    ] },
    { title: "Administrasi", items: [
      { label: "Slip Gaji", icon: <Award size={20} color="#b45309" />, colorScheme: "orange", onPress: () => onNavigate("slip-gaji") },
      { label: "Jadwal Kerja", icon: <Calendar size={20} color="#4338ca" />, colorScheme: "indigo", onPress: () => onNavigate("jadwal-kerja") },
      // Aduan Pegawai (2026-09-14) - beda dari "Aduan Masuk" di atas (itu
      // utk MENERIMA, khusus TU/Kepsek) - ini utk SEMUA pegawai MENGIRIM
      // aduan soal dirinya/hal umum ke Kepsek/TU/Admin IT unit sendiri.
      { label: "Kirim Aduan", icon: <MessageSquareWarning size={20} color="#dc2626" />, colorScheme: "red", onPress: () => onNavigate("kirim-aduan-pegawai") },
    ] },
    { title: "Akun", items: [
      { label: "Profil", icon: <User size={20} color="#4338ca" />, colorScheme: "indigo", onPress: () => onNavigate("profil") },
    ] },
  ];

  const bolehWebsite = useAksesWebsite();
  const menuCategories = rapikanKategori(dgnMenuWebsite(menuDasar, bolehWebsite, onNavigate));

  if (showAllMenu) return <SemuaMenuView categories={menuCategories} onBack={() => setShowAllMenu(false)} />;

  return (
    <DashboardLayout name={session?.fullName ?? "Pegawai"} roleLabel={isKetua ? "Ruang Ketua Yayasan" : isKepalaSekolah ? "Ruang Kepala Sekolah" : "Ruang Pegawai"} date={todayLabel} onRefresh={handleRefresh}>
      <View>
        <Text className="text-sm font-semibold text-muted-foreground mb-3 uppercase">Hari Ini</Text>
        {loading ? (
          <Text className="text-sm text-muted-foreground">Memuat...</Text>
        ) : (
          <View className="flex-row gap-3">
            <View className="flex-1"><SummaryCard label="Status Hari Ini" value={hadirHariIni ? "Hadir" : "-"} icon={<CheckCircle size={18} color={hadirHariIni ? "#16a34a" : colors.mutedForeground} />} colorScheme={hadirHariIni ? "green" : "default"} subtitle={today} /></View>
            <View className="flex-1"><SummaryCard label="Presensi Bulan Ini" value={String(hadirBulanIni)} icon={<Calendar size={18} color="#1d4ed8" />} colorScheme="blue" subtitle="hari hadir" /></View>
          </View>
        )}
      </View>

      <Pressable onPress={() => onNavigate("presensi")} className="w-full bg-primary rounded-2xl p-4 flex-row items-center gap-4">
        <View className="w-12 h-12 rounded-xl bg-white/20 items-center justify-center"><Clock size={24} color={colors.primaryForeground} /></View>
        <View className="flex-1">
          <Text className="text-primary-foreground font-bold text-base">Presensi Sekarang</Text>
          <Text className="text-primary-foreground text-sm">{hadirHariIni ? "Sudah presensi hari ini" : "Belum presensi masuk hari ini"}</Text>
        </View>
      </Pressable>

      <View>
        <Text className="text-sm font-semibold text-muted-foreground mb-3 uppercase">Menu</Text>
        <QuickMenuGrid items={menuCategories.flatMap((c) => c.items)} onSeeAll={() => setShowAllMenu(true)} />
      </View>

      {/* Berita dipindah ke BAWAH menu (2026-09-05, W9) - lihat catatan
          lengkap di GuruDashboard.tsx. */}
      <View>
        <View className="flex-row items-center justify-between mb-3">
          <Text className="text-sm font-semibold text-muted-foreground uppercase">Berita Terbaru</Text>
          <Pressable onPress={() => onNavigate("berita-acara")}><Text className="text-xs font-semibold text-primary">Lihat Semua</Text></Pressable>
        </View>
        <NewsCarousel items={news.terbaru} loading={news.loading} onOpenNews={(id) => onNavigate("berita-acara-viewer", { newsId: id })} />
      </View>
      <View>
        <View className="flex-row items-center justify-between mb-3">
          <Text className="text-sm font-semibold text-muted-foreground uppercase">Berita Terpopuler</Text>
          <Pressable onPress={() => onNavigate("berita-acara")}><Text className="text-xs font-semibold text-primary">Lihat Semua</Text></Pressable>
        </View>
        <NewsCarousel items={news.terpopuler} loading={news.loading} onOpenNews={(id) => onNavigate("berita-acara-viewer", { newsId: id })} />
      </View>
    </DashboardLayout>
  );
}
