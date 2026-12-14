import { segar } from "../../services/simpananData";
import React, { useState, useLayoutEffect } from "react";
import { View, Text, ActivityIndicator, Pressable } from "react-native";
import { AlertCircle, ChevronDown, Award } from "lucide-react-native";
import { Card } from "../ui/Card";
import { PanelGeser, TabRata } from "../ui/PanelGeser";
import { Badge } from "../ui/Badge";
import { api } from "../../services/api";
import { useThemeColors } from "../../context/ThemeContext";
import { LABEL_SEMESTER, formatNilai, warnaPredikat } from "../../utils/nilaiRaport";

interface PeriodeOpsi { tahunSourceId: number; tahunNama: string; semester: "ganjil" | "genap" }
interface MapelNilai {
  mapelSourceId: number; nama: string; kkm: number; nilaiAkhir: number | null; predikat: string | null; tuntas: boolean | null;
  komponen: { kode: string; nama: string; bobot: number; nilai: number | null }[];
}
interface HasilAnak {
  anak: { id: number; nama: string };
  periode: PeriodeOpsi | null;
  periodeTersedia: PeriodeOpsi[];
  mapel: MapelNilai[];
  sikap: { grade: string; label: string; catatan: string | null } | null;
}

const WARNA_SIKAP: Record<string, "success" | "info" | "warning" | "error"> = {
  sangat_baik: "success", baik: "info", cukup: "warning", perlu_bimbingan: "error",
};

// Nilai anak untuk orang tua (2026-10-02) - port native dari webview SiswaNilaiScreen.tsx.
// Hanya menampilkan lembar yang SUDAH diterbitkan guru/wali kelas - draf & jadwal yang belum
// tiba tidak pernah dikirim server ke sini. Dirender di dalam ScrollView NilaiAnakScreen
// (bersama ChildSwitcher, di-key per anak), jadi layar ini TIDAK punya scroll vertikal sendiri.
function useRaport(studentCacheId: number, periode: PeriodeOpsi | null, perlu = true) {
  const [memuat, setMemuat] = useState(true);
  const [mati, setMati] = useState(false);
  const [error, setError] = useState("");
  const [hasil, setHasil] = useState<HasilAnak | null>(null);

  useLayoutEffect(() => {
    if (!perlu) return;
    let batal = false;
    segar(`raport:${studentCacheId}:${periode?.tahunSourceId}:${periode?.semester}`, () => api.raportAnak(studentCacheId, periode?.tahunSourceId, periode?.semester), (res: any) => {
      if (batal) return;
      if (!res?.success) {
        if (res?.code === "RAPORT_NONAKTIF") setMati(true);
        else setError(res?.message ?? "Gagal memuat nilai.");
      } else {
        setError("");
        setHasil(res.data);
      }
      setMemuat(false);
    }).catch(() => { if (!batal) { setError("Gagal memuat nilai. Periksa koneksi internet."); setMemuat(false); } });
    return () => { batal = true; };
  }, [studentCacheId, periode?.tahunSourceId, periode?.semester, perlu]);

  return { memuat: memuat && !hasil, mati, error, hasil };
}

function Galat({ pesan }: { pesan: string }) {
  return (
    <Card padding="md"><View className="flex-row items-start gap-2.5">
      <AlertCircle size={16} color="#dc2626" /><Text className="text-sm text-foreground flex-1">{pesan}</Text>
    </View></Card>
  );
}

function IsiRaport({ hasil }: { hasil: HasilAnak }) {
  const colors = useThemeColors();
  const [terbuka, setTerbuka] = useState<number | null>(null);
  return (
    <>
      {hasil.sikap && (
        <Card padding="md" className="gap-1.5">
          <View className="flex-row items-center justify-between gap-2">
            <Text className="text-sm font-semibold text-foreground">Nilai Sikap</Text>
            <Badge variant={WARNA_SIKAP[hasil.sikap.grade] ?? "muted"}>{hasil.sikap.label}</Badge>
          </View>
          {hasil.sikap.catatan ? <Text className="text-sm text-muted-foreground leading-5">{hasil.sikap.catatan}</Text> : null}
        </Card>
      )}

      {hasil.mapel.length === 0 && !hasil.sikap && <Text className="text-sm text-muted-foreground">Belum ada nilai pada periode ini.</Text>}
      {hasil.mapel.map((m) => {
        const buka = terbuka === m.mapelSourceId;
        return (
          <Card key={m.mapelSourceId} padding="none">
            <Pressable onPress={() => setTerbuka(buka ? null : m.mapelSourceId)} className="flex-row items-center justify-between gap-3 p-4">
              <View className="flex-1">
                <Text className="text-sm font-semibold text-foreground" numberOfLines={1}>{m.nama}</Text>
                <Text className="text-xs text-muted-foreground">
                  {m.nilaiAkhir === null ? "Nilai akhir belum lengkap" : m.tuntas ? `Tuntas (KKM ${m.kkm})` : `Di bawah KKM ${m.kkm}`}
                </Text>
              </View>
              <View className="flex-row items-center gap-2">
                <View className="items-end">
                  <Text className={`text-lg font-bold leading-6 ${warnaPredikat(m.predikat)}`}>{formatNilai(m.nilaiAkhir)}</Text>
                  {m.predikat ? <Text className={`text-[11px] font-medium ${warnaPredikat(m.predikat)}`}>Predikat {m.predikat}</Text> : null}
                </View>
                <View style={{ transform: [{ rotate: buka ? "180deg" : "0deg" }] }}><ChevronDown size={16} color={colors.mutedForeground} /></View>
              </View>
            </Pressable>
            {buka && (
              <View className="px-4 pb-4 pt-3 border-t border-border gap-1.5">
                {m.komponen.map((k) => (
                  <View key={k.kode} className="flex-row justify-between gap-3">
                    <Text className="text-sm text-foreground flex-1">{k.nama} <Text className="text-muted-foreground text-xs">({k.bobot}%)</Text></Text>
                    <Text className="text-sm text-foreground">{formatNilai(k.nilai)}</Text>
                  </View>
                ))}
              </View>
            )}
          </Card>
        );
      })}
    </>
  );
}

// One swipe page per period. The period already fetched by the parent is passed in, the others load themselves.
function HalamanPeriode({ studentCacheId, periode, sudah }: { studentCacheId: number; periode: PeriodeOpsi; sudah: HasilAnak | null }) {
  const colors = useThemeColors();
  const r = useRaport(studentCacheId, periode, sudah === null);
  const hasil = sudah ?? r.hasil;
  return (
    <View className="px-4 pt-1 gap-1">
      {hasil ? <IsiRaport hasil={hasil} />
        : r.error ? <Galat pesan={r.error} />
        : <View className="items-center justify-center py-12"><ActivityIndicator color={colors.primary} /></View>}
    </View>
  );
}

export function SiswaNilaiScreen({ studentCacheId, studentNama }: { studentCacheId: number; studentNama: string }) {
  const colors = useThemeColors();
  const { memuat, mati, error, hasil } = useRaport(studentCacheId, null);
  const [pilih, setPilih] = useState<number | null>(null);

  if (memuat) {
    return <View className="items-center justify-center py-12"><ActivityIndicator color={colors.primary} /></View>;
  }
  if (mati) {
    return (
      <View className="items-center justify-center gap-3 px-8 py-12">
        <Award size={32} color={colors.mutedForeground} />
        <Text className="text-sm text-muted-foreground text-center">Fitur nilai belum tersedia. Akan muncul di sini setelah diaktifkan sekolah.</Text>
      </View>
    );
  }
  if (error && !hasil) return <Galat pesan={error} />;
  if (!hasil || !hasil.periode) {
    return (
      <View className="items-center justify-center gap-3 px-8 py-12">
        <View className="w-16 h-16 rounded-md bg-primary/10 items-center justify-center"><Award size={30} color={colors.primary} /></View>
        <Text className="text-base font-semibold text-foreground text-center">Belum Ada Nilai</Text>
        <Text className="text-sm text-muted-foreground text-center leading-5">
          Nilai {studentNama} akan muncul di sini setelah diterbitkan oleh guru atau wali kelas. Anda akan mendapat notifikasi.
        </Text>
      </View>
    );
  }

  const periode = hasil.periodeTersedia;
  const bawaan = hasil.periode;
  const sama = (p: PeriodeOpsi) => p.tahunSourceId === bawaan.tahunSourceId && p.semester === bawaan.semester;
  const posisi = pilih ?? Math.max(0, periode.findIndex(sama));
  if (periode.length <= 1) {
    return (
      <View className="gap-1">
        <Text className="text-xs text-muted-foreground">Tahun ajaran {bawaan.tahunNama} · Semester {LABEL_SEMESTER[bawaan.semester]}</Text>
        <IsiRaport hasil={hasil} />
      </View>
    );
  }
  return (
    <View className="-mx-4">
      <TabRata tab={periode.map((p) => ({ label: p.tahunNama, sub: `Semester ${LABEL_SEMESTER[p.semester]}` }))} aktif={posisi} onPilih={setPilih} />
      <PanelGeser ikutIsi aktif={posisi} onPilih={setPilih} panel={periode.map((p) => (
        <HalamanPeriode key={`${p.tahunSourceId}-${p.semester}`} studentCacheId={studentCacheId} periode={p} sudah={sama(p) ? hasil : null} />
      ))} />
    </View>
  );
}
