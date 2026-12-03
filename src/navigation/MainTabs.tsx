import React from "react";
import { useLencana, lencanaLabel } from "../utils/lencana";
import { Pressable, View, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { Home, FileText, Clock, User, Sun, Moon } from "lucide-react-native";
import { useTheme } from "../context/ThemeContext";
import { DashboardScreen } from "../components/screens/DashboardScreen";
import { BeritaAcaraScreen } from "../components/screens/BeritaAcaraScreen";
import { PresensiScreen } from "../components/screens/PresensiScreen";
import { PresensiAnak } from "../components/screens/PresensiAnak";
import { PresensiAdminTU } from "../components/screens/PresensiAdminTU";
import { PlaceholderScreen } from "../components/screens/PlaceholderScreen";
import { ScanScreen } from "../components/screens/ScanScreen";
import { ScanTabBar } from "./ScanTabBar";
import { ProfilScreen } from "../components/screens/ProfilScreen";
import { getActiveSession, type RoleName } from "../services/authService";

// admin_tu_sd/tk & admin_media_sd/tk DIGABUNG jadi generik (2026-09-14,
// Sistem Katalog) - varian SD/TK dibiarkan (legacy) jaga2 sesi lama.
const ADMIN_MEDIA_ROLES: RoleName[] = ["Admin Media", "Admin Media (SD)", "Admin Media (TK & Playground)"];
const ADMIN_TU_ROLES: RoleName[] = ["Admin TU", "Admin TU (SD)", "Admin TU (TK & Playground)"];

// isPureAdminNoPresensi (2026-09-21, BUG NYATA dilaporkan user - akun
// Rachmad Muladi ditambahkan capability admin_tu, jadi TIDAK BISA presensi
// sendiri, tab Presensi langsung lompat ke rekap admin) - port 1:1 dari
// perbaikan webview (App.tsx). SEBELUMNYA kondisi di bawah MENCAMPUR (a)
// akun administratif MURNI tanpa employee_cache_id (literal role Admin
// TU/Admin IT/Keuangan/Supervisor, sama spt Admin Media - memang tidak py
// presensi sendiri) DENGAN (b) capability/flag yang DITEMPEL ke akun
// Guru/Pegawai/Guru Kelas ASLI (admin_tu/keuangan/supervisor capability,
// ATAU isKepalaSekolah - SEMUA "FLAG di atas role dasar", BUKAN role
// administratif terpisah) - orang grup (b) TETAP pegawai asli yang WAJIB
// presensi harian spt biasa. HANYA literal role administratif murni yang
// dianggap "tidak py presensi sendiri" - capability/flag apa pun di atas
// role dasar TIDAK PERNAH menghalangi presensi pribadi lagi.
function isPureAdminNoPresensi(role: RoleName): boolean {
  return ADMIN_TU_ROLES.includes(role) || role === "Admin IT" || role === "Keuangan" || role === "Supervisor";
}

function PresensiTab({ role, onNavigate }: { role: RoleName; onNavigate: (screen: string, params?: Record<string, unknown>) => void }) {
  if (role === "Orang Tua") return <PresensiAnak />;
  if (ADMIN_MEDIA_ROLES.includes(role)) return <PlaceholderScreen title="Akun administratif - gunakan akun utama utk presensi" />;
  if (isPureAdminNoPresensi(role)) return <PresensiAdminTU role={role} onNavigate={onNavigate} />;
  // isKepalaSekolah/capability admin_tu/keuangan/supervisor SEKARANG SEMUA
  // jatuh ke PresensiScreen (presensi pribadi + tombol "Rekap Kehadiran")
  // - bukan lagi langsung PresensiAdminTU. PresensiAdminTU.tsx SENDIRI baca
  // getActiveSession() independen (bukan cuma props `role`), jadi scope
  // admin-wide TETAP benar begitu masuk lewat tombol Rekap Kehadiran.
  const isWaliKelas = getActiveSession()?.isWaliKelas === true;
  return <PresensiScreen role={role} isWaliKelas={isWaliKelas} onNavigate={onNavigate} />;
}

const Tab = createBottomTabNavigator();

// Pill bulat+terangkat di belakang ikon tab aktif - meniru persis
// BottomNav.tsx webview (lingkaran primary + "-translate-y-2" + shadow).
// SEBELUMNYA cuma warna ikon yang berubah (tabBarActiveTintColor polos),
// bedanya nyaris tidak kelihatan sekilas - user lapor "navbar belum ada
// tandanya lagi di menu apa".
function TabIcon({ IconCmp, focused, color, activeColor, isDark }: { IconCmp: React.ComponentType<{ color: string; size: number }>; focused: boolean; color: string; activeColor: string; isDark: boolean }) {
  if (!focused) return <IconCmp color={color} size={22} />;
  return (
    <View
      className="w-9 h-9 rounded-full items-center justify-center"
      style={{ backgroundColor: activeColor, transform: [{ translateY: -8 }], shadowColor: activeColor, shadowOpacity: 0.35, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 4 }}
    >
      {/* activeColor jadi emas (#D0AF68) di dark mode - ikon gelap wajib
          disitu, putih di light mode dimana activeColor hijau (#356447). */}
      <IconCmp color={isDark ? "#1A1710" : "#FFFFFF"} size={20} />
    </View>
  );
}

/** Ikon tab Berita dengan angka berita belum dibaca. */
function IkonBerita(props: { focused: boolean; color: string; activeColor: string; isDark: boolean }) {
  const angka = lencanaLabel("Berita", useLencana()) ?? 0;
  return (
    <View>
      <TabIcon IconCmp={FileText} {...props} />
      {angka > 0 ? (
        <View className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-red-500 items-center justify-center" style={{ zIndex: 2, elevation: 5 }}>
          <Text className="text-white text-[9px] font-bold">{angka > 9 ? "9+" : angka}</Text>
        </View>
      ) : null}
    </View>
  );
}

// Dideklarasikan DI LUAR MainTabs (sebelumnya didefinisikan di dalam): komponen yang dibuat ulang tiap render dianggap tipe baru oleh React,
// sehingga tombol tema di header di-unmount lalu di-mount lagi pada setiap render MainTabs.
function ThemeToggleButton({ isDark, textColor, onPress }: { isDark: boolean; textColor: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} className="mr-4 p-1.5">
      {isDark ? <Sun size={19} color={textColor} /> : <Moon size={19} color={textColor} />}
    </Pressable>
  );
}

interface Props {
  role: RoleName;
  onLogout: () => void;
  onAvatarChanged: (url: string | null) => void;
  onOpenSwitcher: () => void;
  onOpenTahunAjaranSwitcher: () => void;
  onNavigateStack: (screen: string, params?: Record<string, unknown>) => void;
  canUseDemoMode: boolean;
  demoActive: boolean;
  onOpenDemoSwitcher: () => void;
}

// Bottom tabs - persis strukturnya dgn BottomNav.tsx versi webview. Tab
// Notifikasi DIHAPUS dari sini (2026-09-21) - akses tetap ada lewat bel
// di header Beranda (DashboardLayout.tsx) + tap notifikasi push, layar
// "notifikasi" sekarang Stack.Screen biasa (lihat RootNavigator.tsx).
// Header judul (headerShown:true) sengaja DIAKTIFKAN utk tab non-Beranda -
// SEBELUMNYA mati total di semua tab, itu penyebab layar Berita Acara/
// Presensi/Profil kelihatan "kurang turun" (konten mepet ke status bar
// tanpa judul layar spt versi web). Beranda TETAP headerShown: false krn
// py header custom sendiri di dalam DashboardLayout (hero+ikon).
export function MainTabs({ role, onLogout, onAvatarChanged, onOpenSwitcher, onOpenTahunAjaranSwitcher, onNavigateStack, canUseDemoMode, demoActive, onOpenDemoSwitcher }: Props) {
  const { isDark, toggleTheme } = useTheme();
  const insets = useSafeAreaInsets();
  const activeColor = isDark ? "#D0AF68" : "#356447";
  const inactiveColor = isDark ? "#A3A3AA" : "#6E776F";
  const bg = isDark ? "#212127" : "#FFFFFF";
  const border = isDark ? "rgba(255,255,255,0.1)" : "rgba(33,57,41,0.1)";
  const textColor = isDark ? "#F1F1F2" : "#17201B";

  return (
    <Tab.Navigator
      backBehavior="history"
      tabBar={(p) => <ScanTabBar {...p} onOpenSwitcher={onOpenSwitcher} />}
      screenOptions={{
        headerShown: true,
        headerStyle: { backgroundColor: bg },
        headerTitleStyle: { color: textColor, fontSize: 15, fontWeight: "700" },
        headerShadowVisible: false,
        tabBarActiveTintColor: activeColor,
        tabBarInactiveTintColor: inactiveColor,
        // height/paddingBottom WAJIB ikutkan insets.bottom - SEBELUMNYA
        // height fixed (64) tanpa itu, jadi tab bar rendering ketiban
        // tombol navigasi bawaan Android (3-tombol/gesture pill) di device
        // yang py inset besar, krn override height manual menghapus
        // penyesuaian aman-area otomatis bawaan react-navigation.
        tabBarStyle: { backgroundColor: bg, borderTopColor: border, height: 56 + insets.bottom, paddingTop: 8, paddingBottom: insets.bottom },
        headerRight: () => <ThemeToggleButton isDark={isDark} textColor={textColor} onPress={toggleTheme} />,
        // Tab yang tidak sedang dilihat DIBEKUKAN (react-native-screens): tidak ikut di-render ulang tiap ada perubahan state di induk
        // (polling, tema, sesi). Kelima tab tetap ter-mount (state/riwayat chat aman), hanya render-nya ditunda sampai tab dibuka lagi.
        // Terasa terutama di HP lama, karena sebelumnya 5 layar dirender ulang sekaligus untuk setiap perubahan.
        freezeOnBlur: true,
      }}
    >
      <Tab.Screen
        name="dashboard"
        options={{ title: "Beranda", headerShown: false, tabBarIcon: ({ color, focused }) => <TabIcon IconCmp={Home} focused={focused} color={color} activeColor={activeColor} isDark={isDark} /> }}
      >
        {() => <DashboardScreen role={role} onNavigate={onNavigateStack} />}
      </Tab.Screen>
      <Tab.Screen
        name="berita-acara"
        options={{ title: "Berita", tabBarIcon: ({ color, focused }) => <IkonBerita focused={focused} color={color} activeColor={activeColor} isDark={isDark} /> }}
      >
        {() => <BeritaAcaraScreen onNavigate={onNavigateStack} />}
      </Tab.Screen>
      <Tab.Screen
        name="scan"
        options={{ title: "Scan" }}
      >
        {() => <ScanScreen />}
      </Tab.Screen>
      <Tab.Screen
        name="presensi"
        options={{ title: "Presensi", tabBarIcon: ({ color, focused }) => <TabIcon IconCmp={Clock} focused={focused} color={color} activeColor={activeColor} isDark={isDark} /> }}
      >
        {() => <PresensiTab role={role} onNavigate={onNavigateStack} />}
      </Tab.Screen>
      <Tab.Screen
        name="profil"
        options={{
          title: "Profil",
          tabBarIcon: ({ color, focused }) => <TabIcon IconCmp={User} focused={focused} color={color} activeColor={activeColor} isDark={isDark} />,
          // Tekan lama ikon Profil di bottom nav = buka switch akun cepat,
          // gaya Instagram (tap biasa tetap buka layar Profil spt biasa).
          tabBarButton: (props) => <Pressable {...(props as any)} onLongPress={onOpenSwitcher} delayLongPress={350} />,
        }}
      >
        {() => (
          <ProfilScreen
            role={role}
            onLogout={onLogout}
            onNavigate={onNavigateStack}
            onAvatarChanged={onAvatarChanged}
            onOpenSwitcher={onOpenSwitcher}
            onOpenTahunAjaranSwitcher={onOpenTahunAjaranSwitcher}
            canUseDemoMode={canUseDemoMode}
            demoActive={demoActive}
            onOpenDemoSwitcher={onOpenDemoSwitcher}
          />
        )}
      </Tab.Screen>
    </Tab.Navigator>
  );
}
