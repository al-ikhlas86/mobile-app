import { segar } from "../../services/simpananData";
import React, { useEffect, useMemo, useState, useLayoutEffect } from "react";
import { View, Text, ActivityIndicator, Pressable } from "react-native";
import { Receipt, AlertCircle, ChevronDown } from "lucide-react-native";
import { Card } from "../ui/Card";
import { api } from "../../services/api";
import { useThemeColors } from "../../context/ThemeContext";
import { formatRupiah, formatTanggal, formatPeriodeBulan, formatWaktuPerbarui, tahunAjaranDariPeriode, tahunAjaranBerjalan } from "../../utils/keuanganFormat";
import { GayaRata } from "../ui/GayaRata";
import { Halaman, PanelGeser, TabRata } from "../ui/PanelGeser";

interface Baris { nama: string; bagian: string; jumlah: number; qty: number | null }
interface Slip {
  id: string; periode: string; nomor_slip: string | null; hari_masuk: number | null; tanggal_bayar: string | null;
  pendapatan: Baris[]; potongan: Baris[]; total_pendapatan: number; total_potongan: number; gaji_bersih: number; diperbarui: string;
}

// Slip Gaji guru/pegawai (2026-10-01) - port dari webview (SlipGajiScreen.tsx).
// Hanya slip yang SUDAH DIBAYAR yang pernah dikirim aplikasi Keuangan, dan
// endpoint server dibatasi ke pemilik akun sendiri. Semua slip tersimpan di server; layar
// menampilkan PER TAHUN AJARAN (Juli-Juni) - default tahun ajaran berjalan, yang lama dipilih
// lewat chip di atas daftar.
export function SlipGajiScreen() {
  const colors = useThemeColors();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [slips, setSlips] = useState<Slip[]>([]);
  // Open slip per academic year; a year not touched yet shows its newest one, so a swipe never shifts the content.
  const [terbuka, setTerbuka] = useState<Record<string, string | null>>({});
  const [tahunAjaran, setTahunAjaran] = useState<string | null>(null);

  useLayoutEffect(() => {
    let batal = false;
    segar("slip", () => api.keuanganSlip(), (res: any) => {
      if (batal) return;
      if (!res?.success) { setError(res?.message ?? "Gagal memuat slip gaji."); setLoading(false); return; }
      const urut = ([...(res.data ?? [])] as Slip[]).sort((a, b) => b.periode.localeCompare(a.periode));
      setSlips(urut);
      // Default: tahun ajaran berjalan kalau punya slip, kalau tidak -> tahun ajaran terbaru yang punya slip.
      const daftar = [...new Set(urut.map((x) => tahunAjaranDariPeriode(x.periode)))];
      const awal = daftar.includes(tahunAjaranBerjalan()) ? tahunAjaranBerjalan() : (daftar[0] ?? null);
      setTahunAjaran(awal);
      setLoading(false);
    }).catch(() => { if (!batal) { setError("Gagal memuat slip gaji. Periksa koneksi internet."); setLoading(false); } });
    return () => { batal = true; };
  }, []);

  const daftarTahun = useMemo(() => {
    const hitung = new Map<string, number>();
    slips.forEach((x) => hitung.set(tahunAjaranDariPeriode(x.periode), (hitung.get(tahunAjaranDariPeriode(x.periode)) ?? 0) + 1));
    return [...hitung.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [slips]);

  if (loading) {
    return <View className="flex-1 items-center justify-center bg-background"><ActivityIndicator color={colors.primary} /></View>;
  }
  if (error) {
    return (
      <View className="flex-1 bg-background p-4">
        <Card><View className="flex-row items-start gap-2.5">
          <AlertCircle size={16} color="#dc2626" /><Text className="text-sm text-foreground flex-1">{error}</Text>
        </View></Card>
      </View>
    );
  }
  if (slips.length === 0) {
    return (
      <View className="flex-1 items-center justify-center bg-background gap-4 px-8">
        <View className="w-20 h-20 rounded-md bg-primary/10 items-center justify-center"><Receipt size={36} color={colors.primary} /></View>
        <View>
          <Text className="text-lg font-bold text-foreground text-center">Belum Ada Slip Gaji</Text>
          <Text className="text-sm text-muted-foreground mt-2 text-center">Slip gaji muncul di sini setelah gaji bulan tersebut dibayarkan oleh bagian keuangan sekolah.</Text>
        </View>
      </View>
    );
  }

  const daftarSlip = (ta: string) => {
    const tampil = slips.filter((x) => tahunAjaranDariPeriode(x.periode) === ta);
    const dibuka = ta in terbuka ? terbuka[ta] : (tampil[0]?.id ?? null);
    return (
      <Halaman key={ta}>
        {tampil.map((s) => {
        const buka = dibuka === s.id;
        return (
          <Card key={s.id} padding="none">
            <Pressable onPress={() => setTerbuka((t) => ({ ...t, [ta]: buka ? null : s.id }))} className="flex-row items-center justify-between gap-3 p-4">
              <View>
                <Text className="text-sm font-semibold text-foreground">{formatPeriodeBulan(s.periode)}</Text>
                <Text className="text-xs text-muted-foreground">Dibayar {formatTanggal(s.tanggal_bayar)}</Text>
              </View>
              <View className="flex-row items-center gap-2">
                <Text className="text-sm font-bold text-green-600 dark:text-green-400">{formatRupiah(s.gaji_bersih)}</Text>
                <View style={{ transform: [{ rotate: buka ? "180deg" : "0deg" }] }}><ChevronDown size={16} color={colors.mutedForeground ?? "#6b7280"} /></View>
              </View>
            </Pressable>
            {buka && (
              <View className="px-4 pb-4 pt-3 border-t border-border" style={{ gap: 16 }}>
                {s.nomor_slip ? <Text className="text-[11px] text-muted-foreground">No. slip {s.nomor_slip}{s.hari_masuk != null ? ` · ${s.hari_masuk} hari masuk` : ""}</Text> : null}
                <Bagian judul="Pendapatan" baris={s.pendapatan} total={s.total_pendapatan} />
                {s.potongan.length > 0 && <Bagian judul="Potongan" baris={s.potongan} total={s.total_potongan} negatif />}
                <View className="flex-row justify-between items-center rounded-md bg-primary/10 px-3 py-2.5">
                  <Text className="text-sm font-semibold text-foreground">Gaji bersih</Text>
                  <Text className="text-sm font-bold text-foreground">{formatRupiah(s.gaji_bersih)}</Text>
                </View>
                <Text className="text-[11px] text-muted-foreground">Data dari bagian keuangan sekolah · diperbarui {formatWaktuPerbarui(s.diperbarui)}</Text>
              </View>
            )}
          </Card>
        );
        })}
      </Halaman>
    );
  };
  const posisi = Math.max(0, daftarTahun.findIndex(([ta]) => ta === tahunAjaran));
  const pilihTahun = (i: number) => setTahunAjaran(daftarTahun[i][0]);

  return (
    <GayaRata.Provider value>
    <View className="flex-1 bg-background">
      {daftarTahun.length > 1 ? (
        <>
          <TabRata tab={daftarTahun.map(([ta, jumlah]) => ({ label: ta, sub: `${jumlah} slip` }))} aktif={posisi} onPilih={pilihTahun} />
          <PanelGeser aktif={posisi} onPilih={pilihTahun} panel={daftarTahun.map(([ta]) => daftarSlip(ta))} />
        </>
      ) : daftarSlip(daftarTahun[0][0])}
    </View>
    </GayaRata.Provider>
  );
}

function Bagian({ judul, baris, total, negatif = false }: { judul: string; baris: Baris[]; total: number; negatif?: boolean }) {
  return (
    <View>
      <Text className="text-xs font-semibold text-muted-foreground mb-1.5">{judul}</Text>
      <View style={{ gap: 6 }}>
        {baris.map((b, i) => (
          <View key={`${b.nama}-${i}`} className="flex-row justify-between gap-3">
            <Text className="text-sm text-foreground flex-1">{b.nama}{b.qty != null && b.qty !== 0 ? <Text className="text-muted-foreground"> × {b.qty}</Text> : null}</Text>
            <Text className={`text-sm ${negatif ? "text-red-600 dark:text-red-400" : "text-foreground"}`}>{negatif ? "−" : ""}{formatRupiah(b.jumlah)}</Text>
          </View>
        ))}
      </View>
      <View className="flex-row justify-between border-t border-border mt-2 pt-2">
        <Text className="text-sm font-semibold text-foreground">Total {judul.toLowerCase()}</Text>
        <Text className="text-sm font-semibold text-foreground">{formatRupiah(total)}</Text>
      </View>
    </View>
  );
}
