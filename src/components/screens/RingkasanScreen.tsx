import { segar } from "../../services/simpananData";
import React, { useEffect, useRef, useState, useLayoutEffect } from "react";
import { View, Text, ActivityIndicator } from "react-native";
import { Card } from "../ui/Card";
import { SimplePicker } from "../ui/SimplePicker";
import { useThemeColors } from "../../context/ThemeContext";
import { api } from "../../services/api";
import { getActiveSession, type RoleName } from "../../services/authService";
import { ChildSwitcher, type ChildOption } from "../ChildSwitcher";
import { PanelGeser, TabRata, Halaman } from "../ui/PanelGeser";
import { GayaRata } from "../ui/GayaRata";
import { pilihAnak } from "../../services/anakTerpilihService";

interface RingkasanData {
  hariAktif: number;
  totalSiswa: number;
  totalKaryawan: number;
  rataKehadiranSiswa: number;
  rataKehadiranKaryawan: number;
  totalKeterlambatanSiswa: number;
  siswaPernahTelat: number;
  totalKeterlambatanKaryawan: number;
  karyawanPernahTelat: number;
  trendKeterlambatan: { tanggal: string; count: number }[];
  absensiBolongBulanan: { tanggal: string; count: number }[];
}

const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

function StatCard({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <Card padding="md" className="flex-1">
      <Text className="text-xs text-muted-foreground">{label}</Text>
      <Text className="text-2xl font-bold text-foreground mt-1">{value}</Text>
      {sub ? <Text className="text-xs text-muted-foreground mt-0.5">{sub}</Text> : null}
    </Card>
  );
}

// Bar chart sederhana pakai View biasa (SENGAJA tidak pakai library chart
// baru - hindari dependency native baru yang butuh build ulang APK, lihat
// catatan proyek soal ini) - cukup utk lihat trend naik/turun per hari.
function SimpleBarRow({ data, color, colors }: { data: { tanggal: string; count: number }[]; color: string; colors: ReturnType<typeof useThemeColors> }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  return (
    <View className="flex-row items-end gap-1" style={{ height: 90 }}>
      {data.map((d) => (
        <View key={d.tanggal} className="flex-1 items-center gap-1">
          <View style={{ width: "100%", height: Math.max(2, (d.count / max) * 70), backgroundColor: color, borderRadius: 3 }} />
          <Text style={{ fontSize: 8, color: colors.mutedForeground }}>{d.tanggal.slice(8, 10)}</Text>
        </View>
      ))}
    </View>
  );
}

// Angka satu sekolah - fitur BARU (lihat routes/ringkasan.js Node
// & plan migrasi Absen). Admin IT/Supervisor bebas pilih unit; role lain
// (Admin TU, Guru Kelas) otomatis dikunci ke unitnya sendiri di server.
function RingkasanSekolah({ role, year, month }: { role: RoleName; year: number; month: number }) {
  const colors = useThemeColors();
  // isSupervisorCap (2026-09-21) - port 1:1 dari perbaikan webview.
  const isSupervisorCap = (getActiveSession()?.capabilities ?? []).includes("supervisor");
  const canPickUnit = role === "Admin IT" || role === "Supervisor" || isSupervisorCap || getActiveSession()?.isKetuaYayasan === true;
  const [units, setUnits] = useState<{ id: number; label: string }[]>([]);
  const [unitId, setUnitId] = useState<number | undefined>(undefined);
  const [data, setData] = useState<RingkasanData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useLayoutEffect(() => {
    if (!canPickUnit) return;
    void segar("ringkasan-unit", () => api.ringkasanUnits(), (res: any) => {
      if (res.success) {
        setUnits(res.data);
        if (res.data.length) setUnitId((prev) => prev ?? res.data[0].id);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useLayoutEffect(() => {
    if (canPickUnit && !unitId) return;
    (async () => {
      setLoading(true);
      setError("");
      await segar(`ringkasan:${unitId}:${year}:${month}`, () => api.ringkasan({ unitId, year, month }), (res: any) => {
        setLoading(false);
        if (res.success) setData(res);
        else setError(res.message ?? "Gagal memuat ringkasan.");
      });
    })();
  }, [unitId, year, month, canPickUnit]);

  if (loading && !data) return <Memuat />;

  return (
    <>
      {canPickUnit && units.length > 0 && (
        <SimplePicker
          value={String(unitId ?? units[0].id)}
          options={units.map((u) => ({ value: String(u.id), label: u.label }))}
          onChange={(v) => setUnitId(Number(v))}
        />
      )}

      {error ? <View className="bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-800 rounded-md px-4 py-3"><Text className="text-sm text-red-600 dark:text-red-400">{error}</Text></View> : null}

      {data ? (
        <>
          <View className="flex-row gap-3">
            <StatCard label="Hari Aktif" value={data.hariAktif} sub={`hari sekolah ${BULAN[month - 1]}`} />
            <StatCard label="Siswa & Pegawai" value={data.totalSiswa + data.totalKaryawan} sub={`${data.totalSiswa} siswa, ${data.totalKaryawan} pegawai`} />
          </View>
          <View className="flex-row gap-3">
            <StatCard label="Kehadiran Siswa" value={`${data.rataKehadiranSiswa}%`} sub={`${data.totalSiswa} siswa`} />
            <StatCard label="Kehadiran Pegawai" value={`${data.rataKehadiranKaryawan}%`} sub={`${data.totalKaryawan} pegawai`} />
          </View>
          <View className="flex-row gap-3">
            <StatCard label="Telat Siswa" value={`${data.totalKeterlambatanSiswa}x`} sub={`${data.siswaPernahTelat} siswa`} />
            <StatCard label="Telat Pegawai" value={`${data.totalKeterlambatanKaryawan}x`} sub={`${data.karyawanPernahTelat} pegawai`} />
          </View>

          <Card padding="md">
            <Text className="text-sm font-semibold text-foreground mb-2">Trend Keterlambatan</Text>
            <SimpleBarRow data={data.trendKeterlambatan} color="#f59e0b" colors={colors} />
          </Card>

          <Card padding="md">
            <Text className="text-sm font-semibold text-foreground mb-2">Absensi Bolong (Alfa) Bulanan</Text>
            <SimpleBarRow data={data.absensiBolongBulanan} color="#ef4444" colors={colors} />
          </Card>
        </>
      ) : null}
    </>
  );
}

interface Ringkas {
  hariAktif: number; hadir: number; terlambat: number; izin: number; sakit: number; menunggu: number; alfa: number; persentase: number;
  tanggalTidakHadir?: string[]; tanggalTerlambat?: string[];
}
interface Kelas { kelas: string[]; hariAktif: number; rataKehadiran: number; siswa: (Ringkas & { id: number; nama: string })[] }

const tanggalPendek = (t: string) => `${Number(t.slice(8, 10))} ${BULAN[Number(t.slice(5, 7)) - 1].slice(0, 3)}`;

function Memuat() {
  const colors = useThemeColors();
  return <View className="py-8 items-center"><ActivityIndicator color={colors.primary} /></View>;
}
const Pesan = ({ teks, galat }: { teks: string; galat?: boolean }) => <Text className={`text-sm text-center py-6 ${galat ? "text-red-600" : "text-muted-foreground"}`}>{teks}</Text>;

// Memuat satu bagian ringkasan; jawaban lama tidak boleh menimpa pilihan yang sudah berganti.
function useBagian<T>(kunci: string, ambil: () => Promise<any>) {
  const [isi, setIsi] = useState<{ kunci: string; data: T | null; galat: string } | null>(null);
  const kunciKini = useRef(kunci);
  kunciKini.current = kunci;
  useLayoutEffect(() => {
    void segar(kunci, ambil, (res: any) => {
      if (kunciKini.current !== kunci) return;
      setIsi({ kunci, data: res.success ? res.data : null, galat: res.success ? "" : res.message ?? "Gagal memuat ringkasan." });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kunci]);
  return isi?.kunci === kunci ? isi : null;
}

function DaftarTanggal({ judul, tanggal }: { judul: string; tanggal?: string[] }) {
  if (!tanggal?.length) return null;
  return (
    <Card padding="md">
      <Text className="text-sm font-semibold text-foreground mb-2">{judul}</Text>
      <View className="flex-row flex-wrap gap-1.5">
        {tanggal.map((t) => <View key={t} className="rounded-md bg-muted px-2 py-1"><Text className="text-xs text-foreground">{tanggalPendek(t)}</Text></View>)}
      </View>
    </Card>
  );
}

function RingkasanOrang({ year, month, studentCacheId }: { year: number; month: number; studentCacheId?: number }) {
  const isi = useBagian<Ringkas>(`ringkasan-pribadi:${studentCacheId ?? "saya"}:${year}:${month}`, () => api.ringkasanPribadi(year, month, studentCacheId));
  if (!isi) return <Memuat />;
  if (isi.galat) return <Pesan teks={isi.galat} galat />;
  const d = isi.data;
  if (!d) return <Pesan teks="Belum ada data presensi yang bisa diringkas." />;
  return (
    <>
      <View className="flex-row gap-3">
        <StatCard label="Kehadiran" value={`${d.persentase}%`} sub={`${d.hadir} dari ${d.hariAktif} hari berjalan`} />
        <StatCard label="Hadir" value={d.hadir} sub="termasuk terlambat" />
      </View>
      <View className="flex-row gap-3">
        <StatCard label="Terlambat" value={`${d.terlambat}x`} />
        <StatCard label="Izin" value={d.izin} sub={d.menunggu ? `${d.menunggu} menunggu persetujuan` : undefined} />
      </View>
      <View className="flex-row gap-3">
        <StatCard label="Sakit" value={d.sakit} />
        <StatCard label="Alfa" value={d.alfa} />
      </View>
      <DaftarTanggal judul="Tanggal Alfa" tanggal={d.tanggalTidakHadir} />
      <DaftarTanggal judul="Tanggal Terlambat" tanggal={d.tanggalTerlambat} />
    </>
  );
}

function RingkasanKelasSaya({ year, month }: { year: number; month: number }) {
  const isi = useBagian<Kelas>(`ringkasan-kelas:${year}:${month}`, () => api.ringkasanKelas(year, month));
  if (!isi) return <Memuat />;
  if (isi.galat || !isi.data) return <Pesan teks={isi.galat || "Gagal memuat ringkasan."} galat />;
  const d = isi.data;
  return (
    <>
      <View className="flex-row gap-3">
        <StatCard label="Rata-rata Kehadiran" value={`${d.rataKehadiran}%`} sub={`${d.hariAktif} hari berjalan`} />
        <StatCard label="Siswa" value={d.siswa.length} sub={d.kelas.length ? `Kelas ${d.kelas.join(", ")}` : undefined} />
      </View>
      {d.siswa.length === 0 ? <Pesan teks="Belum ada siswa di kelas ini." /> : d.siswa.map((s) => (
        <Card key={s.id} padding="md">
          <View className="flex-row items-center justify-between gap-3">
            <Text className="flex-1 text-sm font-semibold text-foreground">{s.nama}</Text>
            <Text className="text-sm font-bold text-primary">{s.persentase}%</Text>
          </View>
          <Text className="text-xs text-muted-foreground mt-1">Hadir {s.hadir} · Terlambat {s.terlambat} · Izin {s.izin} · Sakit {s.sakit} · Alfa {s.alfa}</Text>
        </Card>
      ))}
    </>
  );
}

type Bagian = "sekolah" | "kelas" | "saya";
const LABEL_BAGIAN: Record<Bagian, string> = { sekolah: "Sekolah", kelas: "Kelas Saya", saya: "Saya" };

// Isinya mengikuti hak dari server: pengelola melihat sekolah, wali kelas/pendamping melihat kelasnya,
// semua orang melihat dirinya sendiri; orang tua melihat anaknya.
export function RingkasanScreen({ role }: { role: RoleName }) {
  const orangTua = role === "Orang Tua";
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [bagian, setBagian] = useState<Bagian[] | null>(null);
  const [aktif, setAktif] = useState(0);
  const [anak, setAnak] = useState<ChildOption[] | null>(null);
  const [idAnak, setIdAnak] = useState<number | null>(null);
  const [galat, setGalat] = useState("");

  useLayoutEffect(() => {
    if (orangTua) {
      void segar("anak-daftar", () => api.myChildren(), (res: any) => {
        if (!res.success) { setGalat(res.message ?? "Gagal memuat data anak."); return; }
        setAnak(res.data);
        setIdAnak((lama) => pilihAnak(res.data, lama));
      });
    } else {
      void segar("ringkasan-akses", () => api.ringkasanAkses(), (res: any) => {
        if (!res.success) { setGalat(res.message ?? "Gagal memuat ringkasan."); return; }
        setBagian([res.data.sekolah && "sekolah", res.data.kelas && "kelas", res.data.diri && "saya"].filter(Boolean) as Bagian[]);
      });
    }
  }, [orangTua]);

  const isiBagian = (b: Bagian) =>
    b === "sekolah" ? <RingkasanSekolah role={role} year={year} month={month} />
      : b === "kelas" ? <RingkasanKelasSaya year={year} month={month} />
        : <RingkasanOrang year={year} month={month} />;
  const urutan = bagian ?? [];
  const posisi = Math.min(aktif, Math.max(0, urutan.length - 1));

  return (
    <GayaRata.Provider value>
      <View className="flex-1 bg-background">
        {orangTua && anak ? <View className="px-4"><ChildSwitcher children={anak} activeId={idAnak} onChange={setIdAnak} /></View> : null}
        {urutan.length > 1 ? <TabRata tab={urutan.map((b) => ({ label: LABEL_BAGIAN[b] }))} aktif={posisi} onPilih={setAktif} /> : null}
        <View className="flex-row gap-2.5 px-4 py-2">
          <View className="flex-1">
            <SimplePicker value={String(month)} options={BULAN.map((b, i) => ({ value: String(i + 1), label: b }))} onChange={(v) => setMonth(Number(v))} />
          </View>
          <View className="flex-1">
            <SimplePicker value={String(year)} options={[now.getFullYear() - 1, now.getFullYear()].map((y) => ({ value: String(y), label: String(y) }))} onChange={(v) => setYear(Number(v))} />
          </View>
        </View>
        {galat ? <Pesan teks={galat} galat />
          : orangTua
            ? (!anak ? <Memuat /> : <Halaman>{idAnak ? <RingkasanOrang year={year} month={month} studentCacheId={idAnak} /> : <Pesan teks="Belum ada anak yang tertaut ke akun ini." />}</Halaman>)
            : !bagian ? <Memuat />
              : urutan.length === 0 ? <Pesan teks="Akun ini belum tertaut ke data presensi." />
                : urutan.length === 1 ? <Halaman>{isiBagian(urutan[0])}</Halaman>
                  : <PanelGeser aktif={posisi} onPilih={setAktif} panel={urutan.map((b) => <Halaman key={b}>{isiBagian(b)}</Halaman>)} />}
      </View>
    </GayaRata.Provider>
  );
}
