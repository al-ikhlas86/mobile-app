import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { pasangAngkaIkon, bersihkanAngkaIkon } from "../services/lencanaIkon";
import { muatLencana } from "../utils/lencana";
import { api } from "../services/api";
import { getLinkedParentAccount } from "../services/authService";

// Badge angka notifikasi (2026-08-31, spt WA/Line) - dipoll tiap 15 detik,
// sama cadence-nya dgn NotificationsContext versi webview. Dipakai utk (1)
// badge di ikon tab Notifikasi (MainTabs.tsx), (2) badge di ikon aplikasi
// sendiri di homescreen HP lewat expo-notifications (Notifications.
// setBadgeCountAsync) - iOS selalu didukung, Android tergantung launcher
// (Samsung/Pixel/dst umumnya sudah, sebagian kecil launcher lama tidak -
// aman diabaikan kalau launcher tidak dukung, bukan error).
const POLL_INTERVAL_MS = 15000;

// Angka ikon aplikasi: lihat services/lencanaIkon.ts (dipasang saat aplikasi DITINGGALKAN, dibersihkan saat semua sudah dibaca).
/**
 * `akademik` (2026-09-24, Poin 3 Fase 2, diminta eksplisit user: "icon
 * angka notifikasi" di menu tugas/materi) - dari `byType` yang backend
 * SUDAH sertakan di respons `/api/notifications/unread-count` (aditif,
 * `count`/total tidak berubah). Digabung ke hook YANG SAMA (bukan hook
 * poll terpisah) supaya tidak dobel panggilan API tiap 15 detik - HANYA 1
 * pemanggil (DashboardLayout.tsx) jadi aman diubah bentuk return-nya.
 * `raport` (2026-10-02): notifikasi `type === "raport"` (nilai diterbitkan, actionScreen "nilai-anak") -
 * lencana kartu "Nilai Anak" orang tua; TERPISAH dari `akademik` (Nilai punya menu sendiri, bukan tab Akademik).
 *
 * Satu orang = satu akun: sesi STAF (guru/pegawai) yang punya akun Orang Tua tertaut (nomor HP sama) ikut menghitung
 * lencana akun Orang Tua itu - `total` = hitungan staf + hitungan orang tua (sama dgn daftar Notifikasi yang
 * digabung). `akademik`/`raport` tetap milik akun SESI AKTIF (di sesi staf = menu mengajar), sedangkan sisi anak
 * dipisah ke `akademikAnak`/`raportAnak` (kartu "Akademik Anak"/"Nilai Anak" di kategori Anak Saya) - agar tugas/nilai
 * anak tidak nyasar ke lencana kartu "Akademik" guru. Di sesi Orang Tua kedua field anak = 0 (tak ada akun tertaut).
 */
export interface UnreadNotificationCount {
  total: number;
  akademik: number;
  raport: number;
  akademikAnak: number;
  raportAnak: number;
}

export function useUnreadNotificationCount(): UnreadNotificationCount {
  const [state, setState] = useState<UnreadNotificationCount>({ total: 0, akademik: 0, raport: 0, akademikAnak: 0, raportAnak: 0 });

  useEffect(() => {
    let cancelled = false;
    let total_terakhir: number | null = null; // null = belum pernah berhasil dimuat: jangan menyentuh panel notifikasi

    async function poll() {
      const res = await api.notificationsUnreadCount();
      // Akun Orang Tua tertaut (bila ada) dihitung terpisah; gagal di sisi anak TIDAK boleh menggagalkan hitungan utama.
      const resAnak = getLinkedParentAccount() ? await api.notificationsUnreadCount(true).catch(() => null) : null;
      if (cancelled) return;
      if (res.success) {
        const anak = resAnak?.success ? resAnak : null;
        const total = res.count + (anak?.count ?? 0);
        setState({
          total,
          akademik: (res.byType?.tugas_baru ?? 0) + (res.byType?.materi_baru ?? 0),
          raport: res.byType?.raport ?? 0,
          akademikAnak: (anak?.byType?.tugas_baru ?? 0) + (anak?.byType?.materi_baru ?? 0),
          raportAnak: anak?.byType?.raport ?? 0,
        });
        total_terakhir = total;
        if (total === 0) void bersihkanAngkaIkon(); // semua sudah dibaca
        void muatLencana(); // angka per menu
      }
    }

    poll();
    const interval = setInterval(poll, POLL_INTERVAL_MS);
    const appStateSub = AppState.addEventListener("change", (keadaan) => {
      if (keadaan === "active") void poll();
      // Ditinggalkan: pasang SEGERA dengan angka terakhir (jangan menunggu jaringan; proses bisa langsung dibekukan sistem).
      else if (keadaan === "background" && total_terakhir !== null) void pasangAngkaIkon(total_terakhir);
    });
    return () => {
      cancelled = true;
      clearInterval(interval);
      appStateSub.remove();
    };
  }, []);

  return state;
}
