// ============================================================
// API SERVICE — port native dari src/services/api.ts (webview). Backend
// Node/Express SAMA PERSIS, tidak ada perubahan endpoint sama sekali -
// cuma cara nyimpen sesi & cara broadcast "session expired" yang beda
// (AsyncStorage + DeviceEventEmitter, bukan localStorage + window event).
// ============================================================
import { batalkanSimpanan, tandaiAsal } from "./simpananData";
import { DeviceEventEmitter } from "react-native";
import Constants from "expo-constants";
import { File as BerkasFs } from "expo-file-system";
import {
  saveSession, addLinkedAccount, getSavedAccounts, updateAccountTokens, getActiveToken, getLinkedParentAccount, logout,
  refreshActiveSessionCapabilities, getRealActiveSession,
  type RoleName, type SavedAccount,
} from "./authService";
import { isDemoActive } from "./demoService";
import { getViewingYear } from "./viewingYearService";

export const API_URL: string =
  (Constants.expoConfig?.extra?.apiUrl as string | undefined) ||
  process.env.EXPO_PUBLIC_API_URL ||
  "https://app.yayasanalikhlas86.sch.id/mobile-api";

export const SESSION_EXPIRED_EVENT = "session-expired";

export function resolveAvatarUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  // Ambil dari "/uploads/" dan seterusnya, lepas dari apapun di depannya -
  // SEBELUMNYA cuma buang protokol+host, tidak cukup krn API_URL di sini
  // SENDIRI sudah punya subpath ("/mobile-api") - URL yang sudah tersimpan
  // absolut (AsyncStorage) otomatis bawa subpath itu juga, strip host doang
  // menyisakan "/mobile-api/uploads/..." lalu ditempel API_URL LAGI di
  // depannya = "/mobile-api/mobile-api/uploads/..." (double prefix, 404).
  const match = url.match(/\/uploads\/.*$/);
  const path = match ? match[0] : url;
  return `${API_URL}${path}`;
}

/** Varian kecil dari server (?w=64|128 foto profil, ?w=480|800 foto berita): URL yang sama dengan daftar, jadi sudah ada di cache gambar HP. */
export function resolveGambarKecil(url: string | null | undefined, lebar: 64 | 128 | 480 | 800): string | null {
  const penuh = resolveAvatarUrl(url);
  if (!penuh || !/\/uploads\/(avatars|berita-acara)\/[^?]+$/.test(penuh)) return penuh;
  return `${penuh}?w=${lebar}`;
}

export interface BerandaPreferensi {
  hiddenMenu: string[];
  menuOrder: string[];
  hideBeritaTerbaru: boolean;
  hideBeritaTerpopuler: boolean;
  /** Beranda + folder buatan sendiri (utils/susunanMenu.ts); null = susunan bawaan. */
  susunan?: { beranda: string[]; kategori: { id: string; nama: string; item: string[] }[] } | null;
}

export const ROLE_MAP: Record<string, RoleName> = {
  admin_it: "Admin IT",
  supervisor: "Supervisor",
  // admin_tu_sd/admin_media_sd/admin_tu_tk/admin_media_tk DIGABUNG jadi
  // admin_tu/admin_media generik (2026-09-14, Sistem Katalog) - katalog
  // mana yg dipegang sekarang dari user_capabilities.catalog_id (lihat
  // Holder.capabilities di KapasitasTambahanScreen.tsx), bukan lagi bagian
  // nama role.
  admin_tu: "Admin TU",
  admin_media: "Admin Media",
  admin_website: "Kelola Website" as RoleName,
  admin_rekrutmen: "Pengurus Rekrutmen" as RoleName,
  // kepala_sekolah_sd/tk DIHAPUS 2026-09-04 - bukan role lagi, Kepala
  // Sekolah sekarang FLAG (isKepalaSekolah) - lihat authService.ts.
  // guru_kelas JUGA DIHAPUS (Fase 3, 2026-09-04) - sama alasannya, sekarang
  // FLAG (isWaliKelas) di atas role dasar 'guru'.
  keuangan: "Keuangan",
  orang_tua: "Orang Tua",
  guru: "Guru",
  pegawai: "Pegawai",
};

function initials(fullName: string): string {
  return fullName.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("");
}

interface ServerUser {
  id: number;
  username: string;
  role: string;
  full_name: string;
  avatar_filename?: string | null;
  is_kepala_sekolah?: boolean | number;
  is_ketua_yayasan?: boolean | number;
  capabilities?: string[];
  catalog_roles?: { roleType: string; catalogId: number }[];
  is_wali_kelas?: boolean | number;
  // is_alumni (2026-09-24, Poin 3 Fase 2 - port dari webview api.ts) - GAP
  // ditemukan saat porting layar Akademik: field ini tidak pernah ada di
  // Mobile-App, jadi GuruTugasScreen.tsx/GuruMateriScreen.tsx sebelumnya
  // selalu membaca isAlumni=false. Lihat catatan lengkap di authService.ts.
  is_alumni?: boolean | number;
}

function toSavedAccount(user: ServerUser, token: string): SavedAccount {
  const role = ROLE_MAP[user.role] ?? (user.role as RoleName);
  return {
    id: `USR${user.id}`,
    username: user.username,
    role,
    fullName: user.full_name,
    avatarInitials: initials(user.full_name),
    avatarUrl: user.avatar_filename ? `${API_URL}/uploads/avatars/${user.avatar_filename}` : null,
    token,
    isKepalaSekolah: Number(user.is_kepala_sekolah) === 1,
    isKetuaYayasan: Number(user.is_ketua_yayasan) === 1,
    capabilities: user.capabilities ?? [],
    catalogRoles: user.catalog_roles ?? [],
    isWaliKelas: Number(user.is_wali_kelas) === 1,
    isAlumni: Number(user.is_alumni) === 1,
  };
}

interface LoginResultBody {
  token: string;
  user: ServerUser;
  linkedAccounts?: { token: string; user: ServerUser }[];
}

async function applyLoginResult(body: LoginResultBody): Promise<SavedAccount> {
  const account = toSavedAccount(body.user, body.token);
  await saveSession(account);
  for (const linked of body.linkedAccounts ?? []) {
    await addLinkedAccount(toSavedAccount(linked.user, linked.token));
  }
  return account;
}

export async function apiLogin(
  username: string,
  password: string
): Promise<{ success: boolean; account?: SavedAccount; error?: string; needsPasswordSetup?: boolean }> {
  try {
    const res = await fetch(`${API_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    const body = await res.json();
    if (!res.ok || !body.success) {
      return { success: false, error: body.message ?? "Login gagal.", needsPasswordSetup: body.needsPasswordSetup };
    }
    const account = await applyLoginResult(body);
    return { success: true, account };
  } catch {
    return { success: false, error: "Tidak dapat menghubungi server. Cek koneksi internet Anda." };
  }
}

export async function requestOtp(
  phone: string,
  email?: string
): Promise<{ success: boolean; error?: string; purpose?: "set_password" | "reset_password"; waitSeconds?: number; butuhEmail?: boolean; emailMasked?: string; info?: string }> {
  try {
    const res = await fetch(`${API_URL}/api/auth/request-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(email ? { phone, email } : { phone }),
    });
    const body = await res.json();
    if (!res.ok || !body.success) {
      return { success: false, error: body.message ?? "Gagal mengirim kode OTP.", waitSeconds: body.wait_seconds, butuhEmail: body.butuh_email === true };
    }
    return { success: true, purpose: body.purpose, emailMasked: body.email_masked, info: body.message };
  } catch {
    return { success: false, error: "Tidak dapat menghubungi server. Cek koneksi internet Anda." };
  }
}

export async function checkOtp(phone: string, code: string): Promise<{ success: boolean; error?: string }> {
  try {
    const res = await fetch(`${API_URL}/api/auth/check-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone, code }),
    });
    const body = await res.json();
    if (!res.ok || !body.success) return { success: false, error: body.message ?? "Kode OTP salah." };
    return { success: true };
  } catch {
    return { success: false, error: "Tidak dapat menghubungi server. Cek koneksi internet Anda." };
  }
}

export async function verifyOtp(
  phone: string,
  code: string,
  newPassword: string
): Promise<{ success: boolean; account?: SavedAccount; error?: string }> {
  try {
    const res = await fetch(`${API_URL}/api/auth/verify-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone, code, new_password: newPassword }),
    });
    const body = await res.json();
    if (!res.ok || !body.success) return { success: false, error: body.message ?? "Verifikasi OTP gagal." };
    const account = await applyLoginResult(body);
    return { success: true, account };
  } catch {
    return { success: false, error: "Tidak dapat menghubungi server. Cek koneksi internet Anda." };
  }
}

// Timeout+try/catch (2026-09-05, susulan W4B) - BUG NYATA ditemukan user:
// authedUpload() sudah dikasih timeout (W4B), tapi authedFetch() - dipakai
// HAMPIR SEMUA layar (daftar Berita Acara dkk), jauh lebih sering dipanggil
// drpd upload - TERNYATA masih fetch() polos TANPA batas waktu. Skenario
// persis laporan user: koneksi terputus PAS request sedang jalan, lalu
// koneksi nyambung lagi - promise fetch yang lama itu TIDAK PERNAH
// resolve/reject (OS bisa nahan socket menggantung bermenit-menit), spinner
// loading di layar (mis. Berita Acara) muter SELAMANYA krn kode pemanggil
// (mis. `setLoading(false)` di BeritaAcaraScreen.tsx) tidak pernah
// terpanggil. 15 detik dianggap wajar utk request JSON biasa (jauh lebih
// pendek dari upload 30 detik - respons JSON normal harusnya cepat).
const FETCH_TIMEOUT_MS = 15000;
// Jalur API milik ORANG TUA. Bila sesi aktif adalah STAF (guru/pegawai) yang nomor HP-nya juga punya akun Orang Tua
// tertaut (login 1x menyimpan keduanya), permintaan ke jalur ini otomatis memakai token akun Orang Tua itu - jadi
// guru/pegawai yang juga orang tua murid melihat anak2nya dari DALAM sesi stafnya, tanpa Ganti Akun. Server tetap
// memeriksa hak per anak (parent_students). Jalur lain (presensi diri, jadwal mengajar, dst) tetap memakai token staf.
// Token orang tua kedaluwarsa (401) TIDAK ikut me-logout sesi staf (lihat pengecekan getActiveToken()===token).
const JALUR_ORANG_TUA: RegExp[] = [
  /^\/api\/students\/my-children/,
  /^\/api\/attendance\/my-children/,
  /^\/api\/attendance\/statistik\/anak\//,
  /^\/api\/schedule\/anak\//,
  /^\/api\/raport\/anak\//,
  /^\/api\/tugas\/anak/,
  /^\/api\/tugas\/\d+\/(tandai-selesai|kumpulkan-jawaban|dibuka)/,
  /^\/api\/aduan\/(submit|mine)/,
  /^\/api\/face\/child\//,
  /^\/api\/keuangan-saya\/anak/,
  /^\/api\/seragam\//,
];
function pilihToken(path: string, paksaOrangTua: boolean | string = false): string | null {
  if (typeof paksaOrangTua === "string") return paksaOrangTua; // token akun tertentu (komentar atas nama akun lain)
  if (paksaOrangTua || JALUR_ORANG_TUA.some((r) => r.test(path))) {
    const ortu = getLinkedParentAccount();
    if (ortu) return ortu.token;
  }
  return getActiveToken();
}

// paksaOrangTua = true -> pakai token akun Orang Tua tertaut walau path-nya bukan jalur orang tua (notifikasi sisi anak).
// Sesi tetap login (2026-12-05): perpanjang token SEMUA akun tersimpan (bukan hanya yang aktif, mis. akun Orang Tua tertaut), kecuali Admin IT.
// Memakai fetch langsung: kegagalan di sini tidak boleh me-logout siapa pun.
let perpanjangTerakhir = 0;
export async function perpanjangSesi(): Promise<void> {
  if (Date.now() - perpanjangTerakhir < 6 * 60 * 60 * 1000) return;
  perpanjangTerakhir = Date.now();
  const baru: Record<string, string> = {};
  for (const akun of getSavedAccounts()) {
    if (akun.role === "Admin IT" || !akun.token) continue;
    try {
      const res = await fetch(`${API_URL}/api/auth/me`, { headers: { Authorization: `Bearer ${akun.token}` } });
      const isi = res.ok ? await res.json() : null;
      if (isi?.token_baru) baru[akun.id.replace(/^USR/, "")] = isi.token_baru;
    } catch {
      perpanjangTerakhir = 0; // tidak ada jaringan: coba lagi kesempatan berikutnya
    }
  }
  if (Object.keys(baru).length) await updateAccountTokens(baru);
}

// Kiriman yang tidak mengubah isi layar lain (tandai dibaca, suka, token push, bingkai analisis wajah): simpanan dibiarkan.
const TANPA_BATALKAN = /dibuka|baca|read|push|fcm|preferensi|\/like$|\/report$|analyze/i;

async function authedFetch(path: string, options: RequestInit = {}, timeoutMs: number = FETCH_TIMEOUT_MS, paksaOrangTua: boolean | string = false) {
  const token = pilihToken(path, paksaOrangTua);
  // X-Viewing-Tahun-Ajaran (2026-09-04, Fase 4) - dipasang di SETIAP request
  // HANYA kalau popup "Ganti Tahun Ajaran" sedang aktif memilih tahun BUKAN
  // aktif (getViewingYear() null = default, backend otomatis pakai tahun
  // aktif spt sebelum Fase 4 ada - lihat middleware/auth.js). Sama persis
  // pola webview api.ts.
  // Tahun ajaran dilihat milik akun AKTIF (unit akun itu): jangan ikut terkirim bersama token akun Orang Tua tertaut
  // (unit anak bisa lain - source_id tahun bisa bertabrakan antar-unit sehingga jadwal/nilai anak salah tahun atau kosong).
  const viewingYear = token === getActiveToken() ? getViewingYear() : null;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  const metode = (options.method ?? "GET").toUpperCase();
  // Setelah menyimpan/mengirim sesuatu, data tersimpan yang berkaitan tidak boleh dipakai lagi (sebelum DAN sesudah server menjawab).
  const mengubah = metode !== "GET" && !TANPA_BATALKAN.test(path);
  if (mengubah) batalkanSimpanan(path);
  try {
    const res = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        ...(options.headers || {}),
        Authorization: token ? `Bearer ${token}` : "",
        "Content-Type": "application/json",
        ...(viewingYear ? { "X-Viewing-Tahun-Ajaran": String(viewingYear.id) } : {}),
      },
      signal: controller.signal,
    });
    if (res.status === 401 && token && getActiveToken() === token) {
      await logout();
      DeviceEventEmitter.emit(SESSION_EXPIRED_EVENT);
    }
    const isi = await res.json();
    if (metode === "GET") tandaiAsal(isi, path);
    return isi;
  } catch (err) {
    const timedOut = err instanceof Error && err.name === "AbortError";
    return { success: false, offline: true, message: timedOut ? "Waktu koneksi habis, coba lagi." : "Tidak dapat menghubungi server. Cek koneksi internet Anda." };
  } finally {
    clearTimeout(timeoutId);
    if (mengubah) batalkanSimpanan(path);
  }
}

// Timeout+try/catch (2026-09-05, W4B) - SEBELUMNYA fetch() polos tanpa
// batas waktu SAMA SEKALI - kalau koneksi stall (bukan gagal total, cuma
// lambat), promise ini tidak pernah resolve/reject, spinner upload di UI
// berputar SELAMANYA (laporan user, upload 1.57MB "muter doang"). 30 detik
// dianggap wajar utk 1 foto (server sendiri sudah resize+compress via
// sharp, lihat imageProcessing.js). AbortController didukung fetch RN
// bawaan, TIDAK nambah dependency baru.
const UPLOAD_TIMEOUT_MS = 30000;
async function authedUpload(path: string, formData: FormData, method: string = "POST", paksaOrangTua = false) {
  const token = pilihToken(path, paksaOrangTua);
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), UPLOAD_TIMEOUT_MS);
  const mengubah = method !== "GET" && !TANPA_BATALKAN.test(path);
  if (mengubah) batalkanSimpanan(path);
  try {
    const res = await fetch(`${API_URL}${path}`, {
      method,
      headers: { Authorization: token ? `Bearer ${token}` : "" },
      body: formData,
      signal: controller.signal,
    });
    if (res.status === 401 && token && getActiveToken() === token) {
      await logout();
      DeviceEventEmitter.emit(SESSION_EXPIRED_EVENT);
    }
    return await res.json();
  } catch (err) {
    const timedOut = err instanceof Error && err.name === "AbortError";
    // The technical reason (e.g. "Network request failed" = the file could not be read or the connection dropped
    // mid-upload) is appended so a user report tells us which one it was.
    const rinci = err instanceof Error && err.message ? ` (${err.message.slice(0, 60)})` : "";
    return { success: false, offline: true, message: timedOut ? "Upload gagal (waktu habis), coba lagi." : `Tidak dapat mengirim berkas ke server. Cek koneksi internet Anda atau pilih foto lain.${rinci}` };
  } finally {
    clearTimeout(timeoutId);
    if (mengubah) batalkanSimpanan(path);
  }
}

// Utk upload dari expo-image-picker (uri lokal), bukan File Web API.
// Expo SDK 58: fetch global = expo/fetch (winter). Ia TIDAK mendukung bagian FormData bentuk {uri,name,type}
// ("Unsupported FormDataPart implementation"); ia butuh objek ber-`bytes()`. Jadi isi berkas dibaca lewat
// expo-file-system dan diberikan sebagai bytes. `uri` dipertahankan untuk kompatibilitas.
export function fileFromUri(uri: string, name: string, mimeType: string) {
  return {
    uri, name, type: mimeType,
    bytes: () => new BerkasFs(uri).bytes(),
  } as unknown as Blob;
}

// Refresh sesi dari server (2026-09-04) - PINDAH dari App.tsx (root) ke sini
// supaya bisa dipanggil ULANG dari RootNavigator.tsx juga (popup "Ganti
// Tahun Ajaran" perlu memicu refresh SEGERA setelah pilih tahun, bukan
// nunggu siklus foreground berikutnya) tanpa impor melingkar App.tsx<->
// RootNavigator.tsx. Lihat catatan panjang aslinya (bug capability tidak
// pernah muncul) di authService.ts::refreshActiveSessionCapabilities.
export async function refreshSessionFromServer() {
  perpanjangSesi().catch(() => {});
  if (isDemoActive()) return;
  const sesiAwal = getRealActiveSession();
  if (!sesiAwal) return;
  // Simpan akun yang diminta SEBELUM fetch: kalau pengguna ganti akun saat
  // request jalan, hasil /me milik akun LAMA tidak boleh menimpa sesi akun BARU.
  const accountId = sesiAwal.accountId;
  const res = await authedFetch("/api/auth/me");
  if (!res.success || !res.user) return;
  if (isDemoActive() || getRealActiveSession()?.accountId !== accountId) return;
  await refreshActiveSessionCapabilities({
    role: (ROLE_MAP[res.user.role] ?? res.user.role) as RoleName,
    fullName: res.user.full_name,
    avatarInitials: initials(res.user.full_name),
    avatarUrl: res.user.avatar_url ?? null,
    isKepalaSekolah: Number(res.user.is_kepala_sekolah) === 1,
    isKetuaYayasan: Number(res.user.is_ketua_yayasan) === 1,
    capabilities: res.user.capabilities ?? [],
    catalogRoles: res.user.catalog_roles ?? [],
    isWaliKelas: Number(res.user.is_wali_kelas) === 1,
    isAlumni: Number(res.user.is_alumni) === 1,
  }, accountId);
}

// Lokasi GPS yang menyertai scan (tiga lapis anti-curang diputuskan server).
export interface ScanLokasi { lat: number; lng: number; accuracy?: number; location_timestamp?: number; is_mocked?: boolean }

/** Parameter pendaftaran wajah cincin arah (lihat backend faceService.saringParamCincin). */
export interface ParamCincin { cermin_foto: boolean; ref_yaw: number; ref_pitch: number; terakhir: boolean }

export const api = {
  me: () => authedFetch("/api/auth/me"),
  // Scan universal (2026-11-27): tombol Scan di bottom bar. QR titik (KLS/CHK) + Mode Wajah Siswa (guru); admin kelola titik. Lihat backend routes/scan.js.
  scanTitik: (payload: string, lok: ScanLokasi) => authedFetch("/api/scan/titik", { method: "POST", body: JSON.stringify({ payload, ...lok }) }, 20000),
  scanWajahSiswa: (imageBase64: string, mode: "masuk" | "pulang", lok: ScanLokasi) =>
    authedFetch("/api/scan/wajah-siswa", { method: "POST", body: JSON.stringify({ image_base64: imageBase64, mode, ...lok }) }, 25000),
  scanRiwayat: () => authedFetch("/api/scan/riwayat"),
  scanAdminTitik: () => authedFetch("/api/scan-admin/titik"),
  scanAdminBuat: (data: Record<string, unknown>) => authedFetch("/api/scan-admin/titik", { method: "POST", body: JSON.stringify(data) }),
  scanAdminUbah: (id: number, data: Record<string, unknown>) => authedFetch(`/api/scan-admin/titik/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  scanAdminHapus: (id: number) => authedFetch(`/api/scan-admin/titik/${id}`, { method: "DELETE" }),
  scanAdminBuatUlang: (id: number) => authedFetch(`/api/scan-admin/titik/${id}/buat-ulang`, { method: "POST", body: JSON.stringify({}) }),
  scanAdminQr: (id: number) => authedFetch(`/api/scan-admin/titik/${id}/qr`),
  scanAdminRekap: (tanggal?: string) => authedFetch(`/api/scan-admin/rekap${tanggal ? `?tanggal=${encodeURIComponent(tanggal)}` : ""}`),
  tahunAjaranPilihan: () => authedFetch("/api/tahun-ajaran/pilihan"),
  uploadAvatar: (uri: string, mimeType: string) => {
    const form = new FormData();
    form.append("file", fileFromUri(uri, "avatar.jpg", mimeType));
    return authedUpload("/api/auth/avatar", form);
  },
  deleteAvatar: () => authedFetch("/api/auth/avatar", { method: "DELETE" }),
  myChildren: () => authedFetch("/api/students/my-children"),
  students: () => authedFetch("/api/students"),
  employees: () => authedFetch("/api/employees"),
  // anak=true -> pakai token akun Orang Tua tertaut (notifikasi sisi anak, digabung ke daftar/lencana notifikasi staf).
  notifications: (anak = false) => authedFetch("/api/notifications", {}, FETCH_TIMEOUT_MS, anak),
  notificationsUnreadCount: (anak = false) => authedFetch("/api/notifications/unread-count", {}, FETCH_TIMEOUT_MS, anak),
  // Lencana menu (utils/lencana.ts): hitungan per menu, tandai terbaca saat menu dibuka, dan tagihan wajib pendaftaran wajah.
  notificationsBacaMenu: (menu: string, anak = false) => authedFetch("/api/notifications/baca-menu", { method: "POST", body: JSON.stringify({ menu }) }, FETCH_TIMEOUT_MS, anak),
  faceBelum: () => authedFetch("/api/face/belum"),
  faceChildBelum: () => authedFetch("/api/face/child/belum"),
  // Dipanggil saat Keluar/Hapus akun: lepas token push perangkat dari akun itu (best-effort, tidak boleh menghalangi logout).
  lepasFcmToken: (tokenAkun: string) => fetch(`${API_URL}/api/auth/fcm-token`, { method: "DELETE", headers: { Authorization: `Bearer ${tokenAkun}` } }).catch(() => {}),
  registerFcmToken: (token: string) => authedFetch("/api/auth/fcm-token", { method: "POST", body: JSON.stringify({ token }) }),
  // Akun Orang Tua tertaut (guru/pegawai yang juga orang tua): daftarkan token push perangkat ini ke akun itu juga,
  // supaya notifikasi anak (nilai terbit, presensi, tagihan) sampai walau sesi aktifnya staf.
  registerFcmTokenOrangTuaTertaut: (token: string) => {
    const ortu = getLinkedParentAccount();
    if (!ortu) return Promise.resolve({ success: true });
    return fetch(`${API_URL}/api/auth/fcm-token`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${ortu.token}` }, body: JSON.stringify({ token }) })
      .then((r) => r.json()).catch(() => ({ success: false }));
  },
  markNotificationRead: (id: number, anak = false) => authedFetch(`/api/notifications/${id}/read`, { method: "PATCH" }, FETCH_TIMEOUT_MS, anak),
  deleteNotification: (id: number, anak = false) => authedFetch(`/api/notifications/${id}`, { method: "DELETE" }, FETCH_TIMEOUT_MS, anak),
  notificationPreferences: () => authedFetch("/api/notifications/preferences"),
  updateNotificationPreferences: (prefs: Partial<Record<"notif_komentar" | "notif_like" | "notif_presensi" | "notif_bayaran" | "notif_tagihan" | "notif_tugas" | "notif_nilai", boolean>>) =>
    authedFetch("/api/notifications/preferences", { method: "PUT", body: JSON.stringify(prefs) }),
  berandaPreferensi: (): Promise<{ success: boolean; data: BerandaPreferensi }> => authedFetch("/api/auth/beranda-preferensi"),
  updateBerandaPreferensi: (data: BerandaPreferensi) =>
    authedFetch("/api/auth/beranda-preferensi", { method: "PUT", body: JSON.stringify(data) }),
  attendanceMyChildren: () => authedFetch("/api/attendance/my-children"),
  attendanceMe: () => authedFetch("/api/attendance/me"),
  attendanceAll: (entityType: "siswa" | "guru" | "karyawan", date: string) =>
    authedFetch(`/api/attendance/all?entity_type=${entityType}&date=${date}`),
  attendanceStatistikMe: () => authedFetch("/api/attendance/statistik/me"),
  attendanceStatistikAnak: (studentCacheId: number) => authedFetch(`/api/attendance/statistik/anak/${studentCacheId}`),
  scheduleMe: (semester?: "ganjil" | "genap") => authedFetch(`/api/schedule/me${semester ? `?semester=${semester}` : ""}`),
  scheduleAnak: (studentCacheId: number, semester?: "ganjil" | "genap") =>
    authedFetch(`/api/schedule/anak/${studentCacheId}${semester ? `?semester=${semester}` : ""}`),
  // paksaOrangTua=true: mode "anak" di sesi STAF yg juga orang tua - kalender HARUS unit sekolah ANAK (server menentukan
  // unit dari akun yg dipakai), jadi pakai token akun Orang Tua tertaut (lihat pilihToken), bukan token staf.
  scheduleKalender: (from?: string, to?: string, paksaOrangTua = false) =>
    authedFetch(`/api/schedule/kalender${from && to ? `?from=${from}&to=${to}` : ""}`, {}, FETCH_TIMEOUT_MS, paksaOrangTua),
  // Catatan/Pengingat pribadi Jadwal Kerja (2026-09-15) - BEDA dari
  // scheduleKalender di atas (kalender BERSAMA 1 unit): ini catatan MILIK
  // SENDIRI, tidak pernah kelihatan orang lain.
  catatanList: (from?: string, to?: string) =>
    authedFetch(`/api/schedule/catatan${from && to ? `?from=${from}&to=${to}` : ""}`),
  catatanCreate: (data: { tanggal: string; jam?: string | null; deskripsi: string; notifikasi_aktif: boolean }) =>
    authedFetch("/api/schedule/catatan", { method: "POST", body: JSON.stringify(data) }),
  catatanUpdate: (id: number, data: { tanggal?: string; jam?: string | null; deskripsi?: string; notifikasi_aktif?: boolean }) =>
    authedFetch(`/api/schedule/catatan/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  catatanDelete: (id: number) => authedFetch(`/api/schedule/catatan/${id}`, { method: "DELETE" }),
  attendanceCheckin: (type: "masuk" | "pulang", lat: number, lng: number, accuracy?: number, isMocked?: boolean, locationTimestamp?: number) =>
    authedFetch("/api/attendance/checkin", {
      method: "POST",
      body: JSON.stringify({ type, lat, lng, accuracy, is_mocked: isMocked ?? false, location_timestamp: locationTimestamp }),
    }),
  // Hak lihat presensi ditentukan SERVER (2026-10-02, backend services/attendanceAkses.js) - klien TIDAK boleh lagi
  // menebak dari nama role/capability. Dipakai PresensiAdminTU & RekapitulasiKehadiranScreen.
  attendanceAkses: () => authedFetch("/api/attendance/akses"),
  attendanceClasses: () => authedFetch("/api/attendance/classes"),
  attendanceAllFiltered: (entityType: "siswa" | "guru" | "karyawan", date: string, tingkat?: string, kelas?: string) => {
    const params = new URLSearchParams({ entity_type: entityType, date });
    if (tingkat && kelas) { params.set("tingkat", tingkat); params.set("kelas", kelas); }
    return authedFetch(`/api/attendance/all?${params.toString()}`);
  },
  attendanceMonthlyMatrix: (scope: "kelas" | "pegawai", opts: { tingkat?: string; kelas?: string; bulan: number; tahun: number }) => {
    const params = new URLSearchParams({ scope, bulan: String(opts.bulan), tahun: String(opts.tahun) });
    if (opts.tingkat) params.set("tingkat", opts.tingkat);
    if (opts.kelas) params.set("kelas", opts.kelas);
    return authedFetch(`/api/attendance/monthly-matrix?${params.toString()}`);
  },
  attendanceMonthlyMatrixDownloadLink: (scope: "kelas" | "pegawai", opts: { tingkat?: string; kelas?: string; bulan: number; tahun: number }) => {
    const params = new URLSearchParams({ scope, bulan: String(opts.bulan), tahun: String(opts.tahun) });
    if (opts.tingkat) params.set("tingkat", opts.tingkat);
    if (opts.kelas) params.set("kelas", opts.kelas);
    return authedFetch(`/api/attendance/monthly-matrix/download-link?${params.toString()}`);
  },
  // Izin/Sakit - lihat routes/leave.js (Node) & LeaveRequestController (Absen)
  leaveSubmit: (data: { tanggal: string; jenis: "sakit" | "izin" | "terlambat"; keterangan?: string; studentCacheId?: number; buktiFotoUri?: string; buktiFotoMime?: string }) => {
    const form = new FormData();
    form.append("tanggal", data.tanggal);
    form.append("jenis", data.jenis);
    if (data.keterangan) form.append("keterangan", data.keterangan);
    if (data.studentCacheId != null) form.append("studentCacheId", String(data.studentCacheId));
    if (data.buktiFotoUri) {
      form.append("bukti_foto", fileFromUri(data.buktiFotoUri, `bukti.${(data.buktiFotoMime ?? "image/jpeg").split("/")[1] ?? "jpg"}`, data.buktiFotoMime ?? "image/jpeg"));
    }
    return authedUpload("/api/leave/submit", form, "POST", data.studentCacheId != null); // izin ANAK = token akun orang tua tertaut (bila ada)
  },
  leavePending: () => authedFetch("/api/leave/pending"),
  leaveApprove: (id: number) => authedFetch(`/api/leave/${id}/approve`, { method: "POST", body: JSON.stringify({}) }),
  leaveReject: (id: number, reason?: string) => authedFetch(`/api/leave/${id}/reject`, { method: "POST", body: JSON.stringify({ reason }) }),
  // Persetujuan izin GURU oleh Kepala Sekolah (2026-08-31) - lihat webview.
  leavePendingGuru: () => authedFetch("/api/leave/pending-guru"),
  leaveApproveGuru: (id: number) => authedFetch(`/api/leave/${id}/approve-guru`, { method: "POST", body: JSON.stringify({}) }),
  leaveRejectGuru: (id: number, reason?: string) => authedFetch(`/api/leave/${id}/reject-guru`, { method: "POST", body: JSON.stringify({ reason }) }),

  // Pengaturan lokasi+radius geofence presensi PER KATALOG (2026-09-24) -
  // Admin IT (semua katalog) + Admin TU/Kepala Sekolah (katalog sendiri),
  // lihat routes/attendanceLocations.js.
  attendanceLocations: () => authedFetch("/api/attendance-locations"),
  attendanceLocationCreate: (data: { nama: string; lat: number; lng: number; radius_meter: number; catalog_id: number }) =>
    authedFetch("/api/attendance-locations", { method: "POST", body: JSON.stringify(data) }),
  attendanceLocationUpdate: (id: number, data: Partial<{ nama: string; lat: number; lng: number; radius_meter: number; is_active: boolean; catalog_id: number }>) =>
    authedFetch(`/api/attendance-locations/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  attendanceLocationDelete: (id: number) => authedFetch(`/api/attendance-locations/${id}`, { method: "DELETE" }),

  // Pengaturan jam keterlambatan PER KATALOG (2026-09-24, Sistem Katalog) -
  // Admin IT lihat semua katalog, Admin TU/Kepsek cuma katalog sendiri,
  // lihat routes/attendanceSettings.js & services/attendanceStatus.js (Node).
  lateCutoffGet: () => authedFetch("/api/attendance-settings/late-cutoff"),
  lateCutoffUpdate: (data: { catalogId: number } & Partial<{ siswa: string | null; guru: string | null; pegawai: string | null }>) =>
    authedFetch("/api/attendance-settings/late-cutoff", { method: "PUT", body: JSON.stringify(data) }),

  // Statistik Ringkasan (fitur baru, lihat routes/ringkasan.js Node)
  ringkasanUnits: () => authedFetch("/api/ringkasan/units"),
  ringkasanAkses: () => authedFetch("/api/ringkasan/akses"),
  ringkasanKelas: (year: number, month: number) => authedFetch(`/api/ringkasan/kelas?year=${year}&month=${month}`),
  ringkasanPribadi: (year: number, month: number, studentCacheId?: number) => authedFetch(`/api/ringkasan/pribadi?year=${year}&month=${month}${studentCacheId ? `&studentCacheId=${studentCacheId}` : ""}`),
  ringkasan: (params: { unitId?: number; year: number; month: number }) => {
    const qs = new URLSearchParams();
    if (params.unitId) qs.set("unitId", String(params.unitId));
    qs.set("year", String(params.year));
    qs.set("month", String(params.month));
    return authedFetch(`/api/ringkasan?${qs.toString()}`);
  },

  // Performa Individu - cari orang lain (fitur baru, lihat routes/performa.js)
  performaCari: (params: { identifier: string; year: number; month: number }) => {
    const qs = new URLSearchParams({ identifier: params.identifier, year: String(params.year), month: String(params.month) });
    return authedFetch(`/api/performa/cari?${qs.toString()}`);
  },

  // Tugas & Materi Pembelajaran - lihat routes/tugas.js (Node)
  tugasKelasOptions: () => authedFetch("/api/tugas/kelas-options"),
  // pengajaranOptions (2026-09-24, Poin 3 Fase 2, port dari webview) - GANTI
  // kelasOptions di atas utk layar baru: kombinasi kelas+mapel yang BENERAN
  // diampu guru. kelasOptions TETAP dipertahankan apa adanya.
  tugasPengajaranOptions: () => authedFetch("/api/tugas/pengajaran-options"),
  // Nilai Raport (2026-10-02) - lihat backend/src/routes/raport.js. Aturan akses &
  // nilai akhir SELALU diputuskan server; klien cuma menampilkan & mengirim isian.
  raportStatus: () => authedFetch("/api/raport/status"),
  raportSetAktif: (aktif: boolean) => authedFetch("/api/raport/status-fitur", { method: "PUT", body: JSON.stringify({ aktif }) }),
  raportOpsi: () => authedFetch("/api/raport/opsi"),
  raportLembar: (q: { kelasId: number; mapelSourceId: number; semester: string }) =>
    authedFetch(`/api/raport/lembar?kelasId=${q.kelasId}&mapelSourceId=${q.mapelSourceId}&semester=${q.semester}`),
  raportSimpanNilai: (body: { kelasId: number; mapelSourceId: number; semester: string; sumber?: "app" | "excel"; perubahan: { studentId: number; kode: string; nilai: string | number | null }[] }) =>
    authedFetch("/api/raport/lembar/nilai", { method: "PUT", body: JSON.stringify(body) }),
  raportUbahStatus: (body: { kelasId: number; mapelSourceId: number; semester: string; status: "draf" | "dijadwalkan" | "terbit"; terbitPada?: string; paksa?: boolean }) =>
    authedFetch("/api/raport/lembar/status", { method: "PUT", body: JSON.stringify(body) }),
  raportSikap: (q: { kelasId: number; semester: string }) => authedFetch(`/api/raport/sikap?kelasId=${q.kelasId}&semester=${q.semester}`),
  raportSimpanSikap: (body: { kelasId: number; semester: string; sumber?: "app" | "excel"; perubahan: { studentId: number; grade: string | null; catatan?: string | null }[] }) =>
    authedFetch("/api/raport/sikap", { method: "PUT", body: JSON.stringify(body) }),
  raportRiwayat: (q: { kelasId: number; mapelSourceId: number; semester: string; studentId?: number }) =>
    authedFetch(`/api/raport/riwayat?kelasId=${q.kelasId}&mapelSourceId=${q.mapelSourceId}&semester=${q.semester}${q.studentId ? `&studentId=${q.studentId}` : ""}`),
  raportKonfigurasi: (unitId?: number) => authedFetch(`/api/raport/konfigurasi${unitId ? `?unitId=${unitId}` : ""}`),
  raportSimpanKonfigurasi: (body: { unitId: number; mapelSourceId: number; kkm: number; komponen: { kode?: string; nama: string; bobot: number }[] }) =>
    authedFetch("/api/raport/konfigurasi", { method: "PUT", body: JSON.stringify(body) }),
  raportHapusKonfigurasi: (unitId: number, mapelSourceId: number) =>
    authedFetch(`/api/raport/konfigurasi?unitId=${unitId}&mapelSourceId=${mapelSourceId}`, { method: "DELETE" }),
  raportAnak: (studentId: number, tahun?: number, semester?: string) =>
    authedFetch(`/api/raport/anak/${studentId}${tahun && semester ? `?tahun=${tahun}&semester=${semester}` : ""}`),
  // SELALU FormData (bukan cabang JSON vs FormData terpisah) - konsisten
  // dgn berapa pun jumlah field, dan backend (multer .single()) mengurai
  // field teks dari multipart sama baiknya dgn tanpa file sama sekali.
  // `lampiran` opsional: { uri, name, mimeType } dari expo-document-picker.
  // mataPelajaranSourceId+pengajaranModeBaru (2026-09-24) - lihat catatan
  // lengkap di webview api.ts/routes/tugas.js::POST /create. SELALU kirim
  // pengajaranModeBaru dari layar BARU (Akademik) supaya server validasi
  // ulang kelas+mapel-nya benar2 yang diampu.
  tugasCreate: (data: { kelasId: number; jenis: "tugas" | "materi"; judul: string; deskripsi?: string; tanggal: string; deadline?: string; deadlineJam?: string; kunciOtomatis?: boolean; lampiran?: { uri: string; name: string; mimeType: string }; mataPelajaranSourceId?: number | null; pengajaranModeBaru?: boolean }) => {
    const form = new FormData();
    form.append("jenis", data.jenis);
    form.append("judul", data.judul);
    form.append("tanggal", data.tanggal);
    if (data.deskripsi) form.append("deskripsi", data.deskripsi);
    if (data.deadline) form.append("deadline", data.deadline);
    if (data.deadlineJam) form.append("deadlineJam", data.deadlineJam);
    if (data.kunciOtomatis) form.append("kunciOtomatis", "1");
    form.append("kelasId", String(data.kelasId));
    if (data.lampiran) form.append("lampiran", fileFromUri(data.lampiran.uri, data.lampiran.name, data.lampiran.mimeType));
    if (data.pengajaranModeBaru) {
      form.append("pengajaranMode", "baru");
      if (data.mataPelajaranSourceId) form.append("mataPelajaranSourceId", String(data.mataPelajaranSourceId));
    }
    return authedUpload("/api/tugas/create", form);
  },
  // Buka/tutup pengumpulan (2026-09-03). `dibukaManual` MENGALAHKAN kunci
  // otomatis - dipakai guru utk membuka kembali tugas yg sudah lewat tenggat.
  tugasSetKunci: (id: number, body: { kunciOtomatis?: boolean; dibukaManual?: boolean }) =>
    authedFetch(`/api/tugas/${id}/kunci`, { method: "PATCH", body: JSON.stringify(body) }),
  tugasBeriNilai: (id: number, body: { studentCacheId: number; nilai?: string; catatan?: string }) =>
    authedFetch(`/api/tugas/${id}/nilai`, { method: "POST", body: JSON.stringify(body) }),
  // filter opsional (2026-09-24, Poin 3 Fase 2) - jenis/kelasId/mataPelajaranSourceId.
  tugasMine: (filter?: { jenis?: "tugas" | "materi"; kelasId?: number; mataPelajaranSourceId?: number | null }) => {
    const qs = new URLSearchParams();
    if (filter?.jenis) qs.set("jenis", filter.jenis);
    if (filter?.kelasId) qs.set("kelasId", String(filter.kelasId));
    if (filter?.mataPelajaranSourceId !== undefined) qs.set("mataPelajaranSourceId", filter.mataPelajaranSourceId === null ? "null" : String(filter.mataPelajaranSourceId));
    const q = qs.toString();
    return authedFetch(`/api/tugas/mine${q ? `?${q}` : ""}`);
  },
  // Kelas ala Google Classroom (2026-12-01) - lihat backend routes/kelas.js
  kelasSaya: (arsip = false) => authedFetch(`/api/kelas/saya?arsip=${arsip ? 1 : 0}`),
  kelasAnak: (studentCacheId: number, arsip = false) => authedFetch(`/api/kelas/anak?studentCacheId=${studentCacheId}&arsip=${arsip ? 1 : 0}`),
  kelasOrang: (kelasId: number, mataPelajaranSourceId: number | null, studentCacheId?: number) => {
    const qs = new URLSearchParams({ kelasId: String(kelasId), mataPelajaranSourceId: mataPelajaranSourceId === null ? "null" : String(mataPelajaranSourceId) });
    if (studentCacheId !== undefined) qs.set("studentCacheId", String(studentCacheId));
    return authedFetch(`/api/kelas/orang?${qs.toString()}`);
  },
  // Komentar pribadi guru-orang tua pada tugas/materi (2026-12-01) - lihat backend routes/tugasKomentar.js
  komentarTugasList: (tugasId: number, studentCacheId: number) => authedFetch(`/api/tugas-komentar/${tugasId}?studentCacheId=${studentCacheId}`),
  komentarTugasKirim: (tugasId: number, studentCacheId: number, isi: string) =>
    authedFetch(`/api/tugas-komentar/${tugasId}`, { method: "POST", body: JSON.stringify({ studentCacheId, isi }) }),
  komentarTugasRingkas: (tugasId: number) => authedFetch(`/api/tugas-komentar/${tugasId}/ringkas`),
  // Komentar KELAS pada tugas/materi (2026-12-01) - terlihat guru dan orang tua kelas itu, lihat backend routes/tugasKomentar.js
  komentarKelasList: (tugasId: number, studentCacheId?: number) =>
    authedFetch(`/api/tugas-komentar/${tugasId}/kelas${studentCacheId !== undefined ? `?studentCacheId=${studentCacheId}` : ""}`),
  komentarKelasKirim: (tugasId: number, studentCacheId: number | undefined, isi: string) =>
    authedFetch(`/api/tugas-komentar/${tugasId}/kelas`, { method: "POST", body: JSON.stringify({ studentCacheId, isi }) }),
  komentarKelasJumlah: (ids: number[], studentCacheId?: number) =>
    authedFetch(`/api/tugas-komentar/jumlah-kelas?ids=${ids.join(",")}${studentCacheId !== undefined ? `&studentCacheId=${studentCacheId}` : ""}`),
  tugasRekap: (id: number) => authedFetch(`/api/tugas/${id}/rekap`),
  // PDF rekap (2026-09-24) - token sekali-pakai, buka via Linking.openURL
  // (RN, beda dari window.open web) - lihat pemakaiannya di layar.
  tugasRekapDownloadLink: (id: number) => authedFetch(`/api/tugas/${id}/rekap/download-link`),
  tugasDelete: (id: number) => authedFetch(`/api/tugas/${id}`, { method: "DELETE" }),
  tugasAnak: (studentCacheId: number, filter?: { jenis?: "tugas" | "materi"; mataPelajaranSourceId?: number | null }) => {
    const qs = new URLSearchParams({ studentCacheId: String(studentCacheId) });
    if (filter?.jenis) qs.set("jenis", filter.jenis);
    if (filter?.mataPelajaranSourceId !== undefined) qs.set("mataPelajaranSourceId", filter.mataPelajaranSourceId === null ? "null" : String(filter.mataPelajaranSourceId));
    return authedFetch(`/api/tugas/anak?${qs.toString()}`);
  },
  tugasDibuka: (id: number) => authedFetch(`/api/tugas/${id}/dibuka`, { method: "POST" }), // orang tua: tandai sudah dibuka (hilangkan tanda Baru)
  tugasTandaiSelesai: (id: number, studentCacheId: number) =>
    authedFetch(`/api/tugas/${id}/tandai-selesai`, { method: "POST", body: JSON.stringify({ studentCacheId }) }),
  // Kirim jawaban SUNGGUHAN (teks dan/atau lampiran) - superset tandai-selesai
  // di atas, seperti Google Classroom (2026-09-03).
  tugasKumpulkanJawaban: (id: number, data: { studentCacheId: number; jawabanTeks?: string; lampiran?: { uri: string; name: string; mimeType: string } | null }) => {
    const form = new FormData();
    form.append("studentCacheId", String(data.studentCacheId));
    if (data.jawabanTeks) form.append("jawabanTeks", data.jawabanTeks);
    if (data.lampiran) form.append("lampiran", fileFromUri(data.lampiran.uri, data.lampiran.name, data.lampiran.mimeType));
    return authedUpload(`/api/tugas/${id}/kumpulkan-jawaban`, form);
  },

  // Aduan - lihat routes/aduan.js (Node)
  aduanSubmit: (data: { studentCacheId: number; kategori: "wali_kelas" | "admin_it" | "keuangan" | "tu"; isi: string; buktiFotoUri?: string; buktiFotoMime?: string }) => {
    const form = new FormData();
    form.append("studentCacheId", String(data.studentCacheId));
    form.append("kategori", data.kategori);
    form.append("isi", data.isi);
    if (data.buktiFotoUri) {
      form.append("bukti_foto", fileFromUri(data.buktiFotoUri, `bukti.${(data.buktiFotoMime ?? "image/jpeg").split("/")[1] ?? "jpg"}`, data.buktiFotoMime ?? "image/jpeg"));
    }
    return authedUpload("/api/aduan/submit", form);
  },
  aduanMine: () => authedFetch("/api/aduan/mine"),
  aduanInbox: () => authedFetch("/api/aduan/inbox"),
  aduanMarkRead: (id: number) => authedFetch(`/api/aduan/${id}/read`, { method: "PATCH" }),
  aduanMarkResolved: (id: number) => authedFetch(`/api/aduan/${id}/resolve`, { method: "PATCH" }),

  // Aduan Pegawai - lihat routes/aduanPegawai.js (Node), TERPISAH dari Aduan
  // Orang Tua di atas (tabel & alur beda, lihat catatan di file itu).
  aduanPegawaiSubmit: (data: { kategori: "kepala_sekolah" | "tu" | "admin_it"; isi: string; buktiFotoUri?: string; buktiFotoMime?: string }) => {
    const form = new FormData();
    form.append("kategori", data.kategori);
    form.append("isi", data.isi);
    if (data.buktiFotoUri) {
      form.append("bukti_foto", fileFromUri(data.buktiFotoUri, `bukti.${(data.buktiFotoMime ?? "image/jpeg").split("/")[1] ?? "jpg"}`, data.buktiFotoMime ?? "image/jpeg"));
    }
    return authedUpload("/api/aduan-pegawai/submit", form);
  },
  aduanPegawaiMine: () => authedFetch("/api/aduan-pegawai/mine"),
  aduanPegawaiInbox: () => authedFetch("/api/aduan-pegawai/inbox"),
  aduanPegawaiMarkRead: (id: number) => authedFetch(`/api/aduan-pegawai/${id}/read`, { method: "PATCH" }),
  aduanPegawaiMarkResolved: (id: number) => authedFetch(`/api/aduan-pegawai/${id}/resolve`, { method: "PATCH" }),
  faceStatus: () => authedFetch("/api/face/status"),
  // "Siswa Terdaftar" (2026-09-05, W10) - wali kelas lihat status
  // pengenalan wajah siswa KELASNYA SENDIRI (scoping dijamin backend).
  faceClassStatus: () => authedFetch("/api/face/class-status"),
  // `cincin` = parameter pendaftaran cincin arah (cermin_foto, ref_yaw, ref_pitch, terakhir); tanpa itu server memakai aturan sudut lama.
  faceEnrollSample: (angle: string, sampleIndex: number, imageBase64: string, cincin?: ParamCincin) =>
    authedFetch("/api/face/enroll-sample", { method: "POST", body: JSON.stringify({ angle, sample_index: sampleIndex, image_base64: imageBase64, ...cincin }) }),
  faceChildStatus: (studentCacheId?: number) => authedFetch(`/api/face/child/status${studentCacheId ? `?studentCacheId=${studentCacheId}` : ""}`),
  faceChildEnrollSample: (angle: string, sampleIndex: number, imageBase64: string, studentCacheId?: number, cincin?: ParamCincin) =>
    authedFetch("/api/face/child/enroll-sample", { method: "POST", body: JSON.stringify({ angle, sample_index: sampleIndex, image_base64: imageBase64, studentCacheId, ...cincin }) }),
  // Data keuangan (salinan dari aplikasi Keuangan sekolah, read-only) - 2026-10-01.
  keuanganAnak: (studentCacheId?: number) => authedFetch(`/api/keuangan-saya/anak${studentCacheId ? `?studentCacheId=${studentCacheId}` : ""}`),
  keuanganSlip: () => authedFetch("/api/keuangan-saya/slip"),
  // Toko seragam orang tua (2026-12-05): katalog/stok dari Keuangan, pesanan hangus bila tidak datang.
  seragamToko: (studentCacheId?: number) => authedFetch(`/api/seragam/toko${studentCacheId ? `?studentCacheId=${studentCacheId}` : ""}`),
  seragamPesan: (studentCacheId: number, items: { ukuran: string; jumlah: number }[]) =>
    authedFetch("/api/seragam/pesanan", { method: "POST", body: JSON.stringify({ studentCacheId, items }) }),
  seragamBatal: (kode: string) => authedFetch(`/api/seragam/pesanan/${encodeURIComponent(kode)}/batal`, { method: "POST" }),
  stats: () => authedFetch("/api/stats"),
  adminUsers: () => authedFetch("/api/admin/users"),
  adminCreateUser: (data: { username: string; password: string; full_name: string; role: string; phone?: string }) =>
    authedFetch("/api/admin/users", { method: "POST", body: JSON.stringify(data) }),
  adminUpdateUser: (id: number, data: { role?: string; full_name?: string; phone?: string }) =>
    authedFetch(`/api/admin/users/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  adminDeleteUser: (id: number) => authedFetch(`/api/admin/users/${id}`, { method: "DELETE" }),
  // Manajemen Pengguna multi-flag (2026-09-04) - lihat routes/admin.js.
  // catalogIds (2026-09-14 Sistem Katalog, jadi jamak 2026-09-15 Role
  // Definitions) - opsional, filter kandidat pencarian ke unit yg termasuk
  // katalog-katalog itu (gabungan/OR, bukan irisan) - dipakai saat definisi
  // role-nya mengapit >1 katalog sekaligus.
  adminCariPegawai: (q: string, catalogIds?: number[]) =>
    authedFetch(`/api/admin/users/cari-pegawai?q=${encodeURIComponent(q)}${catalogIds?.length ? `&catalogIds=${catalogIds.join(",")}` : ""}`),
  // capabilities SEKARANG array {roleType, catalogId} (Sistem Katalog) -
  // bukan flat string lagi. catalogId WAJIB utk SEMUA role_type (2026-09-15,
  // Role Definitions - SEBELUMNYA null/undefined utk keuangan/supervisor).
  adminUpdateCapabilities: (id: number, capabilities: { roleType: string; catalogId: number | null }[]) =>
    authedFetch(`/api/admin/users/${id}/capabilities`, { method: "PATCH", body: JSON.stringify({ capabilities }) }),
  adminCapabilityHolders: (roleType: string, catalogId?: number) =>
    authedFetch(`/api/admin/capabilities/${roleType}/holders${catalogId ? `?catalogId=${catalogId}` : ""}`),
  // Katalog (2026-09-14, Sistem Katalog) - kelola daftar unit sekolah
  // (SD/TK/dst), PENGGANTI env var UNIT_SCOPE_MAP lama.
  adminCatalogs: () => authedFetch("/api/admin/catalogs"),
  // Katalog untuk editor Berita Acara: terbuka utk semua pengelola berita (Admin Media dst), bukan hanya Admin IT.
  beritaAcaraCatalogs: (kategori: "acara" | "keuangan" = "acara") => authedFetch(`/api/berita-acara/catalogs?kategori=${kategori}`),
  // Kategori berita yang boleh ditulis akun ini: { acara, keuangan }.
  beritaAcaraAkses: () => authedFetch("/api/berita-acara/akses"),
  adminCreateCatalog: (data: { kode: string; nama: string }) =>
    authedFetch("/api/admin/catalogs", { method: "POST", body: JSON.stringify(data) }),
  adminUpdateCatalog: (id: number, data: { kode?: string; nama?: string }) =>
    authedFetch(`/api/admin/catalogs/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  adminDeleteCatalog: (id: number) => authedFetch(`/api/admin/catalogs/${id}`, { method: "DELETE" }),
  // Role Definitions (2026-09-15) - pendaftaran eksplisit kombinasi
  // Role+Katalog SEBELUM bisa dipakai di Kapasitas Tambahan, pola sama
  // Katalog itu sendiri. Lihat tab "Tambah Role" di ManajemenPenggunaScreen.tsx.
  adminRoleDefinitions: () => authedFetch("/api/admin/role-definitions"),
  adminCreateRoleDefinition: (data: { roleType: string; catalogIds: number[]; label?: string }) =>
    authedFetch("/api/admin/role-definitions", { method: "POST", body: JSON.stringify(data) }),
  // Cuma label - lihat catatan lengkap di routes/admin.js kenapa
  // roleType/katalog TIDAK bisa diubah lewat sini.
  adminUpdateRoleDefinition: (id: number, data: { label: string; catalogIds?: number[] }) =>
    authedFetch(`/api/admin/role-definitions/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  adminDeleteRoleDefinition: (id: number) => authedFetch(`/api/admin/role-definitions/${id}`, { method: "DELETE" }),
  adminRoleDefinitionHolders: (id: number) => authedFetch(`/api/admin/role-definitions/${id}/holders`),
  adminAccountLinkReviews: () => authedFetch("/api/admin/account-link-reviews"),
  adminLinkAccountReview: (id: number) => authedFetch(`/api/admin/account-link-reviews/${id}/link`, { method: "POST" }),
  adminRejectAccountReview: (id: number, note?: string) =>
    authedFetch(`/api/admin/account-link-reviews/${id}/reject`, { method: "POST", body: JSON.stringify({ note }) }),
  changePassword: (data: { old_password: string; new_password: string }) =>
    authedFetch("/api/auth/change-password", { method: "POST", body: JSON.stringify(data) }),
  updateFullName: (fullName: string) =>
    authedFetch("/api/auth/full-name", { method: "POST", body: JSON.stringify({ full_name: fullName }) }),
  // Email akun (2026-12-21): kode verifikasi dikirim ke email baru; kata sandi saat ini wajib.
  emailMintaKode: (email: string, password: string) =>
    authedFetch("/api/auth/email/minta-kode", { method: "POST", body: JSON.stringify({ email, password }) }),
  emailKonfirmasi: (code: string) =>
    authedFetch("/api/auth/email/konfirmasi", { method: "POST", body: JSON.stringify({ code }) }),
  adminWaStatus: () => authedFetch("/api/admin/wa-status"),
  adminWaQr: () => authedFetch("/api/admin/wa-qr"),
  adminWaDisconnect: () => authedFetch("/api/admin/wa-disconnect", { method: "POST" }),
  adminWaRegenerateQr: () => authedFetch("/api/admin/wa-regenerate-qr", { method: "POST" }),
  adminGetAlertPhone: () => authedFetch("/api/admin/alert-phone"),
  adminSetAlertPhone: (phone: string) => authedFetch("/api/admin/alert-phone", { method: "PUT", body: JSON.stringify({ phone }) }),
  adminSyncStatus: () => authedFetch("/api/admin/sync-status"),
  adminServerHealth: () => authedFetch("/api/admin/server-health"),
  adminHubUnits: () => authedFetch("/api/admin/hub-units"),
  // approve SEKARANG WAJIB sertakan unitId + katalog (2026-09-14, Sistem
  // Katalog) - pilih catalogId yang sudah ada ATAU bikin baru inline lewat
  // newCatalogKode+newCatalogNama.
  adminApproveHubUnit: (id: number, data: { unitId: number; unitName?: string; catalogId?: number; newCatalogKode?: string; newCatalogNama?: string }) =>
    authedFetch(`/api/admin/hub-units/${id}/approve`, { method: "POST", body: JSON.stringify(data) }),
  adminRejectHubUnit: (id: number) => authedFetch(`/api/admin/hub-units/${id}/reject`, { method: "POST" }),
  adminDeactivateHubUnit: (id: number) => authedFetch(`/api/admin/hub-units/${id}/deactivate`, { method: "POST" }),
  adminBlockHubUnit: (id: number) => authedFetch(`/api/admin/hub-units/${id}/block`, { method: "POST" }),
  adminUnblockHubUnit: (id: number) => authedFetch(`/api/admin/hub-units/${id}/unblock`, { method: "POST" }),
  adminRenameHubUnit: (id: number, nama: string) => authedFetch(`/api/admin/hub-units/${id}`, { method: "PATCH", body: JSON.stringify({ nama }) }),
  // Instalasi Keuangan desktop (2026-09-29) - tab "Keuangan" di Status Sinkronisasi.
  // 1 instalasi boleh terikat >1 katalog (SD + TK) -> catalogIds.
  adminKeuanganInstallations: () => authedFetch("/api/admin/keuangan-installations"),
  adminKeuanganApprove: (id: number, catalogIds: number[]) =>
    authedFetch(`/api/admin/keuangan-installations/${id}/approve`, { method: "POST", body: JSON.stringify({ catalogIds }) }),
  adminKeuanganSetCatalogs: (id: number, catalogIds: number[]) =>
    authedFetch(`/api/admin/keuangan-installations/${id}/catalogs`, { method: "PUT", body: JSON.stringify({ catalogIds }) }),
  adminKeuanganBlock: (id: number) => authedFetch(`/api/admin/keuangan-installations/${id}/block`, { method: "POST" }),
  adminKeuanganUnblock: (id: number) => authedFetch(`/api/admin/keuangan-installations/${id}/unblock`, { method: "POST" }),
  adminKeuanganRename: (id: number, label: string) => authedFetch(`/api/admin/keuangan-installations/${id}`, { method: "PATCH", body: JSON.stringify({ label }) }),
  adminKeuanganRevoke: (id: number) => authedFetch(`/api/admin/keuangan-installations/${id}/revoke`, { method: "POST" }),
  // Instalasi yang sudah punya data dibalas 409 { code: 'BUTUH_KONFIRMASI', jumlahItem } -
  // ulangi dengan konfirmasi=true (?konfirmasi=1) setelah user setuju.
  adminKeuanganDelete: (id: number, konfirmasi = false) =>
    authedFetch(`/api/admin/keuangan-installations/${id}${konfirmasi ? "?konfirmasi=1" : ""}`, { method: "DELETE" }),
  // Perangkat Kiosk Presensi (khusus Admin IT). Token asli hanya dikembalikan SEKALI oleh POST.
  adminKioskDevices: () => authedFetch("/api/admin/kiosk-devices"),
  adminCreateKioskDevice: (data: { nama: string; catalog_id?: number; catalogIds?: number[] }) =>
    authedFetch("/api/admin/kiosk-devices", { method: "POST", body: JSON.stringify(data) }),
  adminSetKioskDeviceActive: (id: number, is_active: boolean) =>
    authedFetch(`/api/admin/kiosk-devices/${id}`, { method: "PATCH", body: JSON.stringify({ is_active }) }),
  adminDeleteKioskDevice: (id: number) => authedFetch(`/api/admin/kiosk-devices/${id}`, { method: "DELETE" }),
  // Pendaftaran mandiri aplikasi Presensi -> disetujui Admin IT (wajib katalog; nama tampilan opsional) / ubah katalog / ganti nama.
  adminApproveKioskDevice: (id: number, catalogIds: number[], nama?: string) =>
    authedFetch(`/api/admin/kiosk-devices/${id}/approve`, { method: "POST", body: JSON.stringify({ catalogIds, ...(nama ? { nama } : {}) }) }),
  adminSetKioskDeviceCatalogs: (id: number, catalogIds: number[]) =>
    authedFetch(`/api/admin/kiosk-devices/${id}/catalogs`, { method: "PUT", body: JSON.stringify({ catalogIds }) }),
  adminRenameKioskDevice: (id: number, nama: string) =>
    authedFetch(`/api/admin/kiosk-devices/${id}`, { method: "PATCH", body: JSON.stringify({ nama }) }),
  // Blokir (tidak bisa mendaftar lagi sampai dibuka) beda dari Tolak/Hapus (boleh mengajukan lagi).
  adminBlockKioskDevice: (id: number) => authedFetch(`/api/admin/kiosk-devices/${id}/block`, { method: "POST" }),
  adminUnblockKioskDevice: (id: number) => authedFetch(`/api/admin/kiosk-devices/${id}/unblock`, { method: "POST" }),
  // Selengkapnya (Admin IT): materi presentasi sistem; isi dari server (memuat detail keamanan, tidak dibundel di APK).
  adminSelengkapnya: () => authedFetch("/api/admin/selengkapnya"),
  // Infrastruktur: panduan + tautan unduh. PUBLIK (tanpa token) - sama dengan halaman unduh yang bisa dibuka tanpa login.
  publikUnduhan: async () => {
    try {
      const res = await fetch(`${API_URL}/api/public/unduhan`);
      return await res.json();
    } catch {
      return { success: false, message: "Gagal memuat panduan. Periksa koneksi internet." };
    }
  },
  // Pusat Kunci Layanan & Keamanan (khusus Admin IT): status kunci tanpa nilai, ringkasan keamanan, cabut sesi login pengguna.
  adminKunciLayanan: (segarkan = false) => authedFetch(`/api/admin/keamanan/kunci${segarkan ? "?segarkan=1" : ""}`),
  adminKeamananRingkasan: () => authedFetch("/api/admin/keamanan/ringkasan"),
  adminCariSesi: (q: string) => authedFetch(`/api/admin/keamanan/sesi?q=${encodeURIComponent(q)}`),
  adminCabutSesi: (id: number) => authedFetch(`/api/admin/keamanan/sesi/${id}/cabut`, { method: "POST" }),
  // PSB internal (gelombang, form builder, pendaftar, jadwal, pengumuman, tagihan) - hak per katalog dijaga server (routes/psbAdmin.js).
  // Pencatatan pendaftar dari HP berupa teks saja (JSON); unggah berkas dilakukan lewat versi web.
  psbIzin: () => authedFetch("/api/psb-admin/izin"),
  psbPengaturan: (d: { kontak?: string }) => authedFetch("/api/psb-admin/pengaturan", { method: "PUT", body: JSON.stringify(d) }),
  // Saklar per gelombang: goPublik (hanya Admin IT) dan daftarOnline.
  psbSaklar: (id: number, d: { goPublik?: boolean; daftarOnline?: boolean }) => authedFetch(`/api/psb-admin/gelombang/${id}/saklar`, { method: "PATCH", body: JSON.stringify(d) }),
  // Ubah status banyak pendaftar: `ids` terpilih, atau tanpa ids = semua yang cocok dengan `filter`.
  psbStatusMassal: (id: number, d: { status: string; ids?: number[]; filter?: { status?: string; kelompok?: string; kelas?: string; q?: string }; catatan?: string }) => authedFetch(`/api/psb-admin/gelombang/${id}/status-massal`, { method: "POST", body: JSON.stringify(d) }),
  psbGelombangList: () => authedFetch("/api/psb-admin/gelombang"),
  psbGelombangBuat: (d: unknown) => authedFetch("/api/psb-admin/gelombang", { method: "POST", body: JSON.stringify(d) }),
  psbGelombang: (id: number) => authedFetch(`/api/psb-admin/gelombang/${id}`),
  psbGelombangUbah: (id: number, d: unknown) => authedFetch(`/api/psb-admin/gelombang/${id}`, { method: "PUT", body: JSON.stringify(d) }),
  psbGelombangTerbit: (id: number, terbit: boolean) => authedFetch(`/api/psb-admin/gelombang/${id}/terbit`, { method: "POST", body: JSON.stringify({ terbit }) }),
  psbGelombangTutup: (id: number) => authedFetch(`/api/psb-admin/gelombang/${id}/tutup`, { method: "POST" }),
  psbGelombangPerpanjang: (id: number, tanggalTutup: string) => authedFetch(`/api/psb-admin/gelombang/${id}/perpanjang`, { method: "POST", body: JSON.stringify({ tanggalTutup }) }),
  psbGelombangSalin: (id: number, d: { nama?: string; tanggalBuka: string; tanggalTutup: string }) => authedFetch(`/api/psb-admin/gelombang/${id}/salin`, { method: "POST", body: JSON.stringify(d) }),
  // Sumber gambar QR tautan formulir untuk <Image> (butuh header Authorization).
  psbQrSumber: (id: number) => ({ uri: `${API_URL}/api/psb-admin/gelombang/${id}/qr`, headers: { Authorization: `Bearer ${getActiveToken() ?? ""}` } }),
  psbResetKey: (id: number) => authedFetch(`/api/psb-admin/pendaftar/${id}/reset-key`, { method: "POST" }),
  psbTemplateList: (catalogId: number) => authedFetch(`/api/psb-admin/template?catalogId=${catalogId}`),
  psbTemplateBuat: (d: { catalogId: number; nama: string; judul: string; isi: string }) => authedFetch("/api/psb-admin/template", { method: "POST", body: JSON.stringify(d) }),
  psbTemplateHapus: (id: number) => authedFetch(`/api/psb-admin/template/${id}`, { method: "DELETE" }),
  // Email & Kontak (Admin IT)
  komunikasiEmail: () => authedFetch("/api/admin/komunikasi/email"),
  komunikasiEmailNama: (nama: string) => authedFetch("/api/admin/komunikasi/email/nama", { method: "PUT", body: JSON.stringify({ nama }) }),
  komunikasiGmailKlien: (clientId: string, clientSecret: string) => authedFetch("/api/admin/komunikasi/email/gmail-klien", { method: "PUT", body: JSON.stringify({ clientId, clientSecret }) }),
  komunikasiGmailMulai: () => authedFetch("/api/admin/komunikasi/email/gmail/mulai", { method: "POST" }),
  komunikasiSmtp: (d: { host: string; port: number; user: string; pass: string; from: string }) => authedFetch("/api/admin/komunikasi/email/smtp", { method: "PUT", body: JSON.stringify(d) }),
  komunikasiMode: (mode: "gmail" | "smtp") => authedFetch("/api/admin/komunikasi/email/mode", { method: "PUT", body: JSON.stringify({ mode }) }),
  komunikasiPutus: () => authedFetch("/api/admin/komunikasi/email/putus", { method: "POST" }),
  komunikasiUji: (ke: string) => authedFetch("/api/admin/komunikasi/email/uji", { method: "POST", body: JSON.stringify({ ke }) }),
  komunikasiKontak: () => authedFetch("/api/admin/komunikasi/kontak"),
  komunikasiKontakBawaan: (nomor: string) => authedFetch("/api/admin/komunikasi/kontak/bawaan", { method: "PUT", body: JSON.stringify({ nomor }) }),
  komunikasiKontakSimpan: (catalogId: number, label: string, nomor: string, email: string) => authedFetch(`/api/admin/komunikasi/kontak/${catalogId}`, { method: "PUT", body: JSON.stringify({ label, nomor, email }) }),
  komunikasiKatalogWeb: (catalogId: number, d: { tampil: boolean | null; urutan: number; jenis: "pendidikan" | "pengurus" | null }) => authedFetch(`/api/admin/komunikasi/katalog-web/${catalogId}`, { method: "PUT", body: JSON.stringify(d) }),
  komunikasiUrutanProfil: (urutan: "pengurus" | "pendidik") => authedFetch("/api/admin/komunikasi/web-urutan-profil", { method: "PUT", body: JSON.stringify({ urutan }) }),
  komunikasiKontakHapus: (catalogId: number) => authedFetch(`/api/admin/komunikasi/kontak/${catalogId}`, { method: "DELETE" }),
  psbJadwalKirim: (id: number, semua = false) => authedFetch(`/api/psb-admin/jadwal/${id}/kirim`, { method: "POST", body: JSON.stringify({ semua }) }),
  psbPengumumanKirim: (id: number, semua = false) => authedFetch(`/api/psb-admin/pengumuman/${id}/kirim`, { method: "POST", body: JSON.stringify({ semua }) }),
  psbGelombangHapus: (id: number, konfirmasiNama?: string) => authedFetch(`/api/psb-admin/gelombang/${id}`, { method: "DELETE", ...(konfirmasiNama !== undefined ? { body: JSON.stringify({ konfirmasiNama }) } : {}) }),
  psbFormulirSimpan: (id: number, fields: unknown) => authedFetch(`/api/psb-admin/gelombang/${id}/formulir`, { method: "PUT", body: JSON.stringify({ fields }) }),
  psbPendaftarList: (gelombangId: number, o: { status?: string; kelompok?: string; kelas?: string; q?: string; halaman?: number } = {}) =>
    authedFetch(`/api/psb-admin/pendaftar?gelombangId=${gelombangId}${o.status ? `&status=${o.status}` : ""}${o.kelompok ? `&kelompok=${o.kelompok}` : ""}${o.kelas ? `&kelas=${encodeURIComponent(o.kelas)}` : ""}${o.q ? `&q=${encodeURIComponent(o.q)}` : ""}${o.halaman ? `&halaman=${o.halaman}` : ""}`),
  psbPendaftar: (id: number) => authedFetch(`/api/psb-admin/pendaftar/${id}`),
  psbPendaftarCatat: (gelombangId: number, awal: Record<string, string>, jawaban: Record<string, string>) =>
    authedFetch(`/api/psb-admin/gelombang/${gelombangId}/pendaftar`, { method: "POST", body: JSON.stringify({ ...Object.fromEntries(Object.entries(awal).map(([k, v]) => [`a_${k}`, v])), ...Object.fromEntries(Object.entries(jawaban).map(([k, v]) => [`j_${k}`, v])) }) }),
  psbStatus: (id: number, status: string, catatan?: string) => authedFetch(`/api/psb-admin/pendaftar/${id}/status`, { method: "PATCH", body: JSON.stringify({ status, catatan }) }),
  psbCatatan: (id: number, catatan: string) => authedFetch(`/api/psb-admin/pendaftar/${id}/catatan`, { method: "PATCH", body: JSON.stringify({ catatan }) }),
  // Sumber gambar berkas (foto) untuk <Image>: butuh header Authorization. PDF tidak ditampilkan di HP.
  psbBerkasSumber: (id: number, bid: number) => ({ uri: `${API_URL}/api/psb-admin/pendaftar/${id}/berkas/${bid}`, headers: { Authorization: `Bearer ${getActiveToken() ?? ""}` } }),
  psbTagihanLunas: (id: number, metode: string, referensi: string) => authedFetch(`/api/psb-admin/pendaftar/${id}/tagihan/lunas`, { method: "POST", body: JSON.stringify({ metode, referensi }) }),
  psbTagihanBatal: (id: number) => authedFetch(`/api/psb-admin/pendaftar/${id}/tagihan/batal`, { method: "POST" }),
  psbJadwalList: (gelombangId: number) => authedFetch(`/api/psb-admin/gelombang/${gelombangId}/jadwal`),
  psbJadwalBuat: (gelombangId: number, d: unknown) => authedFetch(`/api/psb-admin/gelombang/${gelombangId}/jadwal`, { method: "POST", body: JSON.stringify(d) }),
  psbJadwalHapus: (jid: number) => authedFetch(`/api/psb-admin/jadwal/${jid}`, { method: "DELETE" }),
  psbPeserta: (jid: number) => authedFetch(`/api/psb-admin/jadwal/${jid}/peserta`),
  psbPesertaTambah: (jid: number, pendaftarIds: number[]) => authedFetch(`/api/psb-admin/jadwal/${jid}/peserta`, { method: "POST", body: JSON.stringify({ pendaftarIds }) }),
  psbPesertaHapus: (jid: number, pid: number) => authedFetch(`/api/psb-admin/jadwal/${jid}/peserta/${pid}`, { method: "DELETE" }),
  psbPengumumanList: (gelombangId: number) => authedFetch(`/api/psb-admin/gelombang/${gelombangId}/pengumuman`),
  psbPengumumanBuat: (gelombangId: number, d: unknown) => authedFetch(`/api/psb-admin/gelombang/${gelombangId}/pengumuman`, { method: "POST", body: JSON.stringify(d) }),
  psbPengumumanHapus: (pid: number) => authedFetch(`/api/psb-admin/pengumuman/${pid}`, { method: "DELETE" }),
  adminSetKioskTokenLama: (aktif: boolean, konfirmasi = false) =>
    authedFetch("/api/admin/kiosk-token-lama", { method: "PUT", body: JSON.stringify({ aktif, ...(konfirmasi ? { konfirmasi: true } : {}) }) }),
  // Masalah data dari Data Master (no HP tidak valid, dst) - khusus Admin IT.
  adminDataIssues: () => authedFetch("/api/admin/data-issues"),
  adminActivityLogs: (page = 1) => authedFetch(`/api/admin/activity-logs?page=${page}`),
  adminCreateAnnouncement: (data: { title: string; message: string; target_role: string; catalog_id?: number }) =>
    authedFetch("/api/admin/announcements", { method: "POST", body: JSON.stringify(data) }),
  backupStatus: () => authedFetch("/api/admin/backup/status"),

  beritaAcaraList: () => authedFetch("/api/berita-acara"),
  beritaAcaraDetail: (id: number, ortu: boolean | string = false) => authedFetch(`/api/berita-acara/${id}`, {}, FETCH_TIMEOUT_MS, ortu),
  // catalog_id (2026-09-14, Sistem Katalog) - PENGGANTI unit_scope (string
  // SD/TK_PLAYGROUND/ALL lama) - null = ALL (semua katalog).
  beritaAcaraCreate: (data: { title: string; kategori?: "acara" | "keuangan"; category?: string; description?: string; author_name?: string; activity_date?: string; catalog_id?: number | null; catalog_ids?: number[]; semua_katalog?: boolean; tampil_di_website?: boolean }) =>
    authedFetch("/api/berita-acara", { method: "POST", body: JSON.stringify(data) }),
  beritaAcaraUpdate: (id: number, data: { title?: string; category?: string; description?: string; author_name?: string; activity_date?: string; catalog_id?: number | null; catalog_ids?: number[]; semua_katalog?: boolean; tampil_di_website?: boolean }) =>
    authedFetch(`/api/berita-acara/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  beritaAcaraPublish: (id: number) => authedFetch(`/api/berita-acara/${id}/publish`, { method: "POST" }),
  // Kelola Website (2026-10-26): isi landing page yayasan, disimpan sebagai commit ke repo GitHub `web` oleh backend.
  websiteGet: () => authedFetch("/api/website"),
  websiteSave: (isi: unknown, sha: string) => authedFetch("/api/website", { method: "PUT", body: JSON.stringify({ isi, sha }) }, 45000),
  websiteFoto: (uri: string, mimeType: string) => {
    const form = new FormData();
    form.append("foto", fileFromUri(uri, `foto.${mimeType.split("/")[1] ?? "jpg"}`, mimeType));
    return authedUpload("/api/website/foto", form);
  },
  // Virtual Tour: frame ke penampungan sementara, lalu satu kali terbit (satu commit) ke repo website.
  websiteTourFrame: (uri: string, mimeType: string) => {
    const form = new FormData();
    form.append("foto", fileFromUri(uri, `frame.${mimeType.split("/")[1] ?? "jpg"}`, mimeType));
    return authedUpload("/api/website/tour/frame", form);
  },
  websiteTourSimpan: (titik: unknown, sha: string) => authedFetch("/api/website/tour", { method: "PUT", body: JSON.stringify({ titik, sha }) }, 120000),
  websiteRiwayat: () => authedFetch("/api/website/riwayat"),
  websiteKembalikan: (commit: string, sha: string) => authedFetch("/api/website/kembalikan", { method: "POST", body: JSON.stringify({ commit, sha }) }, 45000),
  websiteStatus: () => authedFetch("/api/website/status"),
  websiteAkses: () => authedFetch("/api/website/akses"),
  // Kartu Profil Tim (guru/pegawai) untuk halaman Profil Yayasan website
  profilTimSaya: () => authedFetch("/api/profil-tim/saya"),
  profilTimSimpan: (d: { tampil: boolean; deskripsi: string; mapel: string }) => authedFetch("/api/profil-tim/saya", { method: "PUT", body: JSON.stringify(d) }),
  profilTimFoto: (uri: string, mimeType: string) => {
    const form = new FormData();
    form.append("foto", fileFromUri(uri, `foto.${mimeType.split("/")[1] ?? "jpg"}`, mimeType));
    return authedUpload("/api/profil-tim/saya/foto", form);
  },
  profilTimHapusFoto: () => authedFetch("/api/profil-tim/saya/foto", { method: "DELETE" }),
  profilTimAntrian: () => authedFetch("/api/profil-tim/persetujuan"),
  profilTimKeputusan: (id: number, aksi: "setujui" | "tolak", catatan?: string) => authedFetch(`/api/profil-tim/persetujuan/${id}`, { method: "POST", body: JSON.stringify({ aksi, catatan }) }),
  websitePengelola: () => authedFetch("/api/website/pengelola"),
  websiteCariAkun: (q: string) => authedFetch(`/api/website/pengelola/cari?q=${encodeURIComponent(q)}`),
  websiteSetPengelola: (userId: number, scopes: string[]) => authedFetch(`/api/website/pengelola/${userId}`, { method: "PUT", body: JSON.stringify({ scopes }) }),
  beritaAcaraDelete: (id: number) => authedFetch(`/api/berita-acara/${id}`, { method: "DELETE" }),
  beritaAcaraUploadMedia: (id: number, uri: string, mimeType: string, type: "thumbnail" | "activity") => {
    const form = new FormData();
    form.append("file", fileFromUri(uri, `media.${mimeType.split("/")[1] ?? "jpg"}`, mimeType));
    form.append("type", type);
    return authedUpload(`/api/berita-acara/${id}/media`, form);
  },
  beritaAcaraDeleteMedia: (id: number, mediaId: number) => authedFetch(`/api/berita-acara/${id}/media/${mediaId}`, { method: "DELETE" }),
  // Titik fokus thumbnail (persen 0-100): bagian gambar yang tetap terlihat di kartu berita.
  beritaAcaraUbahFokus: (id: number, mediaId: number, fokus: { x: number; y: number }) =>
    authedFetch(`/api/berita-acara/${id}/media/${mediaId}/fokus`, { method: "PATCH", body: JSON.stringify({ fokus_x: fokus.x, fokus_y: fokus.y }) }),
  beritaAcaraAddLink: (id: number, url: string) => authedFetch(`/api/berita-acara/${id}/links`, { method: "POST", body: JSON.stringify({ url }) }),
  beritaAcaraDeleteLink: (id: number, linkId: number) => authedFetch(`/api/berita-acara/${id}/links/${linkId}`, { method: "DELETE" }),
  beritaAcaraToggleLike: (id: number, ortu: boolean | string = false) => authedFetch(`/api/berita-acara/${id}/like`, { method: "POST" }, FETCH_TIMEOUT_MS, ortu),
  beritaAcaraComments: (id: number, ortu: boolean | string = false) => authedFetch(`/api/berita-acara/${id}/comments`, {}, FETCH_TIMEOUT_MS, ortu),
  beritaAcaraAddComment: (id: number, comment: string, parentCommentId?: number, ortu: boolean | string = false) =>
    authedFetch(`/api/berita-acara/${id}/comments`, { method: "POST", body: JSON.stringify({ comment, parent_comment_id: parentCommentId }) }, FETCH_TIMEOUT_MS, ortu),
  beritaAcaraDeleteComment: (id: number, commentId: number, ortu: boolean | string = false) => authedFetch(`/api/berita-acara/${id}/comments/${commentId}`, { method: "DELETE" }, FETCH_TIMEOUT_MS, ortu),
  beritaAcaraEditComment: (id: number, commentId: number, comment: string, ortu: boolean | string = false) =>
    authedFetch(`/api/berita-acara/${id}/comments/${commentId}`, { method: "PATCH", body: JSON.stringify({ comment }) }, FETCH_TIMEOUT_MS, ortu),
  beritaAcaraToggleCommentLike: (id: number, commentId: number, ortu: boolean | string = false) =>
    authedFetch(`/api/berita-acara/${id}/comments/${commentId}/like`, { method: "POST" }, FETCH_TIMEOUT_MS, ortu),
  beritaAcaraHideComment: (id: number, commentId: number, ortu: boolean | string = false) =>
    authedFetch(`/api/berita-acara/${id}/comments/${commentId}/hide`, { method: "POST" }, FETCH_TIMEOUT_MS, ortu),
  beritaAcaraUnhideComment: (id: number, commentId: number, ortu: boolean | string = false) =>
    authedFetch(`/api/berita-acara/${id}/comments/${commentId}/hide`, { method: "DELETE" }, FETCH_TIMEOUT_MS, ortu),
  beritaAcaraReportComment: (id: number, commentId: number, ortu: boolean | string = false) =>
    authedFetch(`/api/berita-acara/${id}/comments/${commentId}/report`, { method: "POST" }, FETCH_TIMEOUT_MS, ortu),
  beritaAcaraBlockCommenter: (id: number, commentId: number) => authedFetch(`/api/berita-acara/${id}/comments/${commentId}/block`, { method: "POST" }),
  beritaAcaraBlockedCommenters: () => authedFetch("/api/berita-acara/blocked-commenters"),
  beritaAcaraUnblockCommenter: (userId: number) => authedFetch(`/api/berita-acara/blocked-commenters/${userId}`, { method: "DELETE" }),
  beritaAcaraStats: () => authedFetch("/api/berita-acara/stats"),
};
