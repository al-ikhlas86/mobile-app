import { segar, gabung } from "../../../services/simpananData";
import React, { useCallback, useEffect, useState, useLayoutEffect } from "react";
import { View, Text, Pressable, DeviceEventEmitter } from "react-native";
import { useIsFocused } from "@react-navigation/native";
import { Clock, Calendar, FileText, User, Users, CheckCircle, BookOpen, ClipboardCheck, ClipboardList, BarChart3, MessageSquareWarning, Award, PieChart, Search, Ban, CreditCard, MapPin, ScanFace, GraduationCap, Shirt, UserPlus } from "lucide-react-native";
import { SummaryCard } from "../../SummaryCard";
import { QuickMenuGrid, useBerandaPreferensi, type MenuCategory } from "../../QuickMenuGrid";
import { SemuaMenuView } from "../../SemuaMenuView";
import { useBackWhen } from "../../../hooks/useBackWhen";
import { NewsCarousel, useNewsList } from "../../NewsCarousel";
import { api } from "../../../services/api";
import { getActiveSession, getLinkedParentAccount, useSessionRefreshTick, GANTI_AKUN_EVENT, type RoleName } from "../../../services/authService";
import { useUnreadNotificationCount } from "../../../hooks/useUnreadNotificationCount";
import { useRaportAktif } from "../../../hooks/useRaportAktif";
import { useAutoRefresh } from "../../../hooks/useAutoRefresh";
import { getTodayLocal } from "../../../utils/formatters";
import { DashboardLayout } from "../../DashboardLayout";
import { useThemeColors } from "../../../context/ThemeContext";
import { useAksesWebsite, dgnMenuWebsite } from "../../MenuKelolaWebsite";
import { rapikanKategori } from "../../../utils/kategoriMenu";

interface Props { onNavigate: (screen: string, params?: Record<string, unknown>) => void; role: RoleName; }
interface AttendanceRow { tanggal: string; status: string; }

export function GuruDashboard({ onNavigate, role }: Props) {
  const colors = useThemeColors();
  const [records, setRecords] = useState<AttendanceRow[]>([]);
  const [daysPresent, setDaysPresent] = useState(0);
  const [loading, setLoading] = useState(true);
  const [showAllMenu, setShowAllMenu] = useState(false);
  const { prefs: berandaPrefs } = useBerandaPreferensi();
  // isFocused - lihat catatan lengkap di AdminITDashboard.tsx (pola sama
  // dipakai semua dashboard): tanpa ini, kembali dari layar hasil "Semua
  // Menu" butuh 2x klik & lompat ke Beranda (bukan balik ke Semua Menu).
  const isFocused = useIsFocused();
  useBackWhen(showAllMenu && isFocused, () => setShowAllMenu(false));
  // useSessionRefreshTick() (2026-09-04) - paksa render ulang begitu sesi
  // di-refresh dari server (mis. Admin IT baru kasih capability tambahan) -
  // lihat catatan lengkap di webview GuruDashboard.tsx.
  useSessionRefreshTick();
  const session = getActiveSession();
  // Kepala Sekolah (2026-09-04) - FLAG di atas role dasar, BUKAN dashboard
  // terpisah lagi. Lihat catatan lengkap di webview GuruDashboard.tsx.
  const isKepalaSekolah = session?.isKepalaSekolah === true;
  const isKetua = session?.isKetuaYayasan === true;
  // Guru Kelas jadi FLAG (2026-09-04, Fase 3) - dulu `isGuruKelas = role ===
  // "Guru Kelas"`, sekarang session flag, pola PERSIS isKepalaSekolah di
  // atas - lihat catatan lengkap di webview GuruDashboard.tsx.
  const isWaliKelas = session?.isWaliKelas === true;
  // Manajemen Pengguna multi-flag (2026-09-04) - lihat catatan lengkap di
  // webview GuruDashboard.tsx.
  const capabilities = session?.capabilities ?? [];
  const hasCap = (cap: string) => capabilities.includes(cap);
  // admin_tu_sd/tk & admin_media_sd/tk DIGABUNG jadi generik (2026-09-14,
  // Sistem Katalog) - katalog mana yg dipegang tidak relevan di sini (cuma
  // dipakai gating menu, bukan filter data - filter datanya sendiri sudah
  // benar di server berdasar catalog_id).
  const isTuLike = hasCap("admin_tu") || hasCap("supervisor");
  // Supervisor (capability) juga lolos requireManage di backend routes/beritaAcara.js (CAN_MANAGE_GLOBAL) -
  // menu Kelola Berita Acara/Statistik/Blokir konsisten dgn BeritaAcaraAdmin.isGlobalBeritaAdmin & BeritaAcaraViewer.
  // Kelola Berita: admin_media (berita acara) dan keuangan/supervisor (berita keuangan); server beritaAcara.js menjaga haknya per kategori dan katalog.
  const isMediaLike = hasCap("admin_media") || hasCap("supervisor") || hasCap("keuangan");
  // Pengaturan Nilai Raport: backend (routes/raport.js) hanya admin_it/admin_tu - supervisor TIDAK termasuk.
  const isAdminTuCap = hasCap("admin_tu");
  const isKeuangan = hasCap("keuangan");
  const news = useNewsList();
  // Badge notifikasi menu Akademik (2026-09-24, Poin 3 Fase 2) - hook yang
  // SAMA juga dipanggil DashboardLayout (beda instance, jadi tetap 2 siklus
  // poll terpisah tiap 15 detik) - trade-off SENGAJA diambil (JSON singkat,
  // 1x per buka dashboard) drpd angkat state ini lewat context/prop-drilling
  // ke 9+ file dashboard, pola sama persis useBerandaPreferensi (QuickMenuGrid.tsx).
  const { akademik: akademikBadge, akademikAnak: akademikAnakBadge, raportAnak: nilaiAnakBadge } = useUnreadNotificationCount();
  const punyaAkunOrangTua = getLinkedParentAccount() !== null; // guru yang juga orang tua murid -> kategori "Anak Saya"
  const tampilNilai = useRaportAktif(); // menu Nilai Raport hanya muncul bila fitur dinyalakan Admin IT (mode demo selalu)

  // fetchAttendanceData murni fetch (TIDAK setState sendiri) - dipakai 2
  // pemanggil dgn kebutuhan guard beda: useFocusEffect di bawah HARUS
  // tetap cek `active` (skip setState kalau screen sudah unmount saat
  // fetch masih jalan, mis. ganti akun paksa remount MainTabs - preseden
  // lama), sedangkan handleRefresh (W5, pull-to-refresh) tidak perlu guard
  // itu (RefreshControl cuma aktif selagi layar ini kelihatan).
  const fetchAttendanceData = useCallback(() => Promise.all([api.attendanceMe(), api.attendanceStatistikMe()]), []);

  // Muat pertama (dengan flag loading) saat layar dibuat. Angka presensi TIDAK basi lagi saat pindah tab karena
  // useAutoRefresh di bawah memuat ulang SENYAP (kembali fokus / aplikasi aktif lagi / tiap 30 dtk) - lihat catatan di
  // PegawaiDashboard.tsx. Menggantikan useFocusEffect lama yang memuat ulang tiap fokus.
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

  // Pull-to-refresh Beranda (2026-09-05, W5) - lihat DashboardLayout::onRefresh.
  const handleRefresh = useCallback(async () => {
    const [[res, statRes]] = await Promise.all([fetchAttendanceData(), news.refresh()]);
    if (res.success) setRecords(res.data);
    if (statRes.success && statRes.data) setDaysPresent(statRes.data.days_present);
  }, [fetchAttendanceData, news.refresh]);

  const today = getTodayLocal();
  // Sama spt PegawaiDashboard - HANYA Hadir/Terlambat dihitung "hadir",
  // "Presensi Bulan Ini" pakai sumber sama dgn layar Statistik.
  const todayRecord = records.find((r) => r.tanggal === today);
  const hadirHariIni = todayRecord?.status === 'Hadir' || todayRecord?.status === 'Terlambat';
  const hadirBulanIni = daysPresent;
  const todayLabel = new Date().toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  const menuDasar: MenuCategory[] = [
    { title: "Presensi & Wajah", items: [
      { label: isWaliKelas ? "Kehadiran Diri" : "Presensi Guru", icon: <Clock size={20} color="#1d4ed8" />, colorScheme: "blue", onPress: () => onNavigate("presensi") },
      { label: "Pengenalan Wajah", icon: <User size={20} color="#7c3aed" />, colorScheme: "purple", onPress: () => onNavigate("pengenalan-wajah") },
      // Ringkasan milik sendiri. Yang memegang rekap sudah mendapat menu ini di kategori rekap (tab "Saya" ada di dalamnya).
      ...(isWaliKelas || isKepalaSekolah || isKetua || isTuLike ? [] : [
        { label: "Ringkasan Presensi", icon: <PieChart size={20} color="#b45309" />, colorScheme: "orange" as const, onPress: () => onNavigate("ringkasan") },
      ]),
    ] },
    { title: "Kehadiran & Rekap", items: [
      ...(isWaliKelas ? [
        { label: "Kehadiran Siswa", icon: <Users size={20} color="#0f766e" />, colorScheme: "teal" as const, onPress: () => onNavigate("presensi-admin-tu") },
        { label: "Rekapitulasi Kehadiran", icon: <BarChart3 size={20} color="#4338ca" />, colorScheme: "indigo" as const, onPress: () => onNavigate("rekapitulasi-kehadiran") },
        { label: "Ringkasan Presensi", icon: <BarChart3 size={20} color="#b45309" />, colorScheme: "orange" as const, onPress: () => onNavigate("ringkasan") },
        { label: "Performa Individu", icon: <BarChart3 size={20} color="#0d9488" />, colorScheme: "teal" as const, onPress: () => onNavigate("performa-cari") },
      ] : []),
      // Kepsek TANPA wali-kelas/TU juga butuh lihat Aduan Masuk (sejak Aduan
      // Pegawai ada, 2026-09-14) - blok isWaliKelas/isTuLike SUDAH
      // menyertakan "Aduan Masuk" utk kombinasi itu, di sini KHUSUS kepsek
      // murni supaya tidak dobel.
      // Kepsek (bukan wali kelas, bukan TU) juga butuh Kehadiran Siswa/Rekapitulasi/Ringkasan - pola sama
      // PegawaiDashboard (isTuLike || isKepalaSekolah); wali kelas & TU sudah dapat lewat blok masing-masing.
      ...((isKepalaSekolah || isKetua) && !isWaliKelas && !isTuLike ? [
        { label: "Kehadiran Siswa", icon: <Users size={20} color="#0f766e" />, colorScheme: "teal" as const, onPress: () => onNavigate("presensi-admin-tu") },
        { label: "Rekapitulasi Kehadiran", icon: <BarChart3 size={20} color="#4338ca" />, colorScheme: "indigo" as const, onPress: () => onNavigate("rekapitulasi-kehadiran") },
        { label: "Ringkasan Presensi", icon: <PieChart size={20} color="#b45309" />, colorScheme: "orange" as const, onPress: () => onNavigate("ringkasan") },
        { label: "Performa Individu", icon: <BarChart3 size={20} color="#0d9488" />, colorScheme: "teal" as const, onPress: () => onNavigate("performa-cari") },
      ] : []),
      // Kapasitas Admin TU SD/TK/Supervisor (2026-09-04, capability jamak) -
      // lihat catatan lengkap di webview GuruDashboard.tsx.
      ...(isTuLike && !isWaliKelas ? [
        { label: "Kehadiran Siswa", icon: <Users size={20} color="#0f766e" />, colorScheme: "teal" as const, onPress: () => onNavigate("presensi-admin-tu") },
        { label: "Rekapitulasi Kehadiran", icon: <BarChart3 size={20} color="#4338ca" />, colorScheme: "indigo" as const, onPress: () => onNavigate("rekapitulasi-kehadiran") },
        { label: "Ringkasan Presensi", icon: <PieChart size={20} color="#b45309" />, colorScheme: "orange" as const, onPress: () => onNavigate("ringkasan") },
        { label: "Performa Individu", icon: <BarChart3 size={20} color="#0d9488" />, colorScheme: "teal" as const, onPress: () => onNavigate("performa-cari") },
      ] : []),
    ] },
    { title: "Persetujuan & Aduan", items: [
      ...(isWaliKelas ? [
        { label: "Persetujuan Izin", icon: <ClipboardCheck size={20} color="#7c3aed" />, colorScheme: "purple" as const, onPress: () => onNavigate("persetujuan-izin") },
        { label: "Aduan Masuk", icon: <MessageSquareWarning size={20} color="#dc2626" />, colorScheme: "red" as const, onPress: () => onNavigate("aduan-masuk") },
      ] : []),
      ...(isKepalaSekolah || isKetua ? [
        { label: isKepalaSekolah ? "Persetujuan Izin Guru" : "Izin Kepsek & Pengurus", icon: <ClipboardCheck size={20} color="#1d4ed8" />, colorScheme: "blue" as const, onPress: () => onNavigate("persetujuan-izin-guru") },
      ] : []),
      ...(isKepalaSekolah && !isWaliKelas && !isTuLike ? [
        { label: "Aduan Masuk", icon: <MessageSquareWarning size={20} color="#dc2626" />, colorScheme: "red" as const, onPress: () => onNavigate("aduan-masuk") },
      ] : []),
      ...(isTuLike && !isWaliKelas ? [
        { label: "Aduan Masuk", icon: <MessageSquareWarning size={20} color="#dc2626" />, colorScheme: "red" as const, onPress: () => onNavigate("aduan-masuk") },
      ] : []),
    ] },
    { title: "Pengaturan Presensi", items: [
      ...(isKepalaSekolah ? [
        // Jam Keterlambatan & Lokasi Presensi (2026-09-24) - Kepsek CUMA
        // bisa atur katalog sendiri (backend yang validasi), singkron dgn
        // Admin IT/Admin TU katalog yang sama - bukan salinan terpisah.
        { label: "Jam Keterlambatan", icon: <Clock size={20} color="#b45309" />, colorScheme: "orange" as const, onPress: () => onNavigate("pengaturan-jam-keterlambatan") },
        { label: "Lokasi Presensi", icon: <MapPin size={20} color="#15803d" />, colorScheme: "green" as const, onPress: () => onNavigate("pengaturan-lokasi") },
      ] : []),
    ] },
    { title: "Tata Usaha & Akademik", items: [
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
    { title: "Mengajar", items: [
      { label: "Kalender Kegiatan", icon: <BookOpen size={20} color="#4338ca" />, colorScheme: "indigo", onPress: () => onNavigate("kalender-kegiatan") },
      // Akademik (2026-09-24, Poin 3 Fase 2) - GANTI "Kalender Akademik" +
      // "Buat Tugas / Materi" lama, lihat catatan lengkap di webview
      // GuruDashboard.tsx.
      { label: "Akademik", icon: <ClipboardList size={20} color="#1d4ed8" />, colorScheme: "blue", onPress: () => onNavigate("akademik"), badgeCount: akademikBadge },
      ...(tampilNilai ? [{ label: "Nilai Raport", icon: <Award size={20} color="#7c3aed" />, colorScheme: "purple" as const, onPress: () => onNavigate("nilai-guru") }] : []),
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
    { title: "Administrasi", items: [
      { label: "Slip Gaji", icon: <Award size={20} color="#b45309" />, colorScheme: "orange", onPress: () => onNavigate("slip-gaji") },
    ] },
    { title: "Informasi", items: [
      { label: "Berita", icon: <FileText size={20} color="#0f766e" />, colorScheme: "teal", onPress: () => onNavigate("berita-acara") },
    ] },
    { title: "Akun", items: [
      { label: "Profil", icon: <User size={20} color="#1d4ed8" />, colorScheme: "blue", onPress: () => onNavigate("profil") },
    ] },
  ];

  const bolehWebsite = useAksesWebsite();
  const menuCategories = rapikanKategori(dgnMenuWebsite(menuDasar, bolehWebsite, onNavigate));

  if (showAllMenu) return <SemuaMenuView categories={menuCategories} onBack={() => setShowAllMenu(false)} hasBerita />;

  return (
    <DashboardLayout name={session?.fullName ?? (isWaliKelas ? "Guru Kelas" : "Guru")} roleLabel={isKetua ? "Ruang Ketua Yayasan" : isKepalaSekolah ? "Ruang Kepala Sekolah" : isWaliKelas ? "Ruang Guru Kelas" : "Ruang Guru"} date={todayLabel} onRefresh={handleRefresh}>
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

      {/* Berita dipindah ke BAWAH menu (2026-09-05, W9) - laporan user:
          menu lebih penting, jangan bikin orang scroll lewatin berita
          dulu utk melakukan sesuatu. */}
      {!berandaPrefs.hideBeritaTerbaru && (
        <View>
          <View className="flex-row items-center justify-between mb-3">
            <Text className="text-sm font-semibold text-muted-foreground uppercase">Berita Terbaru</Text>
            <Pressable onPress={() => onNavigate("berita-acara")}><Text className="text-xs font-semibold text-primary">Lihat Semua</Text></Pressable>
          </View>
          <NewsCarousel items={news.terbaru} loading={news.loading} onOpenNews={(id) => onNavigate("berita-acara-viewer", { newsId: id })} />
        </View>
      )}
      {!berandaPrefs.hideBeritaTerpopuler && (
        <View>
          <View className="flex-row items-center justify-between mb-3">
            <Text className="text-sm font-semibold text-muted-foreground uppercase">Berita Terpopuler</Text>
            <Pressable onPress={() => onNavigate("berita-acara")}><Text className="text-xs font-semibold text-primary">Lihat Semua</Text></Pressable>
          </View>
          <NewsCarousel items={news.terpopuler} loading={news.loading} onOpenNews={(id) => onNavigate("berita-acara-viewer", { newsId: id })} />
        </View>
      )}
    </DashboardLayout>
  );
}
