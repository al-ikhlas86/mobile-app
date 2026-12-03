// Angka pada IKON aplikasi di layar utama HP (2026-12-03). Di Android angka/titik ikon mengikuti notifikasi yang ADA di panel; setBadgeCountAsync sendiri
// diabaikan banyak launcher, dan sebagian launcher menghapus angka begitu aplikasi dibuka. Maka saat aplikasi ditinggalkan dan masih ada yang belum dibaca,
// dipasang SATU notifikasi ringkasan (kanal senyap) yang membawa jumlahnya - seperti WhatsApp: angka tetap ada sampai benar-benar dibaca.
// Notifikasi satuan lama dibersihkan lebih dulu supaya launcher tidak menjumlahkan dobel.
import { Platform } from "react-native";
import * as Notifications from "expo-notifications";

const ID = "ringkasan-belum-dibaca";
const KANAL = "ringkasan";

export async function pasangAngkaIkon(total: number): Promise<void> {
  try {
    await Notifications.setBadgeCountAsync(total);
    if (Platform.OS !== "android") return;
    await Notifications.setNotificationChannelAsync(KANAL, {
      name: "Ringkasan belum dibaca",
      importance: Notifications.AndroidImportance.LOW, // tanpa bunyi/getar, tetap memberi angka pada ikon
      showBadge: true,
    });
    await Notifications.dismissAllNotificationsAsync();
    if (total <= 0) return;
    await Notifications.scheduleNotificationAsync({
      identifier: ID,
      content: {
        title: `${total} pemberitahuan belum dibaca`,
        body: "Ketuk untuk membuka daftar pemberitahuan.",
        badge: total,
        data: { actionScreen: "notifikasi", ringkasan: "1" },
      },
      trigger: { channelId: KANAL },
    });
  } catch {
    /* tanpa izin notifikasi / perangkat tidak mendukung: abaikan */
  }
}

/** Semua sudah dibaca (atau keluar akun): bersihkan panel dan angka ikon. */
export async function bersihkanAngkaIkon(): Promise<void> {
  try {
    await Notifications.setBadgeCountAsync(0);
    await Notifications.dismissAllNotificationsAsync();
  } catch { /* abaikan */ }
}
