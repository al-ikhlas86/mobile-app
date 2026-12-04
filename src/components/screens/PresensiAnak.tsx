import { segar, gabung } from "../../services/simpananData";
import React, { useEffect, useRef, useState, useLayoutEffect } from "react";
import { View, Text, ScrollView, ActivityIndicator, Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import { CheckCircle, Calendar, Clock, AlertCircle, CalendarCheck, FileWarning, Send, Paperclip } from "lucide-react-native";
import { Badge } from "../ui/Badge";
import { Card } from "../ui/Card";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { SimplePicker } from "../ui/SimplePicker";
import { SimpleCalendarPicker } from "../ui/SimpleCalendarPicker";
import { ChildSwitcher } from "../ChildSwitcher";
import { api } from "../../services/api";
import { pilihAnak, useAnakTerpilih } from "../../services/anakTerpilihService";
import { getActiveSession } from "../../services/authService";
import { getTodayLocal } from "../../utils/formatters";
import { useThemeColors } from "../../context/ThemeContext";
import { useAutoRefresh } from "../../hooks/useAutoRefresh";

interface ChildData { id: number; nama: string; kelas_nama: string | null; }
interface AttendanceRow { student_cache_id: number; tanggal: string; check_in_time: string | null; check_out_time: string | null; status: string; }
interface Statistik { total_active_days: number; days_present: number; absent_count: number; late_count: number; late_disabled: boolean; attendance_percentage: number; }

const MONTH_NAMES = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const JENIS_OPTIONS = [
  { value: "sakit", label: "Sakit" },
  { value: "izin", label: "Izin (Ada Keperluan)" },
  { value: "terlambat", label: "Terlambat (kasih tahu lebih dulu)" },
];

function initials(name: string): string { return name.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join(""); }
function formatDateFull(dateStr: string): string { return new Date(dateStr).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" }); }

function badgeVariantForStatus(status: string): "success" | "error" | "warning" | "info" | "muted" {
  if (status === "Hadir") return "success";
  if (status === "Terlambat") return "warning";
  if (status === "Sakit" || status === "Izin") return "info";
  if (status === "Menunggu Persetujuan") return "warning";
  if (status === "Alfa") return "error";
  return "muted";
}

export function PresensiAnak() {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  // Status Akun Alumni - akun ortu yang semua anaknya sudah lulus: mengajukan izin/sakit anak tidak relevan lagi
  // (backend blockAlumni menolak). Rekap kehadiran (tab Hadir) TETAP tampil.
  const isAlumni = getActiveSession()?.isAlumni === true;
  const [activeTab, setActiveTab] = useState<"hadir" | "izin">("hadir");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [children, setChildren] = useState<ChildData[]>([]);
  const [activeChildId, setActiveChildId] = useState<number | null>(null);
  const [records, setRecords] = useState<AttendanceRow[]>([]);
  const [statistik, setStatistik] = useState<Statistik | null>(null);

  const [izinTanggal, setIzinTanggal] = useState(getTodayLocal());
  const [izinJenis, setIzinJenis] = useState<"sakit" | "izin" | "terlambat">("sakit");
  const [izinKeterangan, setIzinKeterangan] = useState("");
  const [izinFoto, setIzinFoto] = useState<{ uri: string; mimeType?: string; name: string } | null>(null);
  const [izinBusy, setIzinBusy] = useState(false);
  const [izinMessage, setIzinMessage] = useState<{ text: string; ok: boolean } | null>(null);

  // Anak terpilih dibaca dari ref (bukan state di closure) supaya penyegaran otomatis yang berangkat sebelum pengguna
  // mengganti anak TIDAK mengembalikan pilihan ke anak lama saat jawabannya tiba.
  const activeChildIdRef = useRef<number | null>(null);

  // senyap=true: penyegaran otomatis tanpa spinner penuh (presensi anak dari kiosk wajah langsung tampil, anak
  // terpilih/tab/form izin/posisi scroll tidak berubah).
  const load = async (senyap = false) => {
    if (!senyap) setLoading(true);
    await segar("anak-presensi", () => gabung(api.myChildren(), api.attendanceMyChildren()), async ({ bagian: [childrenRes, attendanceRes] }: any) => {
    if (childrenRes.success) {
      setChildren(childrenRes.data);
      const nextActiveId = pilihAnak(childrenRes.data, activeChildIdRef.current); // anak dari ChildSwitcher/notifikasi, bukan selalu anak pertama
      activeChildIdRef.current = nextActiveId;
      setActiveChildId(nextActiveId);
      if (nextActiveId) {
        void segar(`statistik-anak:${nextActiveId}`, () => api.attendanceStatistikAnak(nextActiveId), (statRes: any) => {
        // Lewati bila pengguna keburu mengganti anak selama menunggu - statistik anak lain jangan tertimpa.
        if (statRes.success && activeChildIdRef.current === nextActiveId) setStatistik(statRes.data);
        });
      }
      setError("");
    } else if (activeChildIdRef.current === null) {
      // Galat HANYA ditampilkan bila belum ada data anak sama sekali - kegagalan jaringan sesaat pada penyegaran otomatis
      // tidak boleh mengganti layar yang sudah terisi dengan pesan galat.
      setError(childrenRes.message ?? "Gagal memuat data anak.");
    }
    if (attendanceRes.success) setRecords(attendanceRes.data);
    setLoading(false);
    });
  };

  useLayoutEffect(() => { load(); }, []);
  useAutoRefresh(() => load(true), 20000);

  // Ganti anak aktif - reset form Izin/Sakit sekalian (cegah keterangan yang
  // sudah diketik utk anak A tidak sengaja ikut terkirim atas nama anak B).
  async function handleSelectChild(id: number) {
    activeChildIdRef.current = id;
    setActiveChildId(id);
    setStatistik(null);
    setIzinKeterangan("");
    setIzinFoto(null);
    setIzinMessage(null);
    const statRes = await api.attendanceStatistikAnak(id);
    if (statRes.success && activeChildIdRef.current === id) setStatistik(statRes.data);
  }

  // Anak dipilih di layar lain / lewat ketukan notifikasi (action_params.studentCacheId) -> layar ini ikut anak itu.
  const anakTerpilih = useAnakTerpilih();
  useEffect(() => {
    if (anakTerpilih !== null && anakTerpilih !== activeChildIdRef.current && children.some((c) => c.id === anakTerpilih)) void handleSelectChild(anakTerpilih);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anakTerpilih, children]);

  const child = children.find((c) => c.id === activeChildId) ?? null;

  async function handlePickFoto() {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.8 });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    setIzinFoto({ uri: asset.uri, mimeType: asset.mimeType ?? "image/jpeg", name: asset.fileName ?? "bukti.jpg" });
  }

  async function handleSubmitIzin() {
    if (!child) return;
    if (!izinKeterangan.trim()) {
      setIzinMessage({ text: "Alasan/keterangan wajib diisi.", ok: false });
      return;
    }
    setIzinBusy(true);
    setIzinMessage(null);
    const res = await api.leaveSubmit({
      tanggal: izinTanggal,
      jenis: izinJenis,
      keterangan: izinKeterangan.trim(),
      studentCacheId: child.id,
      buktiFotoUri: izinFoto?.uri,
      buktiFotoMime: izinFoto?.mimeType,
    });
    setIzinBusy(false);
    setIzinMessage({ text: res.message ?? (res.success ? "Pengajuan terkirim." : "Pengajuan gagal."), ok: !!res.success });
    if (res.success) {
      setIzinKeterangan("");
      setIzinFoto(null);
      load();
    }
  }

  if (loading) return <View className="flex-1 items-center justify-center bg-background"><ActivityIndicator color={colors.primary} /></View>;
  if (error || !child) {
    return (
      <View className="flex-1 items-center justify-center bg-background gap-3 px-8">
        <AlertCircle size={32} color={colors.mutedForeground} />
        <Text className="text-sm text-muted-foreground text-center">{error || "Belum ada data anak yang tertaut ke akun ini."}</Text>
      </View>
    );
  }

  const childRecords = records.filter((r) => r.student_cache_id === child.id).sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  const today = getTodayLocal();
  const todayRecord = childRecords.find((r) => r.tanggal === today);

  return (
    <View className="flex-1 bg-background">
      <View className="px-4 pt-5">
        <View className="mb-3">
          <ChildSwitcher children={children} activeId={activeChildId} onChange={handleSelectChild} />
        </View>
        <Card padding="md" className="bg-primary border-0">
          <View className="flex-row items-center gap-4">
            <View className="w-12 h-12 rounded-full bg-white/20 items-center justify-center"><Text className="text-primary-foreground font-bold text-lg">{initials(child.nama)}</Text></View>
            <View>
              <Text className="text-primary-foreground font-bold text-base">{child.nama}</Text>
              <Text className="text-primary-foreground text-sm">{child.kelas_nama ? `Kelas ${child.kelas_nama}` : "Kelas belum diatur"}</Text>
            </View>
          </View>
        </Card>

        <View className="flex-row gap-2 p-1 bg-muted rounded-xl mt-4">
          <Pressable onPress={() => setActiveTab("hadir")} className={`flex-1 py-2.5 rounded-lg flex-row items-center justify-center gap-1.5 ${activeTab === "hadir" ? "bg-card" : ""}`}>
            <CalendarCheck size={15} color={activeTab === "hadir" ? colors.primary : colors.mutedForeground} />
            <Text className={`text-sm font-medium ${activeTab === "hadir" ? "text-foreground" : "text-muted-foreground"}`}>Hadir</Text>
          </Pressable>
          {!isAlumni && (
            <Pressable onPress={() => setActiveTab("izin")} className={`flex-1 py-2.5 rounded-lg flex-row items-center justify-center gap-1.5 ${activeTab === "izin" ? "bg-card" : ""}`}>
              <FileWarning size={15} color={activeTab === "izin" ? colors.primary : colors.mutedForeground} />
              <Text className={`text-sm font-medium ${activeTab === "izin" ? "text-foreground" : "text-muted-foreground"}`}>Izin / Sakit</Text>
            </Pressable>
          )}
        </View>
      </View>

      {activeTab === "izin" && !isAlumni ? (
        <ScrollView className="flex-1 px-4 pt-4" contentContainerStyle={{ paddingBottom: 32 + insets.bottom }}>
          <Card padding="lg">
            <Text className="text-sm font-semibold text-foreground mb-1">Ajukan Izin / Sakit / Terlambat untuk {child.nama}</Text>
            <Text className="text-xs text-muted-foreground mb-4">Pengajuan Sakit/Izin akan berstatus Menunggu Persetujuan sampai disetujui wali kelas - jika ditolak, hari itu dianggap Alfa. Pengajuan Terlambat cuma catatan alasan di muka - {child.nama} tetap wajib presensi Masuk seperti biasa nanti.</Text>
            <View className="gap-3">
              <View>
                <Text className="text-xs font-medium text-foreground mb-1.5">Tanggal</Text>
                <SimpleCalendarPicker value={izinTanggal} onChange={setIzinTanggal} />
              </View>
              <View>
                <Text className="text-xs font-medium text-foreground mb-1.5">Jenis Pengajuan</Text>
                <SimplePicker value={izinJenis} options={JENIS_OPTIONS} onChange={(v) => setIzinJenis(v as "sakit" | "izin" | "terlambat")} />
              </View>
              <View>
                <Text className="text-xs font-medium text-foreground mb-1.5">Alasan / Keterangan</Text>
                <Input value={izinKeterangan} onChangeText={setIzinKeterangan} placeholder="Tuliskan alasan izin/sakit..." multiline numberOfLines={3} style={{ minHeight: 80, textAlignVertical: "top", paddingTop: 12 }} />
              </View>
              <View>
                <Text className="text-xs font-medium text-foreground mb-1.5">Unggah Bukti Foto (Surat Dokter/Izin) - opsional</Text>
                <Pressable onPress={handlePickFoto} className="flex-row items-center gap-2 border border-dashed border-border rounded-xl px-3 py-3">
                  <Paperclip size={15} color={colors.mutedForeground} />
                  <Text className="text-sm text-muted-foreground flex-1" numberOfLines={1}>{izinFoto ? izinFoto.name : "Pilih file foto..."}</Text>
                </Pressable>
              </View>
              <Button onPress={handleSubmitIzin} disabled={izinBusy} loading={izinBusy} className="mt-1">
                <Send size={14} color={colors.primaryForeground} />{"  "}Kirim Form Izin/Sakit
              </Button>
              {izinMessage && (
                <Text className={`text-xs text-center ${izinMessage.ok ? "text-green-600 dark:text-green-400" : "text-red-500"}`}>{izinMessage.text}</Text>
              )}
            </View>
          </Card>
        </ScrollView>
      ) : (
        <ScrollView className="flex-1 px-4 pt-4" contentContainerStyle={{ paddingBottom: 32 + insets.bottom, gap: 20 }}>
          <Card padding="lg">
            <View className="flex-row items-center gap-2 mb-4">
              <Calendar size={18} color={colors.primary} />
              <Text className="text-sm font-semibold text-foreground">{formatDateFull(today)}</Text>
            </View>
            {todayRecord ? (
              <View className="flex-row items-center justify-between p-4 bg-green-50 dark:bg-green-900/10 rounded-xl border border-green-200 dark:border-green-800">
                <View className="flex-row items-center gap-3">
                  <CheckCircle size={24} color="#16a34a" />
                  <View>
                    <Text className="text-sm font-bold text-green-700 dark:text-green-400">{todayRecord.status}</Text>
                    <Text className="text-xs text-green-600 dark:text-green-400/70">Anak masuk sekolah hari ini</Text>
                  </View>
                </View>
                {todayRecord.check_in_time && (
                  <View className="items-end">
                    <Text className="text-xs text-muted-foreground">Jam Masuk</Text>
                    <Text className="text-sm font-bold text-foreground">{todayRecord.check_in_time} WIB</Text>
                  </View>
                )}
              </View>
            ) : (
              <Text className="text-sm text-muted-foreground text-center py-4">Data presensi hari ini belum tersedia</Text>
            )}
          </Card>

          {statistik ? (
            <Card padding="lg">
              <Text className="text-sm font-semibold text-foreground mb-1">Statistik {MONTH_NAMES[new Date().getMonth()]} {new Date().getFullYear()}</Text>
              <Text className="text-xs text-muted-foreground mb-4">Sumber: sistem Absen sekolah, sama dengan yang dilihat admin.</Text>
              <View className="flex-row gap-3">
                <View className="flex-1 items-center p-3 bg-primary/10 rounded-xl gap-1"><Text className="text-xl font-bold text-primary">{statistik.attendance_percentage}%</Text><Text className="text-xs text-muted-foreground text-center">Kehadiran</Text></View>
                <View className="flex-1 items-center p-3 bg-muted rounded-xl gap-1"><Text className="text-xl font-bold text-foreground">{statistik.days_present}/{statistik.total_active_days}</Text><Text className="text-xs text-muted-foreground text-center">Hari Hadir</Text></View>
                <View className="flex-1 items-center p-3 bg-muted rounded-xl gap-1"><Text className="text-xl font-bold text-foreground">{statistik.late_disabled ? "—" : statistik.late_count}</Text><Text className="text-xs text-muted-foreground text-center">Kali Telat</Text></View>
              </View>
            </Card>
          ) : (
            <Card padding="md"><Text className="text-xs text-muted-foreground">Statistik presensi belum tersedia dari sistem Absen.</Text></Card>
          )}

          <View>
            <Text className="text-sm font-semibold text-foreground mb-3">Riwayat Presensi Anak</Text>
            {childRecords.length === 0 && <Text className="text-sm text-muted-foreground text-center py-4">Belum ada riwayat presensi.</Text>}
            <View className="gap-2">
              {childRecords.map((r, idx) => (
                <Card key={idx} padding="sm">
                  <View className="flex-row items-center gap-3">
                    <View className="flex-1">
                      <Text className="text-sm font-medium text-foreground">{formatDateFull(r.tanggal)}</Text>
                      <Text className="text-xs text-muted-foreground mt-0.5">{r.check_in_time ? `Masuk: ${r.check_in_time} WIB` : "Tidak ada catatan masuk"}{r.check_out_time ? ` · Pulang: ${r.check_out_time} WIB` : ""}</Text>
                    </View>
                    <Badge variant={badgeVariantForStatus(r.status)}>{r.status}</Badge>
                  </View>
                </Card>
              ))}
            </View>
          </View>
        </ScrollView>
      )}
    </View>
  );
}
