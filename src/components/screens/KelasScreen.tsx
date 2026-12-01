// KELAS ala Google Classroom (2026-12-01) - port native dari webview (src/app/components/screens/KelasScreen.tsx).
// Menggantikan tab "Materi" dan "Tugas" di menu Akademik: daftar kartu kelas berwarna -> halaman kelas dengan tab Aliran | Tugas kelas |
// Orang | Nilai (guru). Tugas/materi ada DI DALAM tiap kelas: layar lama dikunci ke satu kelas lewat prop `kunci`. Data: backend routes/kelas.js.
// Guru: layar mengatur ScrollView sendiri. Orang tua: dipasang di dalam ScrollView milik AkademikSiswaScreen, jadi di sini hanya View biasa.
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { View, Text, Pressable, ScrollView, ActivityIndicator, Alert, Modal, StyleSheet } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { ArrowLeft, Archive, ArchiveRestore, BookOpen, ClipboardList, GraduationCap, MoreVertical } from "lucide-react-native";
import { api } from "../../services/api";
import { GuruTugasScreen } from "./GuruTugasScreen";
import { GuruMateriScreen } from "./GuruMateriScreen";
import { SiswaTugasScreen } from "./SiswaTugasScreen";
import { SiswaMateriScreen } from "./SiswaMateriScreen";
import { TEMA_KELAS, type KelasItem, type KunciKelas } from "./kelasTypes";
import { useThemeColors } from "../../context/ThemeContext";

interface Props {
  mode: "guru" | "ortu";
  studentCacheId?: number;
  studentNama?: string;
  kelasNama?: string | null;
}

interface FeedItem {
  id: number;
  jenis: "tugas" | "materi";
  judul: string;
  tanggal: string;
  deadline: string | null;
  deadline_jam: string | null;
  jumlah_selesai?: number;
  jumlah_dinilai?: number;
  status_pengerjaan?: string;
  nilai?: string | null;
  guru_nama?: string;
}

const kunciDari = (k: KelasItem): KunciKelas => ({ kelasId: k.kelasId, mataPelajaranSourceId: k.mataPelajaranSourceId });
const tglPendek = (s: string) => new Date(s.slice(0, 10) + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "short" });
const hariIni = () => new Date().toLocaleDateString("sv-SE");
const temaDari = (k: KelasItem) => TEMA_KELAS[k.tema % TEMA_KELAS.length];

// Latar gradasi + hiasan lingkaran (meniru ilustrasi kartu Google Classroom), digambar dengan react-native-svg.
function LatarTema({ k }: { k: KelasItem }) {
  const t = temaDari(k);
  return (
    <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none" pointerEvents="none">
      <Defs>
        <LinearGradient id={`g${k.tema}`} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={t.dari} />
          <Stop offset="1" stopColor={t.ke} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" fill={`url(#g${k.tema})`} />
      <Circle cx="88%" cy="22%" r="46" fill="#fff" opacity="0.14" />
      <Circle cx="98%" cy="78%" r="34" fill="#fff" opacity="0.12" />
      <Circle cx="72%" cy="96%" r="22" fill="#fff" opacity="0.1" />
    </Svg>
  );
}

function KartuKelas({ k, mode, onBuka, onArsip }: { k: KelasItem; mode: "guru" | "ortu"; onBuka: () => void; onArsip: () => void }) {
  const [menu, setMenu] = useState(false);
  return (
    <View className="rounded-2xl overflow-hidden" style={{ minHeight: 168 }}>
      <LatarTema k={k} />
      <Pressable onPress={onBuka} accessibilityRole="button" accessibilityLabel={`Buka kelas ${k.judul}`} className="px-5 pt-5 pb-4" style={{ minHeight: 168 }}>
        <Text numberOfLines={2} className="text-white text-[22px] leading-7 pr-8">{k.judul}</Text>
        <Text numberOfLines={1} className="text-white/90 text-[13px] mt-1">{k.subjudul}</Text>
        {k.jadwal ? <Text numberOfLines={1} className="text-white/85 text-xs mt-0.5">{k.jadwal}</Text> : null}
        <View className="flex-row items-end justify-between gap-2 mt-auto pt-6">
          <Text numberOfLines={1} className="text-white text-[13px] flex-shrink">{mode === "ortu" ? k.guruNama ?? "" : `${k.jumlahSiswa} siswa`}</Text>
          {mode === "guru" && k.jumlahTugasAktif > 0 ? <Text className="text-white text-[11px] font-medium bg-white/25 rounded-full px-2.5 py-0.5">{k.jumlahTugasAktif} tugas aktif</Text> : null}
          {mode === "ortu" && (k.belumDikerjakan ?? 0) > 0 ? <Text className="text-white text-[11px] font-medium bg-white/25 rounded-full px-2.5 py-0.5">{k.belumDikerjakan} belum dikerjakan</Text> : null}
        </View>
      </Pressable>
      {mode === "guru" ? (
        <Pressable onPress={() => setMenu(true)} accessibilityLabel="Menu kelas" hitSlop={8} className="absolute right-2 top-2 p-2 rounded-full">
          <MoreVertical size={20} color="#fff" />
        </Pressable>
      ) : null}
      <Modal transparent visible={menu} animationType="fade" onRequestClose={() => setMenu(false)}>
        <Pressable onPress={() => setMenu(false)} className="flex-1 bg-black/40 justify-end">
          <View className="bg-card rounded-t-2xl p-2 pb-6">
            <Text className="text-sm font-medium text-foreground px-4 py-3" numberOfLines={1}>{k.judul}</Text>
            <Pressable onPress={() => { setMenu(false); onArsip(); }} className="flex-row items-center gap-3 px-4 py-3">
              {k.diarsipkan ? <ArchiveRestore size={18} color="#6b7280" /> : <Archive size={18} color="#6b7280" />}
              <Text className="text-base text-foreground">{k.diarsipkan ? "Pulihkan kelas" : "Arsipkan kelas"}</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

type TabKelas = "aliran" | "tugas" | "orang" | "nilai";

function useFeed(k: KelasItem, mode: "guru" | "ortu", studentCacheId?: number) {
  const [items, setItems] = useState<FeedItem[] | null>(null);
  useEffect(() => {
    let batal = false;
    (async () => {
      const res = mode === "guru"
        ? await api.tugasMine({ kelasId: k.kelasId, mataPelajaranSourceId: k.mataPelajaranSourceId })
        : await api.tugasAnak(studentCacheId ?? 0, { mataPelajaranSourceId: k.mataPelajaranSourceId });
      if (!batal) setItems(res.success ? (res.data as FeedItem[]) : []);
    })();
    return () => { batal = true; };
  }, [k.kelasId, k.mataPelajaranSourceId, mode, studentCacheId]);
  return items;
}

function Aliran({ k, mode, studentCacheId, onBuka }: { k: KelasItem; mode: "guru" | "ortu"; studentCacheId?: number; onBuka: (t: FeedItem | null) => void }) {
  const items = useFeed(k, mode, studentCacheId);
  const mendatang = useMemo(() => (items ?? [])
    .filter((t) => t.jenis === "tugas" && t.deadline && t.deadline.slice(0, 10) >= hariIni() && t.status_pengerjaan !== "sudah")
    .sort((a, b) => String(a.deadline).localeCompare(String(b.deadline))).slice(0, 4), [items]);
  const urut = useMemo(() => [...(items ?? [])].sort((a, b) => String(b.tanggal).localeCompare(String(a.tanggal))), [items]);
  const t0 = temaDari(k);
  return (
    <View className="gap-3">
      <View className="rounded-2xl border border-border bg-card p-4">
        <Text className="text-sm font-medium text-foreground mb-2">Tenggat mendatang</Text>
        {items === null ? <Text className="text-xs text-muted-foreground">Memuat...</Text> : mendatang.length === 0 ? (
          <Text className="text-xs text-muted-foreground">Hore, tidak ada tugas yang perlu segera dikerjakan!</Text>
        ) : mendatang.map((t) => (
          <Pressable key={t.id} onPress={() => onBuka(t)} className="py-1.5">
            <Text className="text-[11px] text-muted-foreground">Tenggat {tglPendek(String(t.deadline))}{t.deadline_jam ? `, ${String(t.deadline_jam).slice(0, 5)}` : ""}</Text>
            <Text numberOfLines={2} className="text-sm text-foreground">{t.judul}</Text>
          </Pressable>
        ))}
        <Pressable onPress={() => onBuka(null)} className="mt-2"><Text className="text-xs font-medium text-primary">Lihat semua</Text></Pressable>
      </View>
      {items === null ? (
        <View className="flex-row items-center gap-2"><ActivityIndicator size="small" /><Text className="text-sm text-muted-foreground">Memuat aliran kelas...</Text></View>
      ) : urut.length === 0 ? (
        <View className="rounded-2xl border border-dashed border-border p-8">
          <Text className="text-center text-sm text-muted-foreground">Belum ada kegiatan di kelas ini.{mode === "guru" ? ' Buat tugas atau materi pertama di tab "Tugas kelas".' : ""}</Text>
        </View>
      ) : urut.map((t) => (
        <Pressable key={t.id} onPress={() => onBuka(t)} className="rounded-2xl border border-border bg-card p-4 flex-row gap-3">
          <View className="w-10 h-10 rounded-full items-center justify-center" style={{ backgroundColor: t0.dari }}>
            {t.jenis === "tugas" ? <ClipboardList size={18} color="#fff" /> : <BookOpen size={18} color="#fff" />}
          </View>
          <View className="flex-1">
            <Text className="text-sm text-foreground">{mode === "ortu" && t.guru_nama ? t.guru_nama : k.guruNama ?? "Guru"} memposting {t.jenis === "tugas" ? "tugas baru" : "materi baru"}: <Text className="font-medium">{t.judul}</Text></Text>
            <Text className="text-xs text-muted-foreground mt-0.5">{tglPendek(t.tanggal)}{t.jenis === "tugas" && t.deadline ? ` · Tenggat ${tglPendek(t.deadline)}` : ""}</Text>
            {t.jenis === "tugas" && mode === "ortu" ? (
              <Text className={`self-start mt-1.5 text-[11px] rounded-full px-2 py-0.5 overflow-hidden ${t.status_pengerjaan === "sudah" ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800"}`}>
                {t.status_pengerjaan === "sudah" ? (t.nilai ? `Dinilai: ${t.nilai}` : "Sudah dikumpulkan") : "Belum dikerjakan"}
              </Text>
            ) : null}
            {t.jenis === "tugas" && mode === "guru" ? <Text className="text-[11px] text-muted-foreground mt-1">{t.jumlah_selesai ?? 0} dari {k.jumlahSiswa} siswa sudah mengumpulkan</Text> : null}
          </View>
        </Pressable>
      ))}
    </View>
  );
}

function Orang({ k, mode, studentCacheId }: { k: KelasItem; mode: "guru" | "ortu"; studentCacheId?: number }) {
  const [data, setData] = useState<{ guru: string[]; siswa?: { id: number; nama: string }[]; jumlahSiswa: number } | null | "gagal">(null);
  useEffect(() => {
    let batal = false;
    (async () => {
      const res = await api.kelasOrang(k.kelasId, k.mataPelajaranSourceId, mode === "ortu" ? studentCacheId : undefined);
      if (!batal) setData(res.success ? res.data : "gagal");
    })();
    return () => { batal = true; };
  }, [k.kelasId, k.mataPelajaranSourceId, mode, studentCacheId]);
  const warna = temaDari(k).dari;
  const inisial = (n: string) => n.trim().split(/\s+/).slice(0, 2).map((x) => x[0]?.toUpperCase() ?? "").join("");
  if (data === null) return <Text className="text-sm text-muted-foreground">Memuat...</Text>;
  if (data === "gagal") return <Text className="text-sm text-red-600">Gagal memuat daftar orang.</Text>;
  const baris = (nama: string, key: string | number) => (
    <View key={key} className="flex-row items-center gap-3 py-2.5 border-b border-border">
      <View className="w-9 h-9 rounded-full items-center justify-center" style={{ backgroundColor: warna }}><Text className="text-white text-xs font-medium">{inisial(nama)}</Text></View>
      <Text className="text-sm text-foreground flex-1">{nama}</Text>
    </View>
  );
  return (
    <View className="gap-6">
      <View>
        <Text className="text-2xl pb-2 border-b-2" style={{ color: warna, borderColor: warna }}>Guru</Text>
        {data.guru.length ? data.guru.map((g, i) => baris(g, `g${i}`)) : <Text className="py-3 text-sm text-muted-foreground">Belum ada guru tercatat.</Text>}
      </View>
      <View>
        <View className="flex-row items-baseline justify-between pb-2 border-b-2" style={{ borderColor: warna }}>
          <Text className="text-2xl" style={{ color: warna }}>Siswa</Text>
          <Text className="text-sm text-muted-foreground">{data.jumlahSiswa} siswa</Text>
        </View>
        {mode === "guru" && data.siswa
          ? (data.siswa.length ? data.siswa.map((s) => baris(s.nama, s.id)) : <Text className="py-3 text-sm text-muted-foreground">Belum ada siswa.</Text>)
          : <Text className="py-3 text-sm text-muted-foreground">Ada {data.jumlahSiswa} siswa di kelas ini. Nama teman sekelas tidak ditampilkan demi privasi.</Text>}
      </View>
    </View>
  );
}

function Nilai({ k, onBukaTugas }: { k: KelasItem; onBukaTugas: () => void }) {
  const items = useFeed(k, "guru");
  const tugas = (items ?? []).filter((t) => t.jenis === "tugas");
  if (items === null) return <Text className="text-sm text-muted-foreground">Memuat...</Text>;
  if (tugas.length === 0) return <Text className="text-sm text-muted-foreground">Belum ada tugas untuk dinilai.</Text>;
  return (
    <View className="gap-2">
      {tugas.map((t) => {
        const selesai = t.jumlah_selesai ?? 0;
        const persen = k.jumlahSiswa > 0 ? Math.min(100, Math.round((selesai / k.jumlahSiswa) * 100)) : 0;
        return (
          <Pressable key={t.id} onPress={onBukaTugas} className="rounded-xl border border-border bg-card p-3">
            <Text numberOfLines={1} className="text-sm font-medium text-foreground">{t.judul}</Text>
            <Text className="text-xs text-muted-foreground mt-0.5">{selesai}/{k.jumlahSiswa} mengumpulkan · {t.jumlah_dinilai ?? 0} dinilai</Text>
            <View className="h-1.5 rounded-full bg-muted mt-2 overflow-hidden"><View className="h-full rounded-full bg-primary" style={{ width: `${persen}%` }} /></View>
          </Pressable>
        );
      })}
    </View>
  );
}

function DetailKelas({ k, mode, studentCacheId, studentNama, kelasNama, onKembali }: { k: KelasItem; mode: "guru" | "ortu"; onKembali: () => void } & Omit<Props, "mode">) {
  const [tab, setTab] = useState<TabKelas>("aliran");
  const [jenisKerja, setJenisKerja] = useState<"tugas" | "materi">("tugas");
  const [bukaAwal, setBukaAwal] = useState<number | null>(null);
  const kunci = kunciDari(k);
  const tabs: { id: TabKelas; label: string }[] = [
    { id: "aliran", label: "Aliran" }, { id: "tugas", label: "Tugas kelas" }, { id: "orang", label: "Orang" },
    ...(mode === "guru" ? [{ id: "nilai" as TabKelas, label: "Nilai" }] : []),
  ];
  const kepala = (
    <View className="overflow-hidden">
      <LatarTema k={k} />
      <View className="px-4 pt-3">
        <Pressable onPress={onKembali} hitSlop={8} className="flex-row items-center gap-1.5 mb-2 self-start"><ArrowLeft size={16} color="#fff" /><Text className="text-white/90 text-sm">Semua kelas</Text></Pressable>
        <Text className="text-white text-2xl">{k.judul}</Text>
        <Text className="text-white/90 text-sm">{k.subjudul}{k.jadwal ? ` · ${k.jadwal}` : ""}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mt-3">
          {tabs.map((t) => (
            <Pressable key={t.id} onPress={() => setTab(t.id)} accessibilityRole="tab" accessibilityState={{ selected: tab === t.id }} className="px-4 py-2.5" style={{ borderBottomWidth: 3, borderBottomColor: tab === t.id ? "#fff" : "transparent" }}>
              <Text className={`text-sm font-medium ${tab === t.id ? "text-white" : "text-white/75"}`}>{t.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
    </View>
  );
  const pilihJenis = (
    <View className="flex-row gap-2 px-4 pt-3">
      {(["tugas", "materi"] as const).map((j) => (
        <Pressable key={j} onPress={() => setJenisKerja(j)} className={`flex-row items-center gap-1.5 px-4 py-2 rounded-full border ${jenisKerja === j ? "bg-primary border-primary" : "bg-card border-border"}`}>
          {j === "tugas" ? <ClipboardList size={14} color={jenisKerja === j ? "#fff" : "#6b7280"} /> : <BookOpen size={14} color={jenisKerja === j ? "#fff" : "#6b7280"} />}
          <Text className={`text-sm font-medium ${jenisKerja === j ? "text-white" : "text-foreground"}`}>{j === "tugas" ? "Tugas" : "Materi"}</Text>
        </Pressable>
      ))}
    </View>
  );
  const isiTab = () => {
    if (tab === "aliran") return <Aliran k={k} mode={mode} studentCacheId={studentCacheId} onBuka={(t) => { if (t) { setJenisKerja(t.jenis); setBukaAwal(t.id); } else setBukaAwal(null); setTab("tugas"); }} />;
    if (tab === "orang") return <Orang k={k} mode={mode} studentCacheId={studentCacheId} />;
    if (tab === "nilai") return <Nilai k={k} onBukaTugas={() => { setJenisKerja("tugas"); setTab("tugas"); }} />;
    return null;
  };
  const tabTugas = tab === "tugas";
  if (mode === "guru") {
    return (
      <View className="flex-1 bg-background">
        {kepala}
        {tabTugas ? (
          <View className="flex-1">
            {pilihJenis}
            <View className="flex-1">{jenisKerja === "tugas" ? <GuruTugasScreen kunci={kunci} /> : <GuruMateriScreen kunci={kunci} />}</View>
          </View>
        ) : (
          <ScrollView className="flex-1" contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>{isiTab()}</ScrollView>
        )}
      </View>
    );
  }
  return (
    <View className="bg-background rounded-2xl overflow-hidden">
      {kepala}
      {tabTugas ? (
        <View>
          {pilihJenis}
          <View className="p-4">
            {studentCacheId !== undefined ? (jenisKerja === "tugas"
              ? <SiswaTugasScreen key={`t${bukaAwal}`} studentCacheId={studentCacheId} studentNama={studentNama ?? ""} kelasNama={kelasNama ?? null} kunci={kunci} bukaAwalId={bukaAwal ?? undefined} />
              : <SiswaMateriScreen key={`m${bukaAwal}`} studentCacheId={studentCacheId} studentNama={studentNama ?? ""} kelasNama={kelasNama ?? null} kunci={kunci} bukaAwalId={bukaAwal ?? undefined} />) : null}
          </View>
        </View>
      ) : <View className="p-4">{isiTab()}</View>}
    </View>
  );
}

export function KelasScreen({ mode, studentCacheId, studentNama, kelasNama }: Props) {
  const colors = useThemeColors();
  const [arsip, setArsip] = useState(false);
  const [daftar, setDaftar] = useState<KelasItem[] | null>(null);
  const [galat, setGalat] = useState("");
  const [terpilih, setTerpilih] = useState<KelasItem | null>(null);

  const muat = useCallback(async () => {
    setDaftar(null); setGalat("");
    const res = mode === "guru" ? await api.kelasSaya(arsip) : await api.kelasAnak(studentCacheId ?? 0, arsip);
    if (res.success) setDaftar(res.data as KelasItem[]); else { setDaftar([]); setGalat(res.message || "Gagal memuat kelas."); }
  }, [mode, arsip, studentCacheId]);
  useEffect(() => { void muat(); }, [muat]);
  useEffect(() => { setTerpilih(null); }, [studentCacheId]);

  const ubahArsip = (k: KelasItem) => {
    const baru = !k.diarsipkan;
    const kerjakan = async () => {
      const res = await api.kelasArsip(k.kelasId, k.mataPelajaranSourceId, baru);
      if (!res.success) { Alert.alert("Gagal", res.message || "Gagal mengubah arsip."); return; }
      void muat();
    };
    if (!baru) { void kerjakan(); return; }
    Alert.alert("Arsipkan kelas?", `"${k.judul}" pindah ke daftar Diarsipkan dan bisa dipulihkan kapan saja.`, [{ text: "Batal", style: "cancel" }, { text: "Arsipkan", onPress: () => void kerjakan() }]);
  };

  if (terpilih) return <DetailKelas k={terpilih} mode={mode} studentCacheId={studentCacheId} studentNama={studentNama} kelasNama={kelasNama} onKembali={() => setTerpilih(null)} />;

  const isi = (
    <View className="gap-4">
      <View className="flex-row items-end justify-between gap-3">
        <View>
          <Text className="text-base font-semibold text-foreground">{arsip ? "Kelas diarsipkan" : "Kelas aktif"}</Text>
          <Text className="text-xs text-muted-foreground">{daftar === null ? "Memuat..." : `${daftar.length} kelas`}</Text>
        </View>
        <Pressable onPress={() => setArsip(!arsip)} accessibilityRole="button" hitSlop={8} className="flex-row items-center gap-1.5 py-1">
          {arsip ? <ArrowLeft size={14} color={colors.primary} /> : <Archive size={14} color={colors.primary} />}
          <Text className="text-sm font-medium text-primary">{arsip ? "Kelas aktif" : "Diarsipkan"}</Text>
        </Pressable>
      </View>
      {galat ? <Text className="text-sm text-red-600">{galat}</Text> : null}
      {daftar === null ? (
        <View className="flex-row items-center gap-2"><ActivityIndicator size="small" /><Text className="text-sm text-muted-foreground">Memuat kelas...</Text></View>
      ) : daftar.length === 0 ? (
        <View className="rounded-2xl border border-dashed border-border p-8">
          <Text className="text-center text-sm text-muted-foreground">
            {arsip ? "Tidak ada kelas yang diarsipkan." : mode === "guru" ? "Anda belum terdaftar mengajar kelas manapun pada tahun ajaran ini." : "Belum ada kelas untuk anak ini. Daftar kelas muncul setelah jadwal pelajaran diisi."}
          </Text>
        </View>
      ) : (
        <View className="gap-3">
          {daftar.map((k) => <KartuKelas key={`${k.kelasId}:${k.mataPelajaranSourceId ?? 0}`} k={k} mode={mode} onBuka={() => setTerpilih(k)} onArsip={() => ubahArsip(k)} />)}
        </View>
      )}
    </View>
  );
  return mode === "guru"
    ? <ScrollView className="flex-1 bg-background" contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>{isi}</ScrollView>
    : isi;
}
