import { segar } from "../../services/simpananData";
import React, { useEffect, useState, useLayoutEffect } from "react";
import { View, Text, Pressable } from "react-native";
import { bukaBerkas } from "../../services/bukaBerkas";
import { Printer, ChevronLeft, ChevronRight } from "lucide-react-native";
import { GayaRata } from "../ui/GayaRata";
import { MatriksKehadiran, type MatrixRow } from "../MatriksKehadiran";
import { Button } from "../ui/Button";
import { SimplePicker } from "../ui/SimplePicker";
import { api, API_URL } from "../../services/api";
import type { RoleName } from "../../services/authService";
import { useThemeColors } from "../../context/ThemeContext";

interface ClassOption { tingkat: string; kelas: string; label: string; }
const MONTH_NAMES = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
// Hak lihat ditentukan SERVER (GET /api/attendance/akses, backend services/attendanceAkses.js) - port 1:1 dari webview
// (2026-10-02), bukan lagi tebakan dari nama role/capability di klien. Sebelumnya wali kelas terjebak scope "pegawai" ->
// selalu error, dan guru yang kebetulan punya kapasitas lain salah mendapat daftar seluruh pegawai.
interface Akses {
  siswa: "semua" | "unit" | "kelas" | "tidak";
  scopeBulanan: ("kelas" | "pegawai")[];
  kelasSendiri: { tingkat: string; kelas: string; label: string } | null;
}

// `role` tidak dipakai lagi - dipertahankan supaya pemanggil lama (RootNavigator) tidak perlu diubah.
export function RekapitulasiKehadiranScreen(_props: { role?: RoleName }) {
  const colors = useThemeColors();
  const [akses, setAkses] = useState<Akses | null>(null);
  const [aksesError, setAksesError] = useState("");
  const [scope, setScope] = useState<"kelas" | "pegawai">("kelas");
  const bolehPilihKelas = akses?.siswa === "semua" || akses?.siswa === "unit";
  const [classOptions, setClassOptions] = useState<ClassOption[]>([]);
  const [selectedClass, setSelectedClass] = useState("");
  const [now] = useState(new Date());
  const [bulan, setBulan] = useState(now.getMonth() + 1);
  const [tahun, setTahun] = useState(now.getFullYear());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [judul, setJudul] = useState("");
  const [rows, setRows] = useState<MatrixRow[]>([]);
  const [daysInMonth, setDaysInMonth] = useState(30);
  const [downloading, setDownloading] = useState(false);

  useLayoutEffect(() => {
    void segar("akses-presensi", () => api.attendanceAkses(), (res: any) => {
      if (res.success) { setAkses(res.data); setScope((lama: any) => (res.data.scopeBulanan.includes(lama) ? lama : res.data.scopeBulanan[0] ?? "kelas")); }
      else { setAksesError(res.message ?? "Gagal memuat hak akses presensi."); setLoading(false); }
    });
  }, []);

  useLayoutEffect(() => {
    if (bolehPilihKelas) {
      void segar("kelas-presensi", () => api.attendanceClasses(), (res: any) => {
        if (res.success) {
          setClassOptions(res.data);
          if (res.data[0]) setSelectedClass((lama) => lama || `${res.data[0].tingkat}|${res.data[0].kelas}`);
        }
      });
    }
  }, [bolehPilihKelas]);

  useLayoutEffect(() => {
    (async () => {
      if (!akses) return;
      if (akses.scopeBulanan.length === 0) { setLoading(false); return; }
      if (scope === "kelas" && bolehPilihKelas && !selectedClass) return;
      setLoading(true);
      setError("");
      const [tingkat, kelas] = selectedClass ? selectedClass.split("|") : [undefined, undefined];
      await segar(`matriks:${scope}:${selectedClass}:${bulan}:${tahun}`, () => api.attendanceMonthlyMatrix(scope, { tingkat, kelas, bulan, tahun }), (res: any) => {
      if (res.success) {
        setRows(res.data);
        setJudul(res.meta.judul);
        setDaysInMonth(res.meta.days_in_month);
      } else {
        setError(res.message ?? "Gagal memuat rekapitulasi.");
        setRows([]);
      }
      setLoading(false);
      });
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [akses, scope, selectedClass, bulan, tahun]);

  function changeMonth(delta: number) {
    let m = bulan + delta;
    let y = tahun;
    if (m < 1) { m = 12; y -= 1; }
    if (m > 12) { m = 1; y += 1; }
    setBulan(m);
    setTahun(y);
  }

  async function handleDownloadPdf() {
    setDownloading(true);
    const [tingkat, kelas] = selectedClass ? selectedClass.split("|") : [undefined, undefined];
    const res = await api.attendanceMonthlyMatrixDownloadLink(scope, { tingkat, kelas, bulan, tahun });
    setDownloading(false);
    if (res.success) {
      bukaBerkas(`${API_URL}${res.path}`, { nama: "rekap-kehadiran.pdf" });
    }
  }

  const scopeOptions = [{ value: "kelas", label: "Siswa per Kelas" }, { value: "pegawai", label: "Guru & Pegawai" }];
  const classPickerOptions = classOptions.map((c) => ({ value: `${c.tingkat}|${c.kelas}`, label: c.label }));

  return (
    <GayaRata.Provider value>
    <View className="flex-1 bg-background">
      <View style={{ zIndex: 20 }}>
        <View className="flex-row items-center justify-between bg-card border-b border-border px-3 py-1.5">
          <View className="flex-row items-center gap-1">
            <Pressable onPress={() => changeMonth(-1)} accessibilityLabel="Bulan sebelumnya" className="p-2"><ChevronLeft size={16} color={colors.primary} /></Pressable>
            <Text className="text-sm font-medium text-foreground" style={{ minWidth: 110, textAlign: "center" }}>{MONTH_NAMES[bulan - 1]} {tahun}</Text>
            <Pressable onPress={() => changeMonth(1)} accessibilityLabel="Bulan berikutnya" className="p-2"><ChevronRight size={16} color={colors.primary} /></Pressable>
          </View>
          <Button size="sm" variant="outline" onPress={handleDownloadPdf} disabled={downloading || rows.length === 0} loading={downloading}>
            <Printer size={14} color={colors.primary} />{"  "}Cetak/PDF
          </Button>
        </View>

        {akses && akses.scopeBulanan.length > 0 && (akses.scopeBulanan.length > 1 || (scope === "kelas" && bolehPilihKelas && classPickerOptions.length > 0)) && (
          <View className="flex-row bg-card border-b border-border" style={{ zIndex: 20 }}>
            {akses.scopeBulanan.length > 1 && (
              <View className="flex-1">
                <SimplePicker polos="kiri" value={scope} options={scopeOptions} onChange={(v) => { setScope(v as "kelas" | "pegawai"); setSelectedClass(""); }} />
              </View>
            )}
            {scope === "kelas" && bolehPilihKelas && classPickerOptions.length > 0 && (
              <View className="border-l border-border" style={{ flex: 1.3 }}>
                <SimplePicker polos="kanan" value={selectedClass} options={classPickerOptions} onChange={setSelectedClass} />
              </View>
            )}
          </View>
        )}

        {!!judul && <Text className="text-sm font-semibold text-foreground px-4 py-2">{judul}</Text>}
      </View>

      {aksesError ? (
        <Text className="text-sm text-red-500 text-center py-6">{aksesError}</Text>
      ) : akses && akses.scopeBulanan.length === 0 ? (
        <Text className="text-sm text-muted-foreground text-center py-6">Akun ini tidak punya akses melihat rekapitulasi kehadiran.</Text>
      ) : loading ? (
        <Text className="text-sm text-muted-foreground text-center py-6">Memuat...</Text>
      ) : error ? (
        <Text className="text-sm text-red-500 text-center py-6">{error}</Text>
      ) : rows.length === 0 ? (
        <Text className="text-sm text-muted-foreground text-center py-6">Tidak ada data.</Text>
      ) : (
        <View className="flex-1 px-4">
          <MatriksKehadiran rows={rows} daysInMonth={daysInMonth} />
        </View>
      )}

      <View className="px-4 py-2 flex-row flex-wrap gap-x-3">
        {["H = Hadir", "T = Terlambat", "I = Izin", "S = Sakit", "A = Alfa", "L = Libur", "M = Menunggu"].map((t) => (
          <Text key={t} className="text-[10px] text-muted-foreground">{t}</Text>
        ))}
      </View>
    </View>
    </GayaRata.Provider>
  );
}
