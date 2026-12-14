// Tab "Tugas kelas" untuk GURU, ala Google Classroom (2026-12-01) - port native dari webview (GuruKelasKerja.tsx): daftar tugas + materi kelas
// (baris datar), tombol "Buat", dan halaman satu item dengan tab "Petunjuk" dan "Pekerjaan siswa" (status kumpul, jawaban, nilai, komentar
// pribadi per siswa) + komentar kelas. Memakai ulang form buat di GuruTugasScreen/GuruMateriScreen (mode hanyaForm) dan api rekap/nilai/kunci/hapus.
import { segar } from "../../services/simpananData";
import React, { useCallback, useEffect, useMemo, useState, useLayoutEffect } from "react";
import { View, Text, Pressable, ScrollView, TextInput, ActivityIndicator, Alert, Modal } from "react-native";
import { bukaBerkas } from "../../services/bukaBerkas";
import { ArrowLeft, BookOpen, CheckCircle, ClipboardList, FileText, Lock, Plus, Trash2, Unlock, X } from "lucide-react-native";
import { api, API_URL } from "../../services/api";
import { GuruTugasScreen } from "./GuruTugasScreen";
import { GuruMateriScreen } from "./GuruMateriScreen";
import { KomentarKelas } from "./KomentarKelas";
import { KomentarPribadi } from "./KomentarPribadi";
import type { KunciKelas } from "./kelasTypes";
import { getActiveSession } from "../../services/authService";
import { useThemeColors } from "../../context/ThemeContext";
import { PanelGeser } from "../ui/PanelGeser";

interface Baris {
  id: number; jenis: "tugas" | "materi"; judul: string; deskripsi: string | null; tanggal: string; deadline: string | null; deadline_jam: string | null;
  terkunci?: boolean; kunci_otomatis?: number; dibuka_manual?: number; jumlah_selesai?: number; jumlah_dinilai?: number;
  lampiran_filename: string | null; lampiran_nama_asli: string | null; lampiran_ukuran: number | null;
}
interface Siswa {
  student_cache_id: number; nama: string; status: "belum" | "sudah"; nilai: string | null; catatan_guru: string | null; terlambat: number | null;
  jawaban_teks: string | null; jawaban_lampiran_filename: string | null; jawaban_lampiran_nama_asli: string | null; jawaban_lampiran_ukuran: number | null;
}

const tgl = (s: string) => new Date(s.slice(0, 10) + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
const tglPendek = (s: string) => new Date(s.slice(0, 10) + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
const ukuran = (b: number) => (b < 1024 ? `${b} B` : b < 1048576 ? `${Math.round(b / 1024)} KB` : `${(b / 1048576).toFixed(1)} MB`);

export function GuruKelasKerja({ kunci, bukaAwalId, onHalaman }: { kunci: KunciKelas; bukaAwalId?: number; onHalaman?: (buka: boolean) => void }) {
  const colors = useThemeColors();
  const alumni = getActiveSession()?.isAlumni === true;
  const [mode, setMode] = useState<"daftar" | "buat-tugas" | "buat-materi" | "item">(bukaAwalId ? "item" : "daftar");
  const [bukaId, setBukaId] = useState<number | null>(bukaAwalId ?? null);
  const [daftar, setDaftar] = useState<Baris[] | null>(null);
  const [menuBuat, setMenuBuat] = useState(false);

  const muat = useCallback(async () => {
    await segar(`tugas-kelas:${kunci.kelasId}:${kunci.mataPelajaranSourceId}`, () => api.tugasMine({ kelasId: kunci.kelasId, mataPelajaranSourceId: kunci.mataPelajaranSourceId }),
      (res: any) => { setDaftar(res.success ? (res.data as Baris[]) : []); });
  }, [kunci.kelasId, kunci.mataPelajaranSourceId]);
  useLayoutEffect(() => { void muat(); }, [muat]);

  const item = useMemo(() => (bukaId !== null ? daftar?.find((x) => x.id === bukaId) : undefined), [daftar, bukaId]);
  useEffect(() => { if (mode === "item" && daftar !== null && !item) { setMode("daftar"); setBukaId(null); } }, [mode, daftar, item]);
  useEffect(() => { onHalaman?.(mode !== "daftar" && !(mode === "item" && daftar !== null && !item)); }, [mode, daftar, item]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => onHalaman?.(false), []); // eslint-disable-line react-hooks/exhaustive-deps

  if (mode === "buat-tugas" || mode === "buat-materi") {
    return (
      <View className="flex-1">
        <View className="flex-row items-center gap-1 px-1 py-1 border-b border-border">
          <Pressable onPress={() => setMode("daftar")} accessibilityLabel="Batal membuat" hitSlop={8} className="p-2"><X size={20} color={colors.foreground} /></Pressable>
          <Text className="text-sm font-medium text-foreground">{mode === "buat-tugas" ? "Tugas baru" : "Materi baru"}</Text>
        </View>
        {mode === "buat-tugas"
          ? <GuruTugasScreen kunci={kunci} hanyaForm onSelesai={() => { void muat(); setMode("daftar"); }} />
          : <GuruMateriScreen kunci={kunci} hanyaForm onSelesai={() => { void muat(); setMode("daftar"); }} />}
      </View>
    );
  }
  if (mode === "item" && item) {
    return <ItemGuruHalaman item={item} onKembali={() => { setMode("daftar"); setBukaId(null); void muat(); }} onBerubah={muat} />;
  }

  return (
    <ScrollView className="flex-1" contentContainerStyle={{ padding: 16, paddingTop: 4, paddingBottom: 40, gap: 4 }}>
      {!alumni ? (
        <Pressable onPress={() => setMenuBuat(true)} accessibilityRole="button" className="flex-row items-center gap-2 self-start rounded-md bg-primary px-4 py-2.5">
          <Plus size={18} color={colors.primaryForeground} /><Text className="text-sm font-medium text-primary-foreground">Buat</Text>
        </Pressable>
      ) : null}
      <Modal transparent visible={menuBuat} animationType="fade" onRequestClose={() => setMenuBuat(false)}>
        <Pressable onPress={() => setMenuBuat(false)} className="flex-1 bg-black/40 justify-end">
          <View className="bg-card rounded-t-2xl p-2 pb-6">
            <Pressable onPress={() => { setMenuBuat(false); setMode("buat-tugas"); }} className="flex-row items-center gap-3 px-4 py-3.5"><ClipboardList size={20} color={colors.foreground} /><Text className="text-base text-foreground">Tugas</Text></Pressable>
            <Pressable onPress={() => { setMenuBuat(false); setMode("buat-materi"); }} className="flex-row items-center gap-3 px-4 py-3.5"><BookOpen size={20} color={colors.foreground} /><Text className="text-base text-foreground">Materi</Text></Pressable>
          </View>
        </Pressable>
      </Modal>
      {daftar === null ? (
        <View className="flex-row items-center gap-2 py-4"><ActivityIndicator size="small" /><Text className="text-sm text-muted-foreground">Memuat...</Text></View>
      ) : daftar.length === 0 ? (
        <Text className="text-sm text-muted-foreground text-center py-8">Belum ada tugas atau materi di kelas ini.{!alumni ? ' Ketuk "Buat" untuk menambahkan.' : ""}</Text>
      ) : (
        <View className="-mx-4 bg-card border-y border-border px-3">{daftar.map((b) => (
        <Pressable key={b.id} onPress={() => { setBukaId(b.id); setMode("item"); }} accessibilityRole="button" className="flex-row items-center gap-3 px-1 py-2.5 border-b border-border">
          <View className="w-10 h-10 rounded-full bg-primary items-center justify-center">{b.jenis === "tugas" ? <ClipboardList size={18} color={colors.primaryForeground} /> : <BookOpen size={18} color={colors.primaryForeground} />}</View>
          <View className="flex-1">
            <Text numberOfLines={1} className="text-[15px] text-foreground">{b.judul}</Text>
            <Text className="text-xs text-muted-foreground">{b.jenis === "tugas" ? (b.deadline ? `Batas waktu ${tglPendek(b.deadline)}` : "Tak ada batas waktu") : `Diposting ${tglPendek(b.tanggal)}`}</Text>
          </View>
          {b.jenis === "tugas" ? <View className="items-end"><Text className="text-xs font-medium text-foreground">{b.jumlah_selesai ?? 0}</Text><Text className="text-[11px] text-muted-foreground">diserahkan</Text></View> : null}
        </Pressable>
      ))}</View>)}
    </ScrollView>
  );
}

function ItemGuruHalaman({ item, onKembali, onBerubah }: { item: Baris; onKembali: () => void; onBerubah: () => Promise<void> }) {
  const colors = useThemeColors();
  const alumni = getActiveSession()?.isAlumni === true;
  const [tab, setTab] = useState<"petunjuk" | "pekerjaan">("petunjuk");
  const [kunciSibuk, setKunciSibuk] = useState(false);
  const Ikon = item.jenis === "tugas" ? ClipboardList : BookOpen;

  const ubahKunci = async () => {
    setKunciSibuk(true);
    const res = await api.tugasSetKunci(item.id, { dibukaManual: Boolean(item.terkunci) });
    setKunciSibuk(false);
    if (res.success) await onBerubah(); else Alert.alert("Gagal", res.message || "Gagal mengubah kunci.");
  };
  const hapus = () => {
    Alert.alert("Hapus?", `Hapus ${item.jenis} ini? Jawaban dan komentar di dalamnya ikut terhapus.`, [
      { text: "Batal", style: "cancel" },
      { text: "Hapus", style: "destructive", onPress: async () => { const res = await api.tugasDelete(item.id); if (res.success) onKembali(); else Alert.alert("Gagal", res.message || "Gagal menghapus."); } },
    ]);
  };

  return (
    <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <View className="flex-row items-center gap-1 px-2 py-2 border-b border-border">
        <Pressable onPress={onKembali} accessibilityLabel="Kembali ke daftar" hitSlop={8} className="p-2"><ArrowLeft size={20} color={colors.foreground} /></Pressable>
        <View className="flex-1 flex-row items-center gap-1.5"><Ikon size={15} color={colors.mutedForeground} /><Text className="text-sm text-muted-foreground">{item.jenis === "tugas" ? "Tugas" : "Materi"}</Text></View>
        {!alumni ? <Pressable onPress={hapus} accessibilityLabel="Hapus" hitSlop={8} className="p-2"><Trash2 size={18} color="#dc2626" /></Pressable> : null}
      </View>

      {item.jenis === "tugas" ? (
        <View className="flex-row border-b border-border">
          {([["petunjuk", "Petunjuk"], ["pekerjaan", "Pekerjaan siswa"]] as const).map(([id, label]) => (
            <Pressable key={id} onPress={() => setTab(id)} accessibilityRole="tab" accessibilityState={{ selected: tab === id }} className="flex-1 items-center px-4 py-2.5" style={{ borderBottomWidth: 3, borderBottomColor: tab === id ? colors.primary : "transparent" }}>
              <Text className={`text-sm font-medium ${tab === id ? "text-primary" : "text-muted-foreground"}`}>{label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      <PanelGeser ikutIsi aktif={item.jenis === "tugas" && tab === "pekerjaan" ? 1 : 0} onPilih={(n) => setTab(n === 1 ? "pekerjaan" : "petunjuk")} panel={[
        <View>
          <View className="px-4 pt-4 pb-3">
            <Text className="text-[22px] leading-7 text-foreground">{item.judul}</Text>
            <Text className="text-xs text-muted-foreground mt-1">Diposting {tgl(item.tanggal)}</Text>
            {item.jenis === "tugas" ? (
              <>
                <Text className="text-sm text-foreground mt-2">{item.deadline ? `Batas waktu ${tgl(item.deadline)}${item.deadline_jam ? `, ${String(item.deadline_jam).slice(0, 5)} WIB` : ""}` : "Tak ada batas waktu"}</Text>
                <Text className="text-xs text-muted-foreground mt-1">{item.jumlah_selesai ?? 0} diserahkan · {item.jumlah_dinilai ?? 0} dinilai</Text>
                {item.deadline && !alumni ? (
                  <Pressable onPress={() => void ubahKunci()} disabled={kunciSibuk} className="mt-2 flex-row items-center gap-1.5 self-start px-3 py-1.5 rounded-md bg-muted">
                    {item.terkunci ? <Lock size={13} color="#dc2626" /> : <Unlock size={13} color={colors.primary} />}
                    <Text className="text-xs font-medium text-foreground">{item.terkunci ? "Pengumpulan ditutup - ketuk untuk membuka kembali" : Number(item.dibuka_manual) ? "Dibuka kembali - ketuk untuk menutup" : Number(item.kunci_otomatis) ? "Akan ditutup setelah batas waktu" : "Pengumpulan terbuka"}</Text>
                  </Pressable>
                ) : null}
              </>
            ) : null}
          </View>
          <View className="h-px bg-border" />
          {item.deskripsi ? <Text className="px-4 py-4 text-sm text-foreground">{item.deskripsi}</Text> : null}
          {item.lampiran_filename ? (
            <View className="px-4 pb-4">
              <Text className="text-sm font-medium text-foreground mb-2">Lampiran</Text>
              <Pressable onPress={() => bukaBerkas(`${API_URL}/uploads/tugas/${item.lampiran_filename}`, { nama: item.lampiran_nama_asli })} accessibilityRole="link" className="flex-row items-center gap-3 rounded-md border border-border px-3 py-3">
                <View className="w-9 h-9 rounded-md bg-primary/10 items-center justify-center"><FileText size={18} color={colors.primary} /></View>
                <View className="flex-1"><Text numberOfLines={1} className="text-sm text-foreground">{item.lampiran_nama_asli ?? "Lampiran"}</Text>{typeof item.lampiran_ukuran === "number" ? <Text className="text-xs text-muted-foreground">{ukuran(item.lampiran_ukuran)}</Text> : null}</View>
              </Pressable>
            </View>
          ) : null}
          <View className="h-px bg-border" />
          <KomentarKelas tugasId={item.id} />
        </View>,
        ...(item.jenis === "tugas" ? [<PekerjaanSiswa item={item} />] : []),
      ]} />
    </ScrollView>
  );
}

function PekerjaanSiswa({ item }: { item: Baris }) {
  const colors = useThemeColors();
  const alumni = getActiveSession()?.isAlumni === true;
  const [siswa, setSiswa] = useState<Siswa[] | null>(null);
  const [buka, setBuka] = useState<number | null>(null);
  const [draf, setDraf] = useState<Record<number, { nilai: string; catatan: string }>>({});
  const [menyimpan, setMenyimpan] = useState<number | null>(null);
  const [pesan, setPesan] = useState("");

  useLayoutEffect(() => {
    let batal = false;
    void segar(`rekap-tugas:${item.id}`, () => api.tugasRekap(item.id), (res: any) => { if (!batal) setSiswa(res.success ? (res.data.siswa as Siswa[]) : []); });
    return () => { batal = true; };
  }, [item.id]);

  const jumlah = useMemo(() => {
    const l = siswa ?? [];
    return { serah: l.filter((s) => s.status === "sudah").length, belum: l.filter((s) => s.status !== "sudah").length, dinilai: l.filter((s) => s.nilai).length };
  }, [siswa]);

  const simpan = async (s: Siswa) => {
    const d = draf[s.student_cache_id] ?? { nilai: s.nilai ?? "", catatan: s.catatan_guru ?? "" };
    setMenyimpan(s.student_cache_id); setPesan("");
    const res = await api.tugasBeriNilai(item.id, { studentCacheId: s.student_cache_id, nilai: d.nilai || undefined, catatan: d.catatan || undefined });
    setMenyimpan(null);
    if (!res.success) { setPesan(res.message || "Gagal menyimpan nilai."); return; }
    setSiswa((l) => (l ?? []).map((x) => (x.student_cache_id === s.student_cache_id ? { ...x, nilai: d.nilai || null, catatan_guru: d.catatan || null } : x)));
    setPesan("Nilai tersimpan.");
  };

  if (siswa === null) return <View className="flex-row items-center gap-2 px-4 py-5"><ActivityIndicator size="small" /><Text className="text-sm text-muted-foreground">Memuat pekerjaan siswa...</Text></View>;
  return (
    <View>
      <View className="flex-row border-b border-border">
        {([["Diserahkan", jumlah.serah], ["Belum", jumlah.belum], ["Dinilai", jumlah.dinilai]] as const).map(([label, n]) => (
          <View key={label} className="flex-1 items-center py-3"><Text className="text-2xl text-foreground">{n}</Text><Text className="text-xs text-muted-foreground">{label}</Text></View>
        ))}
      </View>
      {pesan ? <Text className="px-4 pt-2 text-xs text-muted-foreground">{pesan}</Text> : null}
      {siswa.map((s) => {
        const terbuka = buka === s.student_cache_id;
        const d = draf[s.student_cache_id] ?? { nilai: s.nilai ?? "", catatan: s.catatan_guru ?? "" };
        return (
          <View key={s.student_cache_id} className="border-b border-border">
            <Pressable onPress={() => setBuka(terbuka ? null : s.student_cache_id)} accessibilityState={{ expanded: terbuka }} className="flex-row items-center gap-3 px-4 py-2.5">
              <View className={`w-9 h-9 rounded-full items-center justify-center ${s.status === "sudah" ? "bg-primary" : "bg-muted"}`}><Text className={`text-xs font-medium ${s.status === "sudah" ? "text-primary-foreground" : "text-foreground"}`}>{s.nama.trim().slice(0, 1).toUpperCase()}</Text></View>
              <View className="flex-1"><Text numberOfLines={1} className="text-sm text-foreground">{s.nama}</Text><Text className="text-xs text-muted-foreground">{s.status === "sudah" ? (Number(s.terlambat) === 1 ? "Diserahkan (terlambat)" : "Diserahkan") : "Belum diserahkan"}</Text></View>
              {s.nilai ? <View className="flex-row items-center gap-1"><CheckCircle size={14} color="#16a34a" /><Text className="text-sm font-medium text-green-600">{s.nilai}</Text></View> : null}
            </Pressable>
            {terbuka ? (
              <View className="px-4 pb-4 gap-3">
                {s.jawaban_teks ? <Text className="text-sm text-foreground bg-muted rounded-md px-3 py-2">{s.jawaban_teks}</Text> : null}
                {s.jawaban_lampiran_filename ? (
                  <Pressable onPress={() => bukaBerkas(`${API_URL}/uploads/tugas/${s.jawaban_lampiran_filename}`, { nama: s.jawaban_lampiran_nama_asli })} className="flex-row items-center gap-3 rounded-md border border-border px-3 py-2.5">
                    <FileText size={18} color={colors.primary} />
                    <View className="flex-1"><Text numberOfLines={1} className="text-sm text-foreground">{s.jawaban_lampiran_nama_asli ?? "Lampiran jawaban"}</Text>{typeof s.jawaban_lampiran_ukuran === "number" ? <Text className="text-xs text-muted-foreground">{ukuran(s.jawaban_lampiran_ukuran)}</Text> : null}</View>
                  </Pressable>
                ) : null}
                {s.status !== "sudah" && !s.jawaban_teks && !s.jawaban_lampiran_filename ? <Text className="text-xs text-muted-foreground">Siswa ini belum menyerahkan pekerjaan.</Text> : null}
                {!alumni ? (
                  <View className="gap-2">
                    <View className="flex-row gap-2">
                      <TextInput value={d.nilai} maxLength={10} onChangeText={(v) => setDraf((x) => ({ ...x, [s.student_cache_id]: { ...d, nilai: v } }))} placeholder="Nilai" placeholderTextColor={colors.mutedForeground} accessibilityLabel={`Nilai ${s.nama}`} className="w-24 bg-input-background border border-border rounded-md px-3 py-2 text-sm text-foreground" />
                      <TextInput value={d.catatan} onChangeText={(v) => setDraf((x) => ({ ...x, [s.student_cache_id]: { ...d, catatan: v } }))} placeholder="Catatan (opsional)" placeholderTextColor={colors.mutedForeground} accessibilityLabel={`Catatan ${s.nama}`} className="flex-1 bg-input-background border border-border rounded-md px-3 py-2 text-sm text-foreground" />
                    </View>
                    <Pressable onPress={() => void simpan(s)} disabled={menyimpan === s.student_cache_id} className={`self-start rounded-md bg-primary px-4 py-2 ${menyimpan === s.student_cache_id ? "opacity-60" : ""}`}>
                      <Text className="text-sm font-medium text-primary-foreground">{menyimpan === s.student_cache_id ? "Menyimpan..." : "Simpan nilai"}</Text>
                    </Pressable>
                  </View>
                ) : null}
                <KomentarPribadi tugasId={item.id} studentCacheId={s.student_cache_id} untukGuru />
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}
