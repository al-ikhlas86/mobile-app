import React, { useState, useCallback, useLayoutEffect, useRef } from "react";
import { View, Text, FlatList, Pressable, RefreshControl, ActivityIndicator, Alert } from "react-native";
import { Sela8 } from "../ui/Sela";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import { AlertCircle, CheckCircle, FileText, Clock, Bell, Heart, MessageCircle, Reply, Megaphone, X, Trash2 } from "lucide-react-native";
import { api } from "../../services/api";
import { getLinkedParentAccount, getActiveSession } from "../../services/authService";
import { resolveNavScreen, tujuanNotifikasi } from "../../utils/navAlias";
import { useThemeColors } from "../../context/ThemeContext";
import { PanelGeser, TabRata } from "../ui/PanelGeser";
import { segar, tandaiAsal, ubahSimpanan } from "../../services/simpananData";

export interface NotifItem {
  id: number; type: string; title: string; message: string; is_read: 0 | 1;
  action_screen: string | null; action_params: Record<string, unknown> | null; created_at: string;
  // "anak" = notifikasi milik akun Orang Tua tertaut (guru/pegawai yang juga orang tua) yang digabung ke daftar ini.
  sumber?: "anak";
}

const TYPE_ICON: Record<string, React.ReactNode> = {
  payment: <AlertCircle size={20} color="#ef4444" />,
  attendance: <Clock size={20} color="#f59e0b" />,
  announcement: <Bell size={20} color="#a855f7" />,
  berita_acara: <FileText size={20} color="#059669" />,
  berita_like: <Heart size={20} color="#ec4899" fill="#ec4899" />,
  berita_comment: <MessageCircle size={20} color="#059669" />,
  berita_reply: <Reply size={20} color="#6366f1" />,
  pengumuman: <Megaphone size={20} color="#f97316" />,
  system: <CheckCircle size={20} color="#22c55e" />,
};
const TYPE_BG: Record<string, string> = {
  payment: "bg-red-50 dark:bg-red-900/10", attendance: "bg-amber-50 dark:bg-amber-900/10", announcement: "bg-purple-50 dark:bg-purple-900/10", berita_acara: "bg-emerald-50 dark:bg-emerald-900/10",
  berita_like: "bg-pink-50 dark:bg-pink-900/10", berita_comment: "bg-emerald-50 dark:bg-emerald-900/10", berita_reply: "bg-indigo-50 dark:bg-indigo-900/10", pengumuman: "bg-orange-50 dark:bg-orange-900/10", system: "bg-green-50 dark:bg-green-900/10",
};

const TIMEAGO_MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

// 2026-09-14: BUG NYATA dilaporkan user - dulu "N hari lalu" dipakai
// SELAMANYA (tidak pernah pindah ke tanggal sama sekali). Sekarang begitu
// lewat 24 jam, LANGSUNG tampil tanggal pasti - lebih jelas drpd "N hari
// lalu" yang maknanya cepat ambigu begitu N makin besar.
function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "Baru saja";
  if (mins < 60) return `${mins} menit lalu`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} jam lalu`;
  const d = new Date(iso);
  return `${d.getDate()} ${TIMEAGO_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function NotifikasiScreen({ onNavigate }: { onNavigate: (screen: string, params?: Record<string, unknown>) => void }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [items, setItems] = useState<NotifItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<"pemberitahuan" | "pengumuman">("pemberitahuan");
  const [openLetter, setOpenLetter] = useState<NotifItem | null>(null);

  const load = useCallback(async () => {
    await segar("notifikasi", async () => {
      const res = await api.notifications();
      if (!res.success) return res;
      // Satu daftar: notifikasi akun Orang Tua tertaut (nomor HP sama) digabung & diberi label. ID notifikasi unik
      // se-tabel, jadi tidak bertabrakan. Gagal mengambil sisi anak TIDAK boleh menggagalkan notifikasi utama.
      let data: NotifItem[] = res.data ?? [];
      if (getLinkedParentAccount()) {
        const resAnak = await api.notifications(true).catch(() => null);
        if (resAnak?.success) {
          const anak = ((resAnak.data ?? []) as NotifItem[]).map((n) => ({ ...n, sumber: "anak" as const }));
          const sudah = new Set(data.map((n) => n.id));
          data = [...data, ...anak.filter((n) => !sudah.has(n.id))].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
        }
      }
      const hasil = { success: true, data };
      tandaiAsal(hasil, "/api/notifications");
      return hasil;
    }, (res: any) => {
      if (res.success) setItems(res.data);
      setLoading(false);
    });
    setRefreshing(false);
  }, []);
  // Pemuatan pertama sebelum layar digambar (tanpa kedipan "memuat"); berikutnya tiap layar difokuskan lagi.
  const sudahFokus = useRef(false);
  useLayoutEffect(() => { load(); }, [load]);
  useFocusEffect(useCallback(() => {
    if (!sudahFokus.current) { sudahFokus.current = true; return; }
    load();
  }, [load]));

  const pemberitahuan = items.filter((n) => n.type !== "pengumuman");
  const pengumuman = items.filter((n) => n.type === "pengumuman");
  const unreadPemberitahuan = pemberitahuan.filter((n) => !n.is_read).length;
  const unreadPengumuman = pengumuman.filter((n) => !n.is_read).length;
  const current = tab === "pemberitahuan" ? pemberitahuan : pengumuman;

  // Menerima item (bukan cuma id) supaya request memakai token akun yang benar: sumber "anak" -> token Orang Tua tertaut.
  const markRead = (item: NotifItem) => {
    setItems((prev) => prev.map((n) => (n.id === item.id ? { ...n, is_read: 1 } : n)));
    api.markNotificationRead(item.id, item.sumber === "anak").catch(() => {});
    ubahSimpanan<{ data: NotifItem[] }>("notifikasi", (s) => ({ ...s, data: s.data.map((n) => (n.id === item.id ? { ...n, is_read: 1 } : n)) }));
  };
  const handleOpen = (item: NotifItem) => {
    if (!item.is_read) markRead(item);
    if (item.type === "pengumuman") { setOpenLetter(item); return; }
    // Notifikasi sisi anak tetap membuka layar ANAK walau sesi aktifnya staf (di sesi staf, "akademik" = menu mengajar).
    const { screen, params } = tujuanNotifikasi(item);
    if (screen) onNavigate(resolveNavScreen(screen, getActiveSession()?.role), params);
  };
  const handleMarkAllRead = () => {
    const unread = current.filter((n) => !n.is_read);
    unread.forEach((n) => markRead(n));
  };

  const deleteOne = (item: NotifItem) => {
    setItems((prev) => prev.filter((n) => n.id !== item.id));
    api.deleteNotification(item.id, item.sumber === "anak").catch(() => {});
  };

  // Per-grup (tab) - "Hapus Semua" di Pengumuman tidak boleh diam-diam ikut
  // menghapus Pemberitahuan, begitu juga sebaliknya (sama pola dgn webview).
  const handleClearGroup = () => {
    if (current.length === 0) return;
    const label = tab === "pemberitahuan" ? "pemberitahuan" : "pengumuman";
    Alert.alert(
      `Hapus semua ${label}?`,
      "Tindakan ini tidak bisa dibatalkan.",
      [
        { text: "Batal", style: "cancel" },
        { text: "Hapus", style: "destructive", onPress: () => current.forEach((n) => deleteOne(n)) },
      ]
    );
  };

  const daftar = (bagian: "pemberitahuan" | "pengumuman") => {
    const grup = items.filter((n) => (n.type === "pengumuman") === (bagian === "pengumuman"));
    return (
      <View className="flex-1">
      {grup.length > 0 && (
        <View className="flex-row justify-end gap-4 mr-4 py-2">
          {grup.some((n) => !n.is_read) && (
            <Pressable onPress={handleMarkAllRead}>
              <Text className="text-sm text-primary font-medium">Tandai semua dibaca</Text>
            </Pressable>
          )}
          <Pressable onPress={handleClearGroup}>
            <Text className="text-sm text-red-500 font-medium">Hapus Semua</Text>
          </Pressable>
        </View>
      )}
      <FlatList
        className="flex-1"
        nestedScrollEnabled
        contentContainerStyle={{ paddingBottom: 32 + insets.bottom }}
        ItemSeparatorComponent={Sela8}
        data={grup}
        keyExtractor={(item) => String(item.id)}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
        ListEmptyComponent={
          <View className="items-center py-16 gap-3">
            <View className="w-16 h-16 rounded-full bg-muted items-center justify-center"><Bell size={24} color={colors.mutedForeground} /></View>
            <Text className="text-sm text-muted-foreground">{bagian === "pemberitahuan" ? "Belum ada pemberitahuan" : "Belum ada pengumuman dari admin"}</Text>
          </View>
        }
        renderItem={({ item }) => (
          <Pressable onPress={() => handleOpen(item)} className={`border-y border-border bg-card p-4 ${!item.is_read ? "border-l-4 border-l-primary" : ""}`}>
            <View className="flex-row items-start gap-3">
              <View className={`w-10 h-10 rounded-md items-center justify-center ${TYPE_BG[item.type] ?? "bg-muted"}`}>
                {TYPE_ICON[item.type] ?? <Bell size={20} color={colors.mutedForeground} />}
              </View>
              <View className="flex-1">
                {/* Chip kecil: notifikasi ini milik akun Orang Tua tertaut (bukan akun staf yang sedang aktif). */}
                {item.sumber === "anak" && (
                  <View className="self-start rounded-md bg-primary/10 px-1.5 py-0.5 mb-1">
                    <Text className="text-[10px] font-semibold text-primary">Orang Tua</Text>
                  </View>
                )}
                <View className="flex-row items-start justify-between gap-2">
                  <Text className={`text-sm flex-1 ${!item.is_read ? "font-bold" : "font-semibold"} text-foreground`}>{item.title}</Text>
                  {!item.is_read && <View className="w-2 h-2 rounded-full bg-primary mt-1.5" />}
                </View>
                <Text numberOfLines={2} className="text-xs text-muted-foreground mt-1">{item.message}</Text>
                <Text className="text-xs text-muted-foreground mt-1.5">{timeAgo(item.created_at)}</Text>
              </View>
              <Pressable onPress={() => deleteOne(item)} hitSlop={8} className="p-1">
                <Trash2 size={16} color={colors.mutedForeground} />
              </Pressable>
            </View>
          </Pressable>
        )}
      />
      </View>
    );
  };

  if (loading) return <View className="flex-1 items-center justify-center bg-background"><ActivityIndicator color={colors.primary} /></View>;

  return (
    <View className="flex-1 bg-background">
      <TabRata
        tab={[{ label: `Pemberitahuan${unreadPemberitahuan > 0 ? ` (${unreadPemberitahuan})` : ""}` }, { label: `Pengumuman${unreadPengumuman > 0 ? ` (${unreadPengumuman})` : ""}` }]}
        aktif={tab === "pemberitahuan" ? 0 : 1}
        onPilih={(i) => setTab(i === 0 ? "pemberitahuan" : "pengumuman")}
      />
      <PanelGeser aktif={tab === "pemberitahuan" ? 0 : 1} onPilih={(i) => setTab(i === 0 ? "pemberitahuan" : "pengumuman")} panel={[daftar("pemberitahuan"), daftar("pengumuman")]} />

      {/* SENGAJA overlay biasa, BUKAN <Modal> - lihat catatan panjang di
          AccountSwitcher.tsx (window Modal Android bikin nav bar HP tidak
          konsisten). */}
      {!!openLetter && (
        <View className="absolute inset-0" style={{ zIndex: 50, elevation: 50 }}>
          <Pressable className="flex-1 bg-black/50 items-center justify-center p-6" onPress={() => setOpenLetter(null)}>
          <Pressable className="bg-card rounded-md p-5 w-full" onPress={(e) => e.stopPropagation()}>
            <View className="flex-row items-center justify-between mb-3">
              <View className="flex-row items-center gap-2 flex-1">
                <View className="w-9 h-9 rounded-md bg-orange-50 dark:bg-orange-900/10 items-center justify-center"><Megaphone size={18} color="#f97316" /></View>
                <Text className="text-base font-bold text-foreground flex-1">{openLetter?.title}</Text>
              </View>
              <Pressable onPress={() => setOpenLetter(null)}><X size={18} color={colors.mutedForeground} /></Pressable>
            </View>
            <Text className="text-xs text-muted-foreground mb-3">{openLetter ? timeAgo(openLetter.created_at) : ""}</Text>
            <Text className="text-sm text-foreground">{openLetter?.message}</Text>
          </Pressable>
        </Pressable>
        </View>
      )}
    </View>
  );
}
