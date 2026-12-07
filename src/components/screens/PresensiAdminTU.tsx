import { segar } from "../../services/simpananData";
import React, { useEffect, useRef, useState, useLayoutEffect } from "react";
import { View, Text, FlatList, ActivityIndicator } from "react-native";
import { Sela8 } from "../ui/Sela";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Search, BarChart3 } from "lucide-react-native";
import { Badge } from "../ui/Badge";
import { Card } from "../ui/Card";
import { Input } from "../ui/Input";
import { SimplePicker } from "../ui/SimplePicker";
import { SimpleCalendarPicker } from "../ui/SimpleCalendarPicker";
import { api } from "../../services/api";
import { getTodayLocal } from "../../utils/formatters";
import type { RoleName } from "../../services/authService";
import { useThemeColors } from "../../context/ThemeContext";
import { useAutoRefresh } from "../../hooks/useAutoRefresh";
import { Avatar } from "../Avatar";
import { PanelGeser, TabRata } from "../ui/PanelGeser";
import { GayaRata } from "../ui/GayaRata";

type Entitas = "siswa" | "guru" | "karyawan";
interface AttendanceRow { id: number; entity_name: string; avatar_url?: string | null; kelas_nama?: string | null; jabatan?: string | null; check_in_time: string | null; check_out_time: string | null; status: string; }
interface ClassOption { tingkat: string; kelas: string; label: string; }

// Jawaban GET /api/attendance/akses (lihat backend services/attendanceAkses.js) - port 1:1 dari webview (2026-10-02).
// Hak lihat ditentukan SERVER, bukan lagi tebakan dari nama role/capability di klien. Aturan singkat: Admin IT semua |
// Supervisor & Kepala Sekolah siswa+staf di unit katalognya | Admin TU & Keuangan staf di unit katalognya (tanpa siswa) |
// Wali Kelas HANYA siswa kelasnya | guru/pegawai biasa HANYA dirinya sendiri.
interface Akses {
  siswa: "semua" | "unit" | "kelas" | "tidak";
  staf: "semua" | "unit" | "diri" | "tidak";
  diriSebagai: "guru" | "karyawan" | null;
  tabHarian: Entitas[];
  scopeBulanan: ("kelas" | "pegawai")[];
  kelasSendiri: { tingkat: string; kelas: string; label: string } | null;
  stafHanyaDiri: boolean;
}

const LABEL_TAB: Record<Entitas, string> = { siswa: "Siswa", guru: "Guru", karyawan: "Pegawai" };

function badgeVariantForStatus(status: string): "success" | "error" | "warning" | "info" | "muted" {
  if (status === "Hadir") return "success";
  if (status === "Terlambat") return "warning";
  if (status === "Sakit" || status === "Izin") return "info";
  if (status === "Menunggu Persetujuan") return "warning";
  if (status === "Alfa") return "error";
  return "muted";
}

// `role` tidak dipakai lagi - dipertahankan supaya pemanggil lama (RootNavigator, MainTabs) tidak perlu diubah.
interface Props { role?: RoleName; onNavigate?: (screen: string, params?: Record<string, unknown>) => void; }

// Satu halaman tab. Datanya milik halaman ini sendiri, jadi halaman sebelah yang ikut tergeser tidak menampilkan isi tab lain.
function DaftarKehadiran({ jenis, aktif, akses, date, setDate, selectedClass, setSelectedClass, classOptions, search, setSearch, onNavigate }: {
  jenis: Entitas; aktif: boolean; akses: Akses; date: string; setDate: (v: string) => void; selectedClass: string; setSelectedClass: (v: string) => void;
  classOptions: ClassOption[]; search: string; setSearch: (v: string) => void; onNavigate?: Props["onNavigate"];
}) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [records, setRecords] = useState<AttendanceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const sudahMuat = useRef(false);
  // Nomor permintaan terbaru - jawaban permintaan lama (mis. penyegaran otomatis yang sempat berangkat sebelum tanggal
  // diganti) dibuang supaya tidak menimpa data pilihan terbaru.
  const idMuat = useRef(0);
  const kelasDipakai = jenis === "siswa" ? selectedClass : "";

  // senyap=true: penyegaran otomatis - tanpa "Memuat..." (kecuali muat pertama setelah tanggal/kelas berganti).
  async function muat(senyap = false) {
    const id = ++idMuat.current;
    if (!senyap || !sudahMuat.current) setLoading(true);
    const [tingkat, kelas] = kelasDipakai ? kelasDipakai.split("|") : [undefined, undefined];
    await segar(`rekap:${jenis}:${date}:${kelasDipakai}`, () => api.attendanceAllFiltered(jenis, date, tingkat, kelas), (res: any) => {
      if (id !== idMuat.current) return;
      if (res.success) setRecords(res.data);
      sudahMuat.current = true;
      setLoading(false);
    });
  }

  useLayoutEffect(() => {
    sudahMuat.current = false;
    muat();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, kelasDipakai]);

  // Presensi yang tercatat di tempat lain (kiosk wajah, HP lain) langsung muncul tanpa tarik-refresh manual.
  useAutoRefresh(() => { if (aktif) void muat(true); }, 20000);

  const filtered = records.filter((r) => r.entity_name.toLowerCase().includes(search.toLowerCase()));
  const hadirCount = records.filter((r) => r.status === "Hadir" || r.status === "Terlambat").length;
  const bolehPilihKelas = akses.siswa === "semua" || akses.siswa === "unit";
  const classPickerOptions = [{ value: "", label: "Semua Kelas" }, ...classOptions.map((c) => ({ value: `${c.tingkat}|${c.kelas}`, label: c.label }))];
  const subJudul = akses.siswa === "kelas" && akses.kelasSendiri ? `Kelas ${akses.kelasSendiri.label}` : akses.stafHanyaDiri ? "Kehadiran Anda" : null;

  return (
    <FlatList
      className="flex-1"
      nestedScrollEnabled
      contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32 + insets.bottom }}
      keyboardShouldPersistTaps="handled"
      // Bagian atas ikut tergulir: sebagai tampilan tetap ia menyisakan ruang daftar yang sangat sempit.
      // Daftar pilihan kelas membuka ke bawah: harus tergambar di atas baris nama.
      ListHeaderComponentStyle={{ zIndex: 10 }}
      ListHeaderComponent={
        <View className="pb-2" style={{ gap: 8 }}>
          <View className="-mx-4 bg-primary p-4">
            <Text className="text-primary-foreground text-xs">Rekap Kehadiran{subJudul ? ` · ${subJudul}` : ""}</Text>
            <Text className="text-primary-foreground font-bold text-base mt-0.5">{new Date(date + "T00:00:00").toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</Text>
            <View className="mt-2">
              <Text className="text-primary-foreground text-xs">Total Tercatat Hadir</Text>
              <Text className="text-primary-foreground font-bold text-lg">{hadirCount}</Text>
            </View>
          </View>

          {akses.scopeBulanan.length > 0 && onNavigate ? (
            <Card padding="sm" onPress={() => onNavigate("rekapitulasi-kehadiran")}>
              <View className="flex-row items-center gap-3">
                <View className="w-9 h-9 rounded-lg bg-primary/10 items-center justify-center"><BarChart3 size={16} color={colors.primary} /></View>
                <View className="flex-1">
                  <Text className="text-sm font-semibold text-foreground">Rekapitulasi Kehadiran Bulanan</Text>
                  <Text className="text-xs text-muted-foreground">Lihat & unduh rekap 1 bulan penuh</Text>
                </View>
              </View>
            </Card>
          ) : null}

          <SimpleCalendarPicker value={date} onChange={setDate} />
          {/* Kelas di samping pencarian: tinggi bagian atas sama di semua tab, jadi halaman yang digeser tetap sejajar. */}
          <View className="flex-row items-center" style={{ gap: 8 }}>
            <View className="flex-1">
              <Input placeholder={`Cari ${LABEL_TAB[jenis].toLowerCase()}...`} value={search} onChangeText={setSearch} icon={<Search size={18} color={colors.mutedForeground} />} />
            </View>
            {bolehPilihKelas && jenis === "siswa" && classOptions.length > 0 ? (
              <View style={{ width: 144 }}>
                <SimplePicker value={selectedClass} options={classPickerOptions} onChange={setSelectedClass} placeholder="Semua Kelas" />
              </View>
            ) : null}
          </View>
        </View>
      }
      ItemSeparatorComponent={Sela8}
      data={loading ? [] : filtered}
      keyExtractor={(item) => String(item.id)}
      ListEmptyComponent={<Text className="text-sm text-muted-foreground text-center py-6">{loading ? "Memuat..." : "Belum ada presensi tercatat tanggal ini."}</Text>}
      renderItem={({ item }) => (
        <Card padding="sm">
          <View className="flex-row items-center gap-3">
            <Avatar nama={item.entity_name} url={item.avatar_url} ukuran={40} />
            <View className="flex-1">
              <Text className="text-sm font-semibold text-foreground">{item.entity_name}</Text>
              <Text className="text-xs text-muted-foreground">{item.kelas_nama ?? item.jabatan ?? LABEL_TAB[jenis]} {item.check_in_time ? `· ${item.check_in_time} WIB` : ""}</Text>
            </View>
            <Badge variant={badgeVariantForStatus(item.status)}>{item.status}</Badge>
          </View>
        </Card>
      )}
    />
  );
}

export function PresensiAdminTU({ onNavigate }: Props = {}) {
  const colors = useThemeColors();
  const [akses, setAkses] = useState<Akses | null>(null);
  const [aksesError, setAksesError] = useState("");
  const [tab, setTab] = useState<Entitas | null>(null);
  const [search, setSearch] = useState("");
  const [date, setDate] = useState(getTodayLocal());
  const [classOptions, setClassOptions] = useState<ClassOption[]>([]);
  const [selectedClass, setSelectedClass] = useState(""); // "tingkat|kelas" atau "" = semua

  useLayoutEffect(() => {
    void segar("akses-presensi", () => api.attendanceAkses(), (res: any) => {
      if (res.success) { setAkses(res.data); setTab((lama: any) => lama ?? res.data.tabHarian[0] ?? null); }
      else setAksesError(res.message ?? "Gagal memuat hak akses presensi.");
    });
  }, []);

  const bolehPilihKelas = akses?.siswa === "semua" || akses?.siswa === "unit";
  useEffect(() => {
    if (bolehPilihKelas) api.attendanceClasses().then((res) => { if (res.success) setClassOptions(res.data); });
  }, [bolehPilihKelas]);

  if (aksesError) {
    return <View className="flex-1 bg-background px-4 pt-5"><Text className="text-sm text-red-500 text-center py-6">{aksesError}</Text></View>;
  }
  if (!akses) {
    return <View className="flex-1 items-center justify-center bg-background"><ActivityIndicator color={colors.primary} /></View>;
  }
  if (akses.tabHarian.length === 0 || !tab) {
    return (
      <View className="flex-1 bg-background px-4 pt-5">
        <Text className="text-sm text-muted-foreground text-center py-6">Akun ini tidak punya akses melihat rekap kehadiran.</Text>
      </View>
    );
  }

  const posisi = Math.max(0, akses.tabHarian.indexOf(tab));
  const halaman = (j: Entitas) => (
    <DaftarKehadiran key={j} jenis={j} aktif={j === tab} akses={akses} date={date} setDate={setDate} selectedClass={selectedClass} setSelectedClass={setSelectedClass}
      classOptions={classOptions} search={search} setSearch={setSearch} onNavigate={onNavigate} />
  );

  return (
    <GayaRata.Provider value>
      <View className="flex-1 bg-background">
        {akses.tabHarian.length > 1 ? (
          <>
            <TabRata tab={akses.tabHarian.map((j) => ({ label: LABEL_TAB[j] }))} aktif={posisi} onPilih={(i) => setTab(akses.tabHarian[i])} />
            <PanelGeser aktif={posisi} onPilih={(i) => setTab(akses.tabHarian[i])} panel={akses.tabHarian.map(halaman)} />
          </>
        ) : halaman(tab)}
      </View>
    </GayaRata.Provider>
  );
}
