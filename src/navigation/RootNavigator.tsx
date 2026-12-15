import React, { useState, useRef, useEffect } from "react";
import { View, Pressable, BackHandler, DeviceEventEmitter, AppState } from "react-native";
import { X } from "lucide-react-native";
import { bukaLayar, resetLencana } from "../utils/lencana";
import { bersihkanAngkaIkon } from "../services/lencanaIkon";
import { NavigationContainer, DefaultTheme, DarkTheme, type NavigationContainerRef } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { MainTabs } from "./MainTabs";
import { LoginScreen } from "../components/screens/LoginScreen";
import { NotifikasiScreen } from "../components/screens/NotifikasiScreen";
import { FaceEnrollmentScreen } from "../components/screens/FaceEnrollmentScreen";
import { PengenalanWajahTabs } from "../components/screens/PengenalanWajahTabs";
import { UbahPasswordScreen } from "../components/screens/UbahPasswordScreen";
import { WaBotConnectionScreen } from "../components/screens/WaBotConnectionScreen";
import { PresensiAdminTU } from "../components/screens/PresensiAdminTU";
import { PersetujuanIzinScreen } from "../components/screens/PersetujuanIzinScreen";
import { PersetujuanIzinGuruScreen } from "../components/screens/PersetujuanIzinGuruScreen";
import { PengaturanLokasiScreen } from "../components/screens/PengaturanLokasiScreen";
import { TitikScanScreen } from "../components/screens/TitikScanScreen";
import { PengaturanJamKeterlambatanScreen } from "../components/screens/PengaturanJamKeterlambatanScreen";
import { RingkasanScreen } from "../components/screens/RingkasanScreen";
import { PerformaCariScreen } from "../components/screens/PerformaCariScreen";
import { RekapitulasiKehadiranScreen } from "../components/screens/RekapitulasiKehadiranScreen";
import { KirimAduanScreen } from "../components/screens/KirimAduanScreen";
import { KirimAduanPegawaiScreen } from "../components/screens/KirimAduanPegawaiScreen";
import { AduanMasukScreen } from "../components/screens/AduanMasukScreen";
import { ManajemenPenggunaScreen } from "../components/screens/ManajemenPenggunaScreen";
import { KapasitasTambahanScreen } from "../components/screens/KapasitasTambahanScreen";
import { RoleHakAksesScreen } from "../components/screens/RoleHakAksesScreen";
import { BuatPengumumanScreen } from "../components/screens/BuatPengumumanScreen";
import { BackupDatabaseScreen } from "../components/screens/BackupDatabaseScreen";
import { SyncStatusScreen } from "../components/screens/SyncStatusScreen";
import { InfrastrukturScreen } from "../components/screens/InfrastrukturScreen";
import { SelengkapnyaScreen } from "../components/screens/SelengkapnyaScreen";
import { PsbOnlineScreen, RekrutmenScreen } from "../components/screens/PsbOnlineScreen";
import { KunciLayananScreen } from "../components/screens/KunciLayananScreen";
import { KeamananScreen } from "../components/screens/KeamananScreen";
import { KomunikasiScreen } from "../components/screens/KomunikasiScreen";
import { ServerHealthScreen } from "../components/screens/ServerHealthScreen";
import { ActivityLogScreen } from "../components/screens/ActivityLogScreen";
import { KeuanganAdmin } from "../components/screens/KeuanganAdmin";
import { DetailPembayaran } from "../components/screens/DetailPembayaran";
import { SeragamScreen } from "../components/screens/SeragamScreen";
import { SlipGajiScreen } from "../components/screens/SlipGajiScreen";
import { NilaiRaportAdminScreen } from "../components/screens/NilaiRaportAdminScreen";
import { NilaiGuruScreen } from "../components/screens/NilaiGuruScreen";
import { NilaiAnakScreen } from "../components/screens/NilaiAnakScreen";
import { BeritaAcaraAdmin } from "../components/screens/BeritaAcaraAdmin";
import { KelolaWebsiteScreen } from "../components/screens/KelolaWebsiteScreen";
import { KartuProfilScreen } from "../components/screens/KartuProfilScreen";
import { StatistikKontenScreen } from "../components/screens/StatistikKontenScreen";
import { BlokiranKomentarScreen } from "../components/screens/BlokiranKomentarScreen";
import { BeritaAcaraViewer } from "../components/screens/BeritaAcaraViewer";
// Poin 3 Fase 2 (2026-09-24) - JadwalPelajaranScreen TETAP dipakai APA
// ADANYA, tapi TIDAK LAGI diimpor langsung di sini - sekarang dikonsumsi
// dari DALAM AkademikGuruScreen/AkademikSiswaScreen sbg tab pertama (lihat
// file itu), bukan lagi rute layar penuh sendiri di sini. BuatTugasScreen/
// TugasAnakScreen LAMA (tugas+materi tercampur) DIHAPUS - digantikan
// AkademikGuruScreen (guru) / AkademikSiswaScreen (siswa/ortu).
import { KalenderKegiatanScreen } from "../components/screens/KalenderKegiatanScreen";
import { AkademikGuruScreen } from "../components/screens/AkademikGuruScreen";
import { AkademikSiswaScreen } from "../components/screens/AkademikSiswaScreen";
import { PresensiAnak } from "../components/screens/PresensiAnak";
import { JadwalKerjaScreen } from "../components/screens/JadwalKerjaScreen";
import { CariSiswaGuruScreen } from "../components/screens/CariSiswaGuruScreen";
import { PlaceholderScreen } from "../components/screens/PlaceholderScreen";
import { getActiveSession, getActiveToken, getRealActiveSession, getSavedAccounts, saringAkunGanda, idAkunSeorang, GANTI_AKUN_EVENT, useSessionRefreshTick, switchAccount, removeAccount, updateAccountAvatar, logout as authLogout, type ActiveSession, type SavedAccount, type RoleName } from "../services/authService";
import { fetchDemoRoles, startDemoSession, exitDemoMode, isDemoActive, getActiveDemoAccount, type DemoRoleOption } from "../services/demoService";
import { useTheme } from "../context/ThemeContext";
import { AccountSwitcherProvider } from "../context/AccountSwitcherContext";
import { AccountSwitcher } from "../components/AccountSwitcher";
import { DemoModeSwitcher } from "../components/DemoModeSwitcher";
import { DemoModeBanner } from "../components/DemoModeBanner";
import { GantiTahunAjaranSwitcher } from "../components/GantiTahunAjaranSwitcher";
import { getViewingYear, setViewingYear, resetViewingYear, useViewingYearTick, type TahunAjaranOption } from "../services/viewingYearService";
import { api, refreshSessionFromServer, SESSION_EXPIRED_EVENT } from "../services/api";
import { initPushNotifications } from "../services/pushNotifications";
import { resolveNavScreen, layarMilikStaf } from "../utils/navAlias";
import { tangkapAnakDariParams } from "../services/anakTerpilihService";
import { tataLayarTumpuk } from "../components/ui/tataKotak";

const Stack = createNativeStackNavigator();

// Nama layar yang SEBENARNYA hidup DI DALAM MainTabs (bottom tabs), bukan
// Stack.Screen langsung di sini. React Navigation TIDAK otomatis "menyelam"
// ke navigator bersarang cuma dari nama polos (`navigate("presensi")`) kalau
// dipanggil dari LUAR tab itu sendiri - harus eksplisit
// `navigate("main", { screen: "presensi" })`. SEBELUMNYA semua tombol menu
// dashboard (Presensi/Profil/Berita Acara/dst) diam-diam GAGAL total
// (`navigate("presensi")` polos), cuma ketahuan dari log Metro
// ("NAVIGATE ... was not handled by any navigator") - laporan user
// sebelumnya sempat dikira sudah beres krn dites lewat pembacaan kode, BUKAN
// lewat klik sungguhan di HP.
// "notifikasi" SENGAJA tidak di sini lagi (2026-09-21) - bukan tab bottom
// nav lagi (dihapus dari MainTabs, akses lewat bel di header Beranda /
// tap notifikasi push saja), sekarang Stack.Screen level-atas biasa spt
// "ubah-password" dkk.
const TAB_SCREENS = new Set(["dashboard", "berita-acara", "scan", "presensi", "profil"]);

function navigateTo(navigation: { navigate: (name: string, params?: unknown) => void } | null | undefined, screen: string, params?: Record<string, unknown>) {
  if (!navigation) return;
  tangkapAnakDariParams(params); // notifikasi/menu untuk anak ke-2 membuka layar untuk anak ke-2, bukan anak pertama
  if (TAB_SCREENS.has(screen)) {
    navigation.navigate("main", { screen, params });
  } else {
    navigation.navigate(screen, params);
  }
}

export function RootNavigator() {
  const { isDark } = useTheme();
  const [session, setSession] = useState<ActiveSession | null>(() => getActiveSession());
  const [savedAccounts, setSavedAccounts] = useState<SavedAccount[]>(() => getSavedAccounts());
  // true setelah server membalas 401 utk token sesi aktif (kedaluwarsa/dicabut) - LoginScreen menampilkan pesannya.
  const [sessionExpired, setSessionExpired] = useState(false);
  const [showSwitcher, setShowSwitcher] = useState(false);
  const [showAddAccount, setShowAddAccount] = useState(false);
  const navigationRef = useRef<NavigationContainerRef<any>>(null);

  // ---- Mode Demo - lihat catatan lengkap di App.tsx webview
  // (authService.ts/demoService.ts) utk desain isolasi total.
  const [showDemoSwitcher, setShowDemoSwitcher] = useState(false);
  const [demoActive, setDemoActive] = useState(() => isDemoActive());
  const [demoRoles, setDemoRoles] = useState<DemoRoleOption[]>([]);
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);
  const canUseDemoMode = getRealActiveSession()?.role === "Admin IT" || demoActive;

  // ---- Ganti Tahun Ajaran (2026-09-04, Fase 4) - lihat catatan lengkap di
  // versi webview App.tsx soal desain (header X-Viewing-Tahun-Ajaran,
  // refresh sesi otomatis setelah pilih tahun). useViewingYearTick() bikin
  // komponen ini re-render begitu viewingYearService berubah dari mana pun
  // (pola sama useSessionRefreshTick di authService.ts).
  useViewingYearTick();
  const viewingYear = getViewingYear();
  const [showTahunAjaranSwitcher, setShowTahunAjaranSwitcher] = useState(false);
  const [tahunAjaranOptions, setTahunAjaranOptions] = useState<TahunAjaranOption[]>([]);
  const [tahunAjaranLoading, setTahunAjaranLoading] = useState(false);
  const [tahunAjaranError, setTahunAjaranError] = useState<string | null>(null);

  const handleLoadTahunAjaranPilihan = async () => {
    if (tahunAjaranOptions.length > 0) return;
    const res = await api.tahunAjaranPilihan();
    if (res.success) setTahunAjaranOptions(res.data);
  };

  // Setelah pilih tahun: setViewingYear() menulis state in-memory (dibaca
  // authedFetch/api.ts, akan ikut terpasang di header X-Viewing-Tahun-Ajaran
  // pada request BERIKUTNYA), lalu refreshSessionFromServer() SEGERA
  // dipanggil ulang (bukan tunggu siklus foreground berikutnya) - GET
  // /api/auth/me sekarang membawa header itu, hasilnya disimpan lewat
  // refreshActiveSessionCapabilities() yang SUDAH ADA, memicu re-render
  // GuruDashboard dkk via useSessionRefreshTick TANPA perubahan apa pun di
  // dashboard itu sendiri.
  const handlePickTahunAjaran = async (year: TahunAjaranOption | null) => {
    setTahunAjaranLoading(true);
    setTahunAjaranError(null);
    setViewingYear(year);
    await refreshSessionFromServer();
    setTahunAjaranLoading(false);
    setShowTahunAjaranSwitcher(false);
  };

  const handleLoadDemoRoles = async () => {
    if (demoRoles.length > 0) return;
    const token = getActiveToken();
    if (!token) return;
    setDemoError(null);
    try {
      const roles = await fetchDemoRoles(token);
      setDemoRoles(roles);
      if (roles.length === 0) setDemoError("Daftar role Mode Demo tidak dapat dimuat. Coba lagi.");
    } catch {
      setDemoError("Tidak dapat memuat daftar role Mode Demo. Cek koneksi internet Anda.");
    }
  };

  const handlePickDemoRole = async (roleValue: string) => {
    setDemoLoading(true);
    setDemoError(null);
    const token = getActiveToken();
    const result = await startDemoSession(roleValue, token ?? "");
    setDemoLoading(false);
    if (!result.success) {
      setDemoError(result.message);
      return;
    }
    resetViewingYear(); // tahun yang dilihat milik identitas lama (unit lain) - jangan terbawa ke sesi demo
    setDemoActive(true);
    setShowDemoSwitcher(false);
    const s = getActiveSession();
    if (s) applySession(s);
  };

  const handleExitDemo = async () => {
    await exitDemoMode();
    resetViewingYear();
    setDemoActive(false);
    setShowDemoSwitcher(false);
    const s = getActiveSession();
    if (s) applySession(s);
    else setSession(null);
  };

  // Tombol kembali fisik Android SEBELUMNYA langsung nutup app krn tidak ada
  // yang pernah mendengarkan event ini sama sekali - default handling
  // react-navigation ternyata TIDAK otomatis aktif di setup Stack+Tab
  // bersarang ini. Dipasang eksplisit: kalau navigator (stack ATAU riwayat
  // tab) masih bisa mundur, mundur 1 langkah & konsumsi event (return true);
  // kalau sudah di halaman paling awal, biarkan Android proses default-nya
  // (keluar app) dgn return false. Overlay "Ganti Akun"/"Tambah Akun"
  // SEKARANG bukan <Modal> lagi (lihat catatan di AccountSwitcher.tsx),
  // jadi tombol kembali fisik TIDAK otomatis menutupnya lagi spt sblmnya -
  // dicek DULUAN di sini sebelum navigasi stack biasa.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (showDemoSwitcher) {
        setShowDemoSwitcher(false);
        return true;
      }
      if (showAddAccount) {
        setShowAddAccount(false);
        return true;
      }
      if (showTahunAjaranSwitcher) {
        setShowTahunAjaranSwitcher(false);
        return true;
      }
      if (showSwitcher) {
        setShowSwitcher(false);
        return true;
      }
      if (navigationRef.current?.canGoBack()) {
        navigationRef.current.goBack();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [showSwitcher, showAddAccount, showTahunAjaranSwitcher, showDemoSwitcher]);

  const applySession = (s: ActiveSession) => {
    setSession(s);
    setSavedAccounts(getSavedAccounts());
  };

  // Sesi disegarkan dari server (refreshSessionFromServer -> notifySessionListeners): state `session` di sini
  // adalah SALINAN, jadi tanpa ini role/isWaliKelas yang diteruskan ke MainTabs/rute tetap basi. Dibaca ulang dari
  // sumbernya (getActiveSession, sadar-demo). Tick 0 = render awal, dilewati.
  const sessionTick = useSessionRefreshTick();
  useEffect(() => {
    if (sessionTick === 0) return;
    const s = getActiveSession();
    if (s) setSession(s);
  }, [sessionTick]);

  // Mode Demo hilang (token demo 8 jam kedaluwarsa / dibersihkan) padahal demoActive masih true -> keluar dari mode
  // demo & kembali ke sesi asli. Dicek tiap app kembali aktif + berkala selagi demo menyala.
  useEffect(() => {
    if (!demoActive) return;
    const cek = () => {
      if (getActiveDemoAccount()) return;
      resetViewingYear();
      setDemoActive(false);
      setShowDemoSwitcher(false);
      setSession(getActiveSession());
    };
    const timer = setInterval(cek, 30000);
    const sub = AppState.addEventListener("change", (state) => { if (state === "active") cek(); });
    return () => { clearInterval(timer); sub.remove(); };
  }, [demoActive]);

  // api.ts (authedFetch/authedUpload) memancarkan event ini begitu server membalas 401 utk token yang SEDANG aktif
  // (sudah memanggil logout() sebelumnya). 401 token akun Orang Tua tertaut TIDAK sampai sini - api.ts hanya emit
  // bila getActiveToken()===token, jadi sesi staf tidak ikut ter-logout (desain). Bila yang 401 token DEMO, logout()
  // hanya keluar dari demo -> kembali ke sesi asli tanpa pesan; selain itu kembali ke Login dengan pesan.
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(SESSION_EXPIRED_EVENT, () => {
      const demoMasihAda = isDemoActive();
      if (!demoMasihAda) resetViewingYear();
      setDemoActive(demoMasihAda);
      setShowDemoSwitcher(false);
      setShowSwitcher(false);
      setShowAddAccount(false);
      setShowTahunAjaranSwitcher(false);
      const s = getActiveSession();
      if (s) {
        setSession(s);
        setSavedAccounts(getSavedAccounts());
      } else {
        setSession(null);
        setSessionExpired(true);
      }
    });
    return () => sub.remove();
  }, []);

  const handleSwitchAccount = async (accountId: string) => {
    resetViewingYear(); // Fase 4 - "reset ke tahun aktif tiap login" berlaku juga tiap ganti akun.
    const s = await switchAccount(accountId);
    if (s) applySession(s);
    setShowSwitcher(false);
    // Bug NYATA ditemukan 2026-09-05 (laporan user): switchAccount() cuma baca
    // SavedAccount yang di-cache lokal (bisa BASI - capability akun itu bisa
    // sudah dicabut/berubah sejak terakhir kali akun itu sendiri aktif &
    // refresh). Refresh SEGERA dari server (bukan tunggu siklus foreground
    // berikutnya) supaya menu yang sudah tidak berhak langsung hilang, bukan
    // baru hilang setelah force-close+buka lagi. HARUS setelah applySession
    // (switchAccount sudah set token akun BARU, refreshSessionFromServer
    // pakai token itu).
    await refreshSessionFromServer();
  };

  // Tombol "Tampilan Orang Tua" (kategori Anak Saya di beranda guru/pegawai) memancarkan event ini - pindah ke akun
  // Orang Tua tertaut tanpa membuka Ganti Akun. Kembali ke akun staf lewat Ganti Akun (entri staf tampil saat akun
  // orang tua aktif). handleSwitchAccount hanya memakai setter state & fungsi modul, jadi listener cukup dipasang 1x.
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(GANTI_AKUN_EVENT, (id?: string) => { if (id) void handleSwitchAccount(id); });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAddAccount = () => {
    setShowSwitcher(false);
    setShowAddAccount(true);
  };

  // Lepas token push akun yang dikeluarkan (fire-and-forget; token dibaca SEBELUM akun dihapus dari daftar tersimpan).
  const lepasPush = (id: string) => {
    const tokenAkun = getSavedAccounts().find((a) => a.id === id)?.token;
    if (tokenAkun) void api.lepasFcmToken(tokenAkun);
  };

  const handleRemoveLinkedAccount = async (accountId: string) => {
    // Satu orang = satu akun: hapus SEMUA akun milik orang yang sama (lihat handleLogout).
    for (const id of idAkunSeorang(accountId)) { lepasPush(id); await removeAccount(id); }
    setSavedAccounts(getSavedAccounts());
  };

  const handleAddAccountLogin = (_role: RoleName, _fullName: string, _avatarInitials: string, _accountId: string) => {
    resetViewingYear(); // Fase 4 - akun baru ditambahkan = mulai dari tahun aktif.
    const s = getActiveSession();
    if (s) applySession(s);
    setShowAddAccount(false);
  };

  const handleLogin = (role: RoleName, fullName: string, avatarInitials: string, accountId: string) => {
    resetViewingYear(); // Fase 4 - "reset ke tahun aktif tiap login".
    setSessionExpired(false);
    const s = getActiveSession();
    if (s) applySession(s);
  };

  const handleAvatarChanged = async (url: string | null) => {
    if (!session) return;
    await updateAccountAvatar(session.accountId, url);
    setSession(getActiveSession());
    // SEBELUMNYA hilang di sini (ADA di versi webview, App.tsx) - tanpa ini,
    // foto akun SENDIRI di daftar "Ganti Akun" tetap basi setelah ganti
    // foto profil, krn AccountSwitcher baca dari state `savedAccounts` yg
    // cuma di-refresh oleh aksi LAIN (switch/hapus akun), bukan oleh ganti
    // foto itu sendiri.
    setSavedAccounts(getSavedAccounts());
  };

  const handleLogout = async () => {
    if (!session) return;
    resetViewingYear(); // Fase 4 - akun baru (walau otomatis gaya Instagram) = mulai dari tahun aktif.
    // Satu orang = satu akun: keluar dari akun staf juga mengeluarkan akun Orang Tua tertaut (nomor sama), kalau tidak
    // pengguna malah "jatuh" ke akun Orang Tua-nya setelah menekan Keluar.
    for (const id of idAkunSeorang(session.accountId)) { lepasPush(id); await removeAccount(id); }
    const remaining = getSavedAccounts();
    setSavedAccounts(remaining);
    // Akun tujuan berikutnya: lewati akun Orang Tua tersembunyi milik orang lain yang punya akun staf (lihat saringAkunGanda).
    const berikut = saringAkunGanda(remaining, "")[0] ?? remaining[0];
    if (berikut) {
      const s = await switchAccount(berikut.id);
      if (s) { applySession(s); return; }
    }
    setSession(null);
  };

  React.useEffect(() => {
    if (!session) return;
    // Deep-link tap notifikasi - SEBELUMNYA no-op (belum disambungkan sama
    // sekali), sekarang navigasi sungguhan lewat navigationRef (bisa
    // dipanggil dari mana saja, tidak terikat screen yg sedang fokus -
    // pas utk notifikasi yg bisa di-tap dari kondisi app apa saja).
    //
    // Cleanup WAJIB (2026-09-02): effect ini jalan ULANG tiap ganti akun,
    // dan tanpa melepas listener lama, listener onMessage menumpuk -> 1 push
    // dari server tampil berkali-kali di HP (user melaporkan 4 notifikasi
    // identik utk 1x presensi). initPushNotifications() async, jadi fungsi
    // pembersihnya baru ada setelah promise selesai - disimpan di variabel &
    // ditandai "cancelled" kalau effect keburu dibersihkan duluan.
    let cancelled = false;
    let disposePush: (() => void) | null = null;
    initPushNotifications((screen, params) => {
      const aktif = getActiveSession();
      if (aktif?.role === "Orang Tua" && !isDemoActive() && layarMilikStaf(screen)) {
        // Push milik akun staf tertaut sementara Tampilan Orang Tua aktif: pindah ke akun staf (satu orang), buang tumpukan
        // layar akun Orang Tua, baru buka layar tujuan - bukan membuka layar staf dengan token Orang Tua.
        const staf = getSavedAccounts().find((a) => a.username === aktif.username && a.role !== "Orang Tua");
        if (staf) {
          void (async () => {
            (navigationRef.current as any)?.resetRoot({ index: 0, routes: [{ name: "main" }] });
            await handleSwitchAccount(staf.id);
            navigateTo(navigationRef.current as any, resolveNavScreen(screen, getActiveSession()?.role), params);
          })();
          return;
        }
      }
      navigateTo(navigationRef.current as any, resolveNavScreen(screen, aktif?.role), params);
    }).then((dispose) => {
      if (cancelled) dispose();
      else disposePush = dispose;
    });
    return () => {
      cancelled = true;
      disposePush?.();
      resetLencana(); // ganti akun/keluar: angka akun lama tidak terbawa
      void bersihkanAngkaIkon();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.accountId]);

  const navTheme = {
    ...(isDark ? DarkTheme : DefaultTheme),
    colors: {
      ...(isDark ? DarkTheme.colors : DefaultTheme.colors),
      background: isDark ? "#09090B" : "#E6E9E2",
      card: isDark ? "#212127" : "#FFFFFF",
      primary: isDark ? "#D0AF68" : "#356447",
      text: isDark ? "#F1F1F2" : "#17201B",
      border: isDark ? "rgba(255,255,255,0.18)" : "rgba(33,57,41,0.22)",
    },
  };

  return (
    <AccountSwitcherProvider visible={showSwitcher} onOpen={() => setShowSwitcher(true)} onClose={() => setShowSwitcher(false)}>
    {demoActive && session && <DemoModeBanner roleLabel={session.role} onExit={handleExitDemo} />}
    <NavigationContainer
      ref={navigationRef}
      theme={navTheme}
      // Membuka sebuah menu menandai notifikasi menu itu terbaca (lencana turun); lihat utils/lencana.ts.
      onStateChange={() => { const n = navigationRef.current?.getCurrentRoute()?.name; if (n) void bukaLayar(n); }}
    >
      {/* animation:"none" - default native-stack Android SEKARANG pakai
          transisi "zoom"/scale (Android 14+ predictive-back style) yg
          sempat nutupin/numpuk tombol navigasi HP paling bawah selagi
          animasinya jalan (laporan user). Dimatikan spy pindah layar
          langsung (spt Dashboard/dst yg pindah TAB, bukan STACK, memang
          tidak pernah py animasi ini dari awal). */}
      {/* freezeOnBlur: layar di bawah yang sedang ditutup layar lain (mis. seluruh MainTabs saat Kalender dibuka) tidak ikut di-render ulang
          sampai kembali terlihat - mengurangi beban render di HP lama. Tetap ter-mount, state aman. */}
      <Stack.Navigator screenOptions={{ headerShown: false, animation: "none", freezeOnBlur: true }} screenLayout={tataLayarTumpuk}>
        {!session ? (
          <Stack.Screen name="login">
            {() => <LoginScreen onLogin={handleLogin} notice={sessionExpired ? "Sesi Anda berakhir - silakan masuk kembali." : undefined} />}
          </Stack.Screen>
        ) : (
          <>
            <Stack.Screen name="main">
              {({ navigation }) => (
                // key={session.accountId} - SAMA PERSIS pola yg SUDAH dipakai
                // webview (App.tsx, `key={accountId}` di NotificationsProvider)
                // utk bug yg IDENTIK: ProfilScreen (dan layar tab lain) adalah
                // layar PERSISTEN (tidak pernah unmount pas pindah tab, lihat
                // catatan TAB_ROOT_SCREENS/screenOptions MainTabs) - state
                // lokalnya (avatarUrl/phone/email/notifPrefs di ProfilScreen,
                // diisi via useEffect([]) yg cuma jalan SEKALI saat mount
                // pertama) TIDAK PERNAH ke-refresh saat ganti akun krn
                // komponennya sendiri tidak pernah remount - nama/role tetap
                // benar (dibaca langsung dari getActiveSession() tiap render,
                // bukan state), tapi avatar/data lain nyangkut punya akun
                // LAMA (laporan user, dgn screenshot). key yg berubah
                // memaksa React unmount+mount ulang SELURUH MainTabs dari nol
                // tiap accountId berbeda - satu fix ini menyembuhkan SEMUA
                // field basi sekaligus (avatar, phone, email, notifPrefs),
                // bukan cuma avatar, dan konsisten dgn mekanisme webview.
                <MainTabs
                  key={session.accountId}
                  role={session.role}
                  onLogout={handleLogout}
                  onAvatarChanged={handleAvatarChanged}
                  onOpenSwitcher={() => setShowSwitcher(true)}
                  onOpenTahunAjaranSwitcher={() => { handleLoadTahunAjaranPilihan(); setShowTahunAjaranSwitcher(true); }}
                  onNavigateStack={(screen, params) => navigateTo(navigation, screen, params)}
                  canUseDemoMode={canUseDemoMode}
                  demoActive={demoActive}
                  onOpenDemoSwitcher={() => { handleLoadDemoRoles(); setShowDemoSwitcher(true); }}
                />
              )}
            </Stack.Screen>
            <Stack.Screen name="notifikasi" options={{ headerShown: true, title: "Notifikasi" }}>
              {({ navigation }) => <NotifikasiScreen onNavigate={(screen, params) => navigateTo(navigation, screen, params)} />}
            </Stack.Screen>
            <Stack.Screen name="pengenalan-wajah" options={{ headerShown: true, title: "Pengenalan Wajah" }}>
              {({ navigation }) => (
                // Wali kelas (2026-09-05, W10) dapat 2 tab (Daftarkan Wajah +
                // Siswa Terdaftar kelasnya) - PengenalanWajahTabs.tsx, BARU.
                // Guru bukan wali kelas/Pegawai/Orang Tua TIDAK BERUBAH sama
                // sekali (FaceEnrollmentScreen langsung, tanpa tab).
                session.isWaliKelas ? (
                  <PengenalanWajahTabs onNavigate={(screen) => navigateTo(navigation, screen)} />
                ) : (
                  <FaceEnrollmentScreen
                    onNavigate={(screen) => navigateTo(navigation, screen)}
                    target={session.role === "Orang Tua" ? "child" : "self"}
                  />
                )
              )}
            </Stack.Screen>
            {/* Pengenalan Wajah ANAK dari beranda guru/pegawai yang juga orang tua murid (kategori Anak Saya). Memakai
                layar yang sama dgn orang tua (FaceEnrollmentScreen target="child"); jalur /api/face/child/ otomatis
                memakai token akun Orang Tua tertaut (JALUR_ORANG_TUA di api.ts). */}
            <Stack.Screen name="pengenalan-wajah-anak" options={{ headerShown: true, title: "Pengenalan Wajah Anak" }}>
              {({ navigation }) => <FaceEnrollmentScreen onNavigate={(screen) => navigateTo(navigation, screen)} target="child" />}
            </Stack.Screen>
            <Stack.Screen name="ubah-password" options={{ headerShown: true, title: "Ubah Kata Sandi" }}>
              {({ navigation }) => <UbahPasswordScreen onNavigate={(screen) => navigateTo(navigation, screen)} />}
            </Stack.Screen>
            <Stack.Screen
              name="koneksi-wa-bot"
              options={{ headerShown: true, title: "Koneksi Bot WhatsApp" }}
              component={WaBotConnectionScreen}
            />
            <Stack.Screen
              name="pengaturan-lokasi"
              options={{ headerShown: true, title: "Pengaturan Lokasi Presensi" }}
              component={PengaturanLokasiScreen}
            />
            <Stack.Screen
              name="titik-scan"
              options={{ headerShown: true, title: "Titik Scan" }}
              component={TitikScanScreen}
            />
            <Stack.Screen
              name="pengaturan-jam-keterlambatan"
              options={{ headerShown: true, title: "Jam Keterlambatan" }}
              component={PengaturanJamKeterlambatanScreen}
            />
            <Stack.Screen name="presensi-admin-tu" options={{ headerShown: true, title: "Rekap Kehadiran" }}>
              {({ navigation }) => <PresensiAdminTU role={session.role} onNavigate={(screen, params) => navigateTo(navigation, screen, params)} />}
            </Stack.Screen>
            <Stack.Screen name="persetujuan-izin" options={{ headerShown: true, title: "Persetujuan Izin" }} component={PersetujuanIzinScreen} />
            <Stack.Screen name="persetujuan-izin-guru" options={{ headerShown: true, title: "Persetujuan Izin" }} component={PersetujuanIzinGuruScreen} />
            <Stack.Screen name="rekapitulasi-kehadiran" options={{ headerShown: true, title: "Rekapitulasi Kehadiran" }}>
              {() => <RekapitulasiKehadiranScreen role={session.role} />}
            </Stack.Screen>
            <Stack.Screen name="ringkasan" options={{ headerShown: true, title: "Ringkasan Presensi" }}>
              {() => <RingkasanScreen role={session.role} />}
            </Stack.Screen>
            <Stack.Screen name="performa-cari" options={{ headerShown: true, title: "Performa Individu" }} component={PerformaCariScreen} />
            <Stack.Screen name="kirim-aduan" options={{ headerShown: true, title: "Kirim Aduan" }} component={KirimAduanScreen} />
            <Stack.Screen name="kirim-aduan-pegawai" options={{ headerShown: true, title: "Kirim Aduan" }} component={KirimAduanPegawaiScreen} />
            <Stack.Screen name="aduan-masuk" options={{ headerShown: true, title: "Aduan Masuk" }} component={AduanMasukScreen} />
            <Stack.Screen name="manajemen-pengguna" options={{ headerShown: true, title: "Manajemen Pengguna" }}>
              {({ navigation }) => <ManajemenPenggunaScreen onNavigate={(screen, params) => navigateTo(navigation, screen, params)} />}
            </Stack.Screen>
            <Stack.Screen name="kapasitas-tambahan" options={{ headerShown: true, title: "Kapasitas Tambahan" }} component={KapasitasTambahanScreen} />
            <Stack.Screen name="role-hak-akses" options={{ headerShown: true, title: "Role & Hak Akses" }} component={RoleHakAksesScreen} />
            <Stack.Screen name="buat-pengumuman" options={{ headerShown: true, title: "Buat Pengumuman" }} component={BuatPengumumanScreen} />
            <Stack.Screen name="backup-database" options={{ headerShown: true, title: "Backup Database" }} component={BackupDatabaseScreen} />
            <Stack.Screen name="status-sinkronisasi" options={{ headerShown: true, title: "Perangkat" }} component={SyncStatusScreen} />
            <Stack.Screen name="infrastruktur" options={{ headerShown: true, title: "Infrastruktur" }} component={InfrastrukturScreen} />
            <Stack.Screen name="selengkapnya" options={{ headerShown: true, title: "Selengkapnya" }} component={SelengkapnyaScreen} />
            <Stack.Screen name="kunci-layanan" options={{ headerShown: true, title: "Kunci Layanan" }} component={KunciLayananScreen} />
            <Stack.Screen name="keamanan" options={{ headerShown: true, title: "Keamanan" }} component={KeamananScreen} />
            <Stack.Screen name="email-kontak" options={{ headerShown: true, title: "Email & Kontak" }} component={KomunikasiScreen} />
            <Stack.Screen name="kondisi-vps" options={{ headerShown: true, title: "Kondisi VPS" }} component={ServerHealthScreen} />
            <Stack.Screen name="log-aktivitas" options={{ headerShown: true, title: "Log Aktivitas" }} component={ActivityLogScreen} />
            <Stack.Screen name="keuangan-admin" options={{ headerShown: true, title: "Keuangan" }} component={KeuanganAdmin} />
            <Stack.Screen name="detail-pembayaran" options={{ headerShown: true, title: "Pembayaran" }} component={DetailPembayaran} />
            <Stack.Screen name="seragam" options={{ headerShown: true, title: "Seragam" }} component={SeragamScreen} />
            <Stack.Screen name="slip-gaji" options={{ headerShown: true, title: "Slip Gaji" }} component={SlipGajiScreen} />
            <Stack.Screen name="nilai-raport" options={{ headerShown: true, title: "Nilai Raport" }} component={NilaiRaportAdminScreen} />
            <Stack.Screen name="nilai-guru" options={{ headerShown: true, title: "Nilai Raport" }} component={NilaiGuruScreen} />
            <Stack.Screen name="nilai-anak" options={{ headerShown: true, title: "Nilai Anak" }} component={NilaiAnakScreen} />
            <Stack.Screen name="statistik-konten" options={{ headerShown: true, title: "Statistik Konten" }}>
              {({ navigation }) => <StatistikKontenScreen onNavigate={(screen, params) => navigateTo(navigation, screen, params)} />}
            </Stack.Screen>
            <Stack.Screen name="blokiran-komentar" options={{ headerShown: true, title: "Pengguna Diblokir" }} component={BlokiranKomentarScreen} />
            <Stack.Screen name="kelola-website" options={{ headerShown: true, title: "Kelola Website" }} component={KelolaWebsiteScreen} />
            <Stack.Screen name="kartu-profil" options={{ headerShown: true, title: "Kartu Profil Website" }} component={KartuProfilScreen} />
            <Stack.Screen name="berita-acara-admin" options={{ headerShown: true, title: "Kelola Berita" }}>
              {({ navigation }) => <BeritaAcaraAdmin role={session.role} onNavigate={(screen, params) => navigateTo(navigation, screen, params)} />}
            </Stack.Screen>
            <Stack.Screen name="berita-acara-viewer" options={{ headerShown: true, title: "Detail Berita" }}>
              {({ navigation, route }) => (
                <BeritaAcaraViewer
                  newsId={(route.params as { newsId?: string } | undefined)?.newsId}
                  sebagaiOrtu={(route.params as { sebagaiOrtu?: boolean } | undefined)?.sebagaiOrtu === true}
                  onNavigate={(screen, params) => navigateTo(navigation, screen, params)}
                />
              )}
            </Stack.Screen>
            <Stack.Screen name="kalender-kegiatan" options={{ headerShown: true, title: "Kalender Kegiatan" }} component={KalenderKegiatanScreen} />
            <Stack.Screen name="akademik" options={{ headerShown: true, title: "Akademik" }}>
              {() => (session.role === "Orang Tua" ? <AkademikSiswaScreen /> : <AkademikGuruScreen />)}
            </Stack.Screen>
            {/* tugas-anak - rute LAMA dipertahankan sbg alias krn
                notifications.action_screen (routes/tugas.js,
                services/pengingatTugas.js) MENYIMPAN string ini di baris
                lama/baru - tap notifikasi tugas/materi (push maupun in-app)
                HARUS tetap resolve ke layar yg benar, tidak boleh mati
                begitu rute lama dihapus dari menu. */}
            <Stack.Screen name="tugas-anak" options={{ headerShown: true, title: "Akademik" }} component={AkademikSiswaScreen} />
            {/* Menu "Anak Saya" di beranda guru/pegawai yang juga orang tua murid (2026-10-02) - layar2 orang tua dipakai dari sesi staf. */}
            <Stack.Screen name="akademik-anak" options={{ headerShown: true, title: "Akademik Anak" }} component={AkademikSiswaScreen} />
            <Stack.Screen name="presensi-anak" options={{ headerShown: true, title: "Kehadiran Anak" }} component={PresensiAnak} />
            <Stack.Screen name="jadwal-kerja" options={{ headerShown: true, title: "Jadwal Kerja" }} component={JadwalKerjaScreen} />
            <Stack.Screen name="cari-siswa-guru" options={{ headerShown: true, title: "Cari Siswa & Guru" }} component={CariSiswaGuruScreen} />
            <Stack.Screen name="psb-online" options={{ headerShown: true, title: "Pendaftaran PSB" }} component={PsbOnlineScreen} />
            <Stack.Screen name="rekrutmen" options={{ headerShown: true, title: "Rekrutmen Pegawai" }} component={RekrutmenScreen} />
            {/* Rute generik utk menu yang GENUINELY belum dibangun (Slip
                Gaji, Keuangan dkk, lihat catatan Projek.md 2026-08-13 & 29) -
                dipanggil dari dashboard via onNavigate("placeholder", {title}),
                sama pola dgn versi webview (App.tsx AppScreen). */}
            <Stack.Screen name="placeholder" options={({ route }) => ({ headerShown: true, title: (route.params as { title?: string } | undefined)?.title ?? "Fitur" })}>
              {({ route }) => (
                <PlaceholderScreen
                  title={(route.params as { title?: string } | undefined)?.title ?? "Fitur"}
                  subtitle="Fitur ini sedang disiapkan dan akan segera tersedia."
                />
              )}
            </Stack.Screen>
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
    {session && !demoActive && (
      <AccountSwitcher
        visible={showSwitcher}
        currentAccountId={session.accountId}
        savedAccounts={savedAccounts}
        onSwitch={handleSwitchAccount}
        onAddAccount={handleAddAccount}
        onRemoveAccount={handleRemoveLinkedAccount}
        onClose={() => setShowSwitcher(false)}
      />
    )}
    {session && (
      <DemoModeSwitcher
        visible={showDemoSwitcher}
        roles={demoRoles}
        activeDemoLabel={demoActive ? session.role : null}
        loading={demoLoading}
        errorMessage={demoError}
        onPick={handlePickDemoRole}
        onExitDemo={handleExitDemo}
        onClose={() => setShowDemoSwitcher(false)}
      />
    )}
    {session && (
      <GantiTahunAjaranSwitcher
        visible={showTahunAjaranSwitcher}
        options={tahunAjaranOptions}
        viewingYear={viewingYear}
        loading={tahunAjaranLoading}
        errorMessage={tahunAjaranError}
        onPick={handlePickTahunAjaran}
        onClose={() => setShowTahunAjaranSwitcher(false)}
      />
    )}
    {/* SENGAJA BUKAN <Modal> lagi - lihat catatan panjang di
        AccountSwitcher.tsx (window Modal Android tidak konsisten mewarisi
        nav bar walau sudah dikasih translucent props). Overlay biasa di
        tree yang sama spy ikut window utama app. */}
    {showAddAccount && (
      <View className="absolute inset-0 bg-card" style={{ zIndex: 50, elevation: 50 }}>
        <Pressable
          onPress={() => setShowAddAccount(false)}
          className="absolute top-14 left-4 z-30 p-2.5 rounded-xl border border-border bg-card/90"
        >
          <X size={18} color={isDark ? "#F1F1F2" : "#17201B"} />
        </Pressable>
        <LoginScreen onLogin={handleAddAccountLogin} notice="Masuk dengan akun lain untuk ditambahkan." />
      </View>
    )}
    </AccountSwitcherProvider>
  );
}
