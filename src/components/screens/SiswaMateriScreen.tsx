import { segar } from "../../services/simpananData";
import { useBertahap } from "../ui/useBertahap";
import React, { useEffect, useRef, useState, useLayoutEffect } from "react";
import { View, Text, ActivityIndicator, Pressable } from "react-native";
import { bukaBerkas } from "../../services/bukaBerkas";
import { BookOpen, Paperclip, AlertCircle, ChevronRight, ArrowLeft } from "lucide-react-native";
import { Card } from "../ui/Card";
import { SimplePicker } from "../ui/SimplePicker";
import { KomentarPribadiLipat } from "./KomentarPribadi";
import { ItemKelasHalaman } from "./ItemKelasHalaman";
import { type KunciKelas, kunciMapelFilter } from "./kelasTypes";
import { api, API_URL } from "../../services/api";
import { useThemeColors } from "../../context/ThemeContext";

// Batas & format SAMA PERSIS dgn SiswaTugasScreen.tsx/TugasAnakScreen.tsx
// (dipakai ulang cuma utk lampiran materi, view-only di layar ini).
function formatUkuranBerkas(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function formatDateFull(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

interface MateriRow {
  id: number;
  judul: string;
  deskripsi: string | null;
  tanggal: string;
  guru_nama: string;
  mata_pelajaran_source_id: number | null;
  mata_pelajaran_nama: string | null;
  lampiran_filename: string | null;
  lampiran_nama_asli: string | null;
  lampiran_ukuran: number | null;
  baru?: number | boolean | null; // belum pernah dibuka akun ini (tanda Baru)
}

interface MapelOption {
  value: string;
  label: string;
}

interface Props {
  studentCacheId: number;
  studentNama: string;
  kelasNama: string | null;
}

// Materi pembelajaran sisi siswa - VIEW ONLY, tanpa form isi jawaban/tombol
// kumpul (materi bukan sesuatu yg dikumpulkan, beda dgn SiswaTugasScreen).
// Port native dari webview SiswaMateriScreen.tsx (2026-09-24) -
// studentCacheId dari PROP (dikelola shell AkademikSiswaScreen), bukan
// ChildSwitcher/myChildren() sendiri di file ini.
export function SiswaMateriScreen({ studentCacheId, studentNama, kelasNama, kunci, bukaAwalId, onHalaman }: Props & { kunci?: KunciKelas; bukaAwalId?: number; fokusKomentar?: boolean; onHalaman?: (buka: boolean) => void }) {
  // allMateri = hasil fetch TANPA filter mapel, dipakai HANYA utk membangun
  // opsi dropdown (tidak ada endpoint daftar mapel terpisah sisi siswa).
  // materiList = data yang benar2 ditampilkan, hasil fetch dgn filter aktif.
  const [allMateri, setAllMateri] = useState<MateriRow[]>([]);
  const [materiList, setMateriList] = useState<MateriRow[]>([]);
  const batas = useBertahap(materiList.length);
  const [mapelFilter, setMapelFilter] = useState(kunci ? kunciMapelFilter(kunci) : "all");
  // Di dalam halaman kelas: daftar ringkas yang bisa diklik -> halaman detail satu materi (seperti Google Classroom).
  const [bukaId, setBukaId] = useState<number | null>(bukaAwalId ?? null);
  useEffect(() => () => onHalaman?.(false), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  // Halaman item dianggap terbuka selama memuat atau bila itemnya ada. Bila id yang diminta tidak ada di daftar ini (mis. sisa dari tab Materi/Tugas lain),
  // dikembalikan ke daftar supaya banner kelas tidak ikut tersembunyi dan daftar tidak tampak kosong.
  useEffect(() => {
if (!kunci || bukaId === null) { onHalaman?.(false); return; }
if (loading) { onHalaman?.(true); return; }
if (materiList.some((x) => x.id === bukaId)) { onHalaman?.(true); return; }
setBukaId(null);
onHalaman?.(false);
  }, [bukaId, loading, materiList]); // eslint-disable-line react-hooks/exhaustive-deps

  const sudahDicatat = useRef(new Set<number>());
  // Membuka tugas/materi yang masih bertanda Baru: catat di server dan hilangkan tandanya di daftar (lencana Akademik ikut turun saat polling berikutnya).
  useEffect(() => {
if (bukaId === null || loading) return;
const it = materiList.find((x) => x.id === bukaId);
if (!it || sudahDicatat.current.has(bukaId)) return;
sudahDicatat.current.add(bukaId); // sekali per id; juga untuk item lama tanpa tanda Baru (notifikasinya perlu ikut terbaca)
const tandai = (l: MateriRow[]) => l.map((x) => (x.id === bukaId ? { ...x, baru: 0 } : x));
setMateriList(tandai); setAllMateri(tandai);
void api.tugasDibuka(bukaId);
  }, [bukaId, loading, materiList]); // eslint-disable-line react-hooks/exhaustive-deps
  const colors = useThemeColors();
  const urutanSaring = useRef(0);

  useLayoutEffect(() => {
(async () => {
  setLoading(true);
  setError("");
  setMapelFilter("all");
  const n = ++urutanSaring.current;
  await segar(`materi:${studentCacheId}`, () => api.tugasAnak(studentCacheId, { jenis: "materi" }), (res: any) => {
  if (res.success) {
setAllMateri(res.data);
if (n === urutanSaring.current) setMateriList(res.data); // saringan sudah diganti: daftar tersaring yang dipakai
  } else {
setError(res.message ?? "Gagal memuat materi.");
  }
  setLoading(false);
});
})();
  }, [studentCacheId]);

  async function handleFilterChange(v: string) {
    setMapelFilter(v);
    setLoading(true);
    setError("");
    const n = ++urutanSaring.current;
    const mataPelajaranSourceId = v === "all" ? undefined : v === "null" ? null : Number(v);
    await segar(v === "all" ? `materi:${studentCacheId}` : `materi:${studentCacheId}:${v}`, () => api.tugasAnak(studentCacheId, { jenis: "materi", mataPelajaranSourceId }), (res: any) => {
      if (n !== urutanSaring.current) return;
      setLoading(false);
      if (res.success) setMateriList(res.data);
      else setError(res.message ?? "Gagal memuat materi.");
    });
  }

  // Pasangan unik {source_id, nama} dari data TANPA filter - source_id null
  // (mapel "Umum", tanpa mapel tertentu) dipetakan ke key khusus "null".
  const mapelMap = new Map<string, string>();
  for (const m of allMateri) {
const key = m.mata_pelajaran_source_id === null ? "null" : String(m.mata_pelajaran_source_id);
if (!mapelMap.has(key)) mapelMap.set(key, m.mata_pelajaran_nama ?? "Umum");
  }
  const mapelOptions: MapelOption[] = [
{ value: "all", label: "Semua Mata Pelajaran" },
...Array.from(mapelMap.entries()).map(([value, label]) => ({ value, label })),
  ];

  if (loading && allMateri.length === 0) {
return (
  <View className="items-center justify-center py-12">
<ActivityIndicator color={colors.primary} />
  </View>
);
  }

  if (error) {
return (
  <View className="items-center justify-center gap-3 px-8 py-12">
<AlertCircle size={32} color={colors.mutedForeground} />
<Text className="text-sm text-muted-foreground text-center">{error}</Text>
  </View>
);
  }

const itemBuka = kunci && bukaId !== null ? materiList.find((x) => x.id === bukaId) : undefined;
if (itemBuka) {
  return (
<ItemKelasHalaman item={{ ...itemBuka, jenis: "materi" }} studentCacheId={studentCacheId} onKembali={() => { setBukaId(null); }} />
  );
}
  return (
<View className="gap-3">
  {!kunci ? (<Text className="text-xs text-muted-foreground -mt-1">
Materi pembelajaran untuk kelas {kelasNama ?? "-"} ({studentNama}).
  </Text>) : null}

  {mapelOptions.length > 1 && !kunci && (
<SimplePicker value={mapelFilter} options={mapelOptions} onChange={handleFilterChange} placeholder="Mata Pelajaran" />
  )}

  {materiList.length === 0 ? (
<Text className="text-sm text-muted-foreground text-center py-8">Belum ada materi untuk kelas ini.</Text>
  ) : kunci && bukaId === null ? (
<View className="rounded-2xl bg-card border border-border overflow-hidden px-3">
  {materiList.slice(0, batas).map((m) => (
<Pressable key={m.id} onPress={() => setBukaId(m.id)} accessibilityRole="button" className="flex-row items-center gap-3 px-1 py-2.5 border-b border-border">
  <View className="w-10 h-10 rounded-full bg-primary items-center justify-center"><BookOpen size={18} color={colors.primaryForeground} /></View>
  <View className="flex-1">
<Text numberOfLines={1} className={`text-[15px] text-foreground ${m.baru ? "font-semibold" : ""}`}>{m.judul}</Text>
<Text numberOfLines={1} className="text-xs text-muted-foreground">{`Diposting ${new Date(String(m.tanggal).slice(0, 10) + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })}`}</Text>
  </View>
  {m.baru ? <View className="rounded-full bg-primary px-2 py-0.5"><Text className="text-[10px] font-medium text-primary-foreground">Baru</Text></View> : null}
</Pressable>
  ))}
</View>
  ) : (
<View className="gap-3">
  {kunci && bukaId !== null ? (
<Pressable onPress={() => setBukaId(null)} hitSlop={8} className="flex-row items-center gap-1.5 self-start">
  <ArrowLeft size={15} color={colors.primary} /><Text className="text-sm font-medium text-primary">Kembali ke daftar</Text>
</Pressable>
  ) : null}
  {(kunci && bukaId !== null ? materiList.filter((x) => x.id === bukaId) : materiList.slice(0, batas)).map((m) => (
<React.Fragment key={m.id}>
<Card padding="md">
  <View className="flex-row items-center gap-1.5 mb-1">
<BookOpen size={15} color={colors.primary} />
<Text className="text-sm font-semibold text-foreground flex-1">{m.judul}</Text>
  </View>
  <Text className="text-xs text-muted-foreground mb-2">
{m.guru_nama}
{m.mata_pelajaran_nama ? ` · ${m.mata_pelajaran_nama}` : ""} · {formatDateFull(m.tanggal)}
  </Text>
  {!!m.deskripsi && <Text className="text-sm text-foreground mb-3">{m.deskripsi}</Text>}

  {m.lampiran_filename && (
<Pressable
  onPress={() => bukaBerkas(`${API_URL}/uploads/tugas/${m.lampiran_filename}`, { nama: m.lampiran_nama_asli })}
  className="flex-row items-center gap-2 bg-muted rounded-xl px-3 py-2 self-start"
>
  <Paperclip size={14} color={colors.primary} />
  <Text className="text-xs font-medium text-primary underline" numberOfLines={1}>{m.lampiran_nama_asli}</Text>
  {typeof m.lampiran_ukuran === "number" && (
<Text className="text-[10px] text-muted-foreground">({formatUkuranBerkas(m.lampiran_ukuran)})</Text>
  )}
</Pressable>
  )}
</Card>
</React.Fragment>
  ))}
</View>
  )}
</View>
  );
}
