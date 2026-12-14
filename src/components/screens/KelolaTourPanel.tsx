// Panel Virtual Tour di Kelola Website mobile (2026-11-30) - padanan src/app/components/screens/KelolaTourPanel.tsx di webview.
// Frame diunggah satu per satu ke penampungan sementara server, lalu "Terbitkan" = SATU commit ke repo website. Izin & batas ada di server.
import React, { useLayoutEffect, useMemo, useState } from "react";
import { View, Text, TextInput, Pressable, Image, ActivityIndicator, Alert, ScrollView } from "react-native";
import * as ImagePicker from "expo-image-picker";
import * as ImageManipulator from "expo-image-manipulator";
import { ArrowDown, ArrowUp, Plus, Trash2, Upload, X } from "lucide-react-native";
import { useThemeColors } from "../../context/ThemeContext";

export interface TitikTourData { id: string; judul: string; subjudul: string; frames: string[] }
interface FrameTour { ref: string; url: string }
interface TitikLokal { id: string; judul: string; subjudul: string; frames: FrameTour[] }

const MAKS_TITIK = 12;
const MAKS_FRAME = 80;
const idBaru = () => `titik${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

interface Props {
  tour: TitikTourData[];
  urlSitus: string;
  boleh: boolean;
  unggahFrame: (uri: string, mime: string) => Promise<{ ref: string } | null>;
  terbitkan: (titik: TitikTourData[]) => Promise<{ ok: boolean; pesan: string; tour?: TitikTourData[] }>;
  konfirmasi: (judul: string, pesan: string, ya?: string) => Promise<boolean>;
}

function dariServer(tour: TitikTourData[], urlSitus: string, lama?: TitikLokal[]): TitikLokal[] {
  return tour.map((t) => ({
    ...t,
    frames: t.frames.map((f, i) => ({ ref: f, url: lama?.find((l) => l.id === t.id)?.frames[i]?.url ?? (f.startsWith("/") ? `${urlSitus}${f}` : f) })),
  }));
}

function Kecil({ onPress, disabled, children, label }: { onPress: () => void; disabled?: boolean; children: React.ReactNode; label: string }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityLabel={label} className={`flex-row items-center gap-1.5 px-3 py-2 rounded-xl border border-border ${disabled ? "opacity-40" : ""}`}>
      {children}
    </Pressable>
  );
}

export function KelolaTourPanel({ tour, urlSitus, boleh, unggahFrame, terbitkan, konfirmasi }: Props) {
  const colors = useThemeColors();
  const [daftar, setDaftar] = useState<TitikLokal[]>(() => dariServer(tour, urlSitus));
  const [awal, setAwal] = useState(() => JSON.stringify(tour));
  const [proses, setProses] = useState("");
  const [menerbitkan, setMenerbitkan] = useState(false);
  const [info, setInfo] = useState<{ jenis: "ok" | "galat"; teks: string } | null>(null);

  const sebagaiData = (d: TitikLokal[]): TitikTourData[] => d.map((t) => ({ id: t.id, judul: t.judul, subjudul: t.subjudul, frames: t.frames.map((f) => f.ref) }));
  const berubah = useMemo(() => JSON.stringify(sebagaiData(daftar)) !== awal, [daftar, awal]);
  // The saved copy is shown first and the server answer may differ: follow it while nothing was edited here.
  const capTour = JSON.stringify(tour);
  useLayoutEffect(() => {
    if (berubah || capTour === awal) return;
    setDaftar((d) => dariServer(tour, urlSitus, d)); setAwal(capTour);
  }, [capTour]);
  const geser = <T,>(arr: T[], i: number, arah: number) => { const j = i + arah; if (j < 0 || j >= arr.length) return arr; const c = [...arr]; [c[i], c[j]] = [c[j], c[i]]; return c; };
  const ubahTitik = (id: string, fn: (t: TitikLokal) => TitikLokal) => setDaftar((d) => d.map((t) => (t.id === id ? fn(t) : t)));

  const tambahFrame = async (id: string) => {
    const titik = daftar.find((t) => t.id === id);
    if (!titik) return;
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { Alert.alert("Izin galeri ditolak", "Izinkan akses galeri di pengaturan HP untuk memilih gambar."); return; }
    const hasil = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, allowsMultipleSelection: true, quality: 0.9 });
    if (hasil.canceled || hasil.assets.length === 0) return;
    const aset = hasil.assets.slice(0, Math.max(0, MAKS_FRAME - titik.frames.length));
    if (hasil.assets.length > aset.length) Alert.alert("Frame penuh", `Satu titik maksimal ${MAKS_FRAME} frame. Hanya ${aset.length} gambar pertama yang diproses.`);
    for (let i = 0; i < aset.length; i += 1) {
      setProses(`Mengunggah frame ${i + 1} dari ${aset.length}...`);
      let uri = aset[i].uri; let mime = aset[i].mimeType ?? "image/jpeg";
      try {
        const kecil = await ImageManipulator.manipulateAsync(uri, [{ resize: { width: 1400 } }], { compress: 0.85, format: ImageManipulator.SaveFormat.JPEG });
        uri = kecil.uri; mime = "image/jpeg";
      } catch { /* gagal mengecilkan: kirim apa adanya (server tetap mengecilkan) */ }
      const res = await unggahFrame(uri, mime);
      if (!res) break;
      ubahTitik(id, (t) => ({ ...t, frames: [...t.frames, { ref: res.ref, url: uri }] }));
    }
    setProses("");
  };

  const kirim = async () => {
    if (!berubah || menerbitkan) return;
    if (daftar.some((t) => t.judul.trim() === "")) { setInfo({ jenis: "galat", teks: "Setiap titik harus punya judul." }); return; }
    if (!(await konfirmasi("Terbitkan Virtual Tour?", "Website dibangun ulang sekitar 2-4 menit.", "Terbitkan"))) return;
    setMenerbitkan(true); setInfo(null);
    const hasil = await terbitkan(sebagaiData(daftar));
    setMenerbitkan(false);
    if (!hasil.ok) { setInfo({ jenis: "galat", teks: hasil.pesan }); return; }
    if (hasil.tour) { setDaftar((d) => dariServer(hasil.tour!, urlSitus, d)); setAwal(JSON.stringify(hasil.tour)); }
    setInfo({ jenis: "ok", teks: hasil.pesan });
  };

  return (
    <View className="gap-4">
      <Text className="text-xs text-muted-foreground">Setiap titik (mis. Gerbang Utama) berisi gambar berurutan. Saat pengunjung menggulir, gambar berganti seperti berjalan. Frame terakhir tiap titik menjadi gambar sampul. Pilih beberapa gambar sekaligus; urutan bisa diubah di sini. Gambar dikecilkan otomatis.</Text>
      {info ? <Text className={`rounded-xl px-3 py-2 text-sm ${info.jenis === "ok" ? "bg-green-50 text-green-800" : "bg-red-50 text-red-700"}`}>{info.teks}</Text> : null}

      {daftar.map((t, ti) => (
        <View key={t.id} className="border border-border rounded-2xl p-3 gap-3">
          <View className="flex-row items-center gap-2">
            <Text className="text-xs font-semibold text-muted-foreground w-6">{String(ti + 1).padStart(2, "0")}</Text>
            <TextInput className="flex-1 bg-input-background border border-border rounded-xl px-3 py-2.5 text-sm text-foreground" value={t.judul} maxLength={100} placeholder="Judul titik" placeholderTextColor={colors.mutedForeground} editable={boleh}
              onChangeText={(v) => ubahTitik(t.id, (x) => ({ ...x, judul: v }))} accessibilityLabel={`Judul titik ${ti + 1}`} />
          </View>
          <TextInput className="bg-input-background border border-border rounded-xl px-3 py-2.5 text-sm text-foreground" value={t.subjudul} maxLength={200} placeholder="Keterangan singkat (opsional)" placeholderTextColor={colors.mutedForeground} editable={boleh}
            onChangeText={(v) => ubahTitik(t.id, (x) => ({ ...x, subjudul: v }))} accessibilityLabel={`Keterangan titik ${ti + 1}`} />
          {boleh ? (
            <View className="flex-row gap-2">
              <Kecil label="Naikkan titik" disabled={ti === 0} onPress={() => setDaftar((d) => geser(d, ti, -1))}><ArrowUp size={14} color={colors.foreground} /></Kecil>
              <Kecil label="Turunkan titik" disabled={ti === daftar.length - 1} onPress={() => setDaftar((d) => geser(d, ti, 1))}><ArrowDown size={14} color={colors.foreground} /></Kecil>
              <Kecil label="Hapus titik" onPress={async () => { if (await konfirmasi("Hapus titik?", `Hapus "${t.judul || ti + 1}" beserta ${t.frames.length} frame-nya?`, "Hapus")) setDaftar((d) => d.filter((x) => x.id !== t.id)); }}><Trash2 size={14} color="#dc2626" /></Kecil>
            </View>
          ) : null}

          {t.frames.length === 0 ? (
            <Text className="text-xs text-muted-foreground">Belum ada gambar. Titik ini tampil sebagai &ldquo;Belum tersedia&rdquo; di website.</Text>
          ) : (
            <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {t.frames.map((f, fi) => (
                <View key={`${f.ref}-${fi}`} style={{ width: 112 }} className="rounded-lg overflow-hidden border border-border bg-muted">
                  <Image source={{ uri: f.url }} style={{ width: 112, height: 70 }} resizeMode="cover" accessibilityLabel={`Frame ${fi + 1}`} />
                  <Text className="absolute left-1 top-1 text-[10px] bg-black/60 text-white rounded px-1">{fi + 1}{fi === t.frames.length - 1 ? " ★" : ""}</Text>
                  {boleh ? (
                    <View className="flex-row justify-between bg-black/55">
                      <Pressable disabled={fi === 0} accessibilityLabel="Majukan frame" onPress={() => ubahTitik(t.id, (x) => ({ ...x, frames: geser(x.frames, fi, -1) }))} className={`px-2.5 py-1.5 ${fi === 0 ? "opacity-30" : ""}`}><Text className="text-white text-xs">◀</Text></Pressable>
                      <Pressable accessibilityLabel="Hapus frame" onPress={() => ubahTitik(t.id, (x) => ({ ...x, frames: x.frames.filter((_, k) => k !== fi) }))} className="px-2.5 py-1.5"><X size={12} color="#fff" /></Pressable>
                      <Pressable disabled={fi === t.frames.length - 1} accessibilityLabel="Mundurkan frame" onPress={() => ubahTitik(t.id, (x) => ({ ...x, frames: geser(x.frames, fi, 1) }))} className={`px-2.5 py-1.5 ${fi === t.frames.length - 1 ? "opacity-30" : ""}`}><Text className="text-white text-xs">▶</Text></Pressable>
                    </View>
                  ) : null}
                </View>
              ))}
            </ScrollView>
          )}

          {boleh ? (
            <View className="flex-row items-center gap-3">
              <Kecil label="Tambah gambar" disabled={proses !== "" || t.frames.length >= MAKS_FRAME} onPress={() => void tambahFrame(t.id)}><Upload size={14} color={colors.foreground} /><Text className="text-sm font-medium text-foreground">Tambah gambar</Text></Kecil>
              <Text className="text-xs text-muted-foreground">{t.frames.length} / {MAKS_FRAME} frame</Text>
            </View>
          ) : null}
        </View>
      ))}

      {boleh ? (
        <View className="flex-row items-center gap-3">
          <Kecil label="Tambah titik" disabled={daftar.length >= MAKS_TITIK} onPress={() => setDaftar((d) => [...d, { id: idBaru(), judul: "Titik baru", subjudul: "", frames: [] }])}><Plus size={14} color={colors.foreground} /><Text className="text-sm font-medium text-foreground">Tambah titik</Text></Kecil>
          <Text className="text-xs text-muted-foreground">{daftar.length} / {MAKS_TITIK} titik</Text>
        </View>
      ) : null}
      {proses ? <View className="flex-row items-center gap-2"><ActivityIndicator size="small" /><Text className="text-sm text-muted-foreground">{proses}</Text></View> : null}

      {boleh ? (
        <Pressable onPress={() => void kirim()} disabled={!berubah || menerbitkan || proses !== ""} className={`px-5 py-3 rounded-xl bg-primary items-center ${!berubah || menerbitkan || proses !== "" ? "opacity-50" : ""}`}>
          {menerbitkan ? <ActivityIndicator color="#fff" /> : <Text className="text-primary-foreground text-sm font-semibold">{berubah ? "Terbitkan Virtual Tour" : "Belum ada perubahan"}</Text>}
        </Pressable>
      ) : null}
    </View>
  );
}
