import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, Animated, BackHandler, DeviceEventEmitter, Image, PanResponder, Pressable, Text, View, type ImageURISource } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Directory, File, Paths } from "expo-file-system";
import { getContentUriAsync } from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { ChevronLeft, ChevronRight, Download, Share2, X } from "lucide-react-native";
import BerkasNative from "../../modules/berkas-native";
import { PERISTIWA_BUKA_BERKAS, ekstensiDari, namaAman, type PermintaanBerkas } from "../services/bukaBerkas";

// Penampil berkas (2026-12-14). Dipasang SEKALI di App.tsx, dipanggil lewat bukaBerkas(url). Polanya seperti WhatsApp:
// - Gambar: tampil di dalam aplikasi; cubit untuk memperbesar, geser saat diperbesar, ketuk dua kali. Tombol Simpan / Bagikan.
// - Dokumen (PDF, Word, Excel, dll): diunduh ke folder Unduhan (muncul notifikasi), lalu dibuka dengan aplikasi di HP.
//   Berkas pribadi (diunduh dengan otorisasi, mis. KK/akta pendaftar) hanya dibuka, tidak ditumpuk di folder Unduhan.
// Tidak ada yang dibuka lewat browser.

const MIME: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  txt: "text/plain",
  csv: "text/csv",
  zip: "application/zip",
  mp4: "video/mp4",
  mp3: "audio/mpeg",
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif",
};
const mimeUntuk = (nama: string) => MIME[ekstensiDari(nama)] ?? "application/octet-stream";
const SKALA_MAKS = 6;
const SKALA_KETUK = 2.5;

let nomorUnduhan = 0;

/** Unduh ke cache sekali per permintaan. Tiap permintaan memakai folder sendiri agar nama asli berkas tetap utuh tanpa saling menimpa. */
async function unduh(p: PermintaanBerkas): Promise<File> {
  const akar = new Directory(Paths.cache, "berkas");
  // Cache dibersihkan bila menumpuk (berkas yang baru dibuka mungkin masih dibaca aplikasi lain, jadi tidak dihapus tiap kali).
  if (akar.exists && akar.list().length > 15) akar.delete();
  const folder = new Directory(akar, `${Date.now()}-${++nomorUnduhan}`);
  folder.create({ intermediates: true, idempotent: true });
  return File.downloadFileAsync(p.url, new File(folder, p.nama), { idempotent: true, headers: p.headers });
}

const gagalUnduh = () => Alert.alert("Gagal membuka berkas", "Periksa koneksi internet lalu coba lagi.");

async function bagikan(berkas: File, nama: string) {
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(berkas.uri, { mimeType: mimeUntuk(nama), dialogTitle: nama });
  else Alert.alert("Tidak bisa dibagikan", "HP ini tidak menyediakan menu bagikan.");
}

async function simpan(berkas: File, nama: string) {
  try {
    const hasil = BerkasNative ? await BerkasNative.simpanKeUnduhan(berkas.uri, nama, mimeUntuk(nama)) : null;
    if (!hasil) await bagikan(berkas, nama); // Android lama: pilih tempat simpan lewat menu bagikan.
    else if (!hasil.diberitahu) Alert.alert("Tersimpan", `${nama}\nada di folder Unduhan (Download).`);
  } catch {
    Alert.alert("Gagal menyimpan", "Berkas tidak bisa disimpan. Coba tombol Bagikan.");
  }
}

async function bukaDenganAplikasiHp(berkas: File, p: PermintaanBerkas) {
  if (!BerkasNative) return bagikan(berkas, p.nama);
  const mime = mimeUntuk(p.nama);
  const simpanan = p.headers ? null : await BerkasNative.simpanKeUnduhan(berkas.uri, p.nama, mime).catch(() => null);
  const alamat = simpanan?.uri ?? (await getContentUriAsync(berkas.uri));
  if (await BerkasNative.buka(alamat, mime)) return;
  Alert.alert(
    "Belum ada aplikasinya",
    `Tidak ada aplikasi di HP ini yang bisa membuka ${p.nama}.${simpanan ? " Berkasnya sudah tersimpan di folder Unduhan." : ""}`,
    [{ text: "Bagikan", onPress: () => void bagikan(berkas, p.nama) }, { text: "Tutup", style: "cancel" }],
  );
}

export function PratinjauBerkas() {
  const [permintaan, setPermintaan] = useState<PermintaanBerkas | null>(null);
  const tutup = useCallback(() => setPermintaan(null), []);

  useEffect(() => {
    // Ketukan beruntun tidak membuka/mengunduh dua kali.
    const s = DeviceEventEmitter.addListener(PERISTIWA_BUKA_BERKAS, (p: PermintaanBerkas) => setPermintaan((lama) => lama ?? p));
    return () => s.remove();
  }, []);

  useEffect(() => {
    if (!permintaan) return;
    const s = BackHandler.addEventListener("hardwareBackPress", () => { tutup(); return true; });
    return () => s.remove();
  }, [permintaan, tutup]);

  if (!permintaan) return null;

  // elevation hanya di pembungkus transparan (lihat jebakan "kotak bayangan" Android).
  return (
    <View className="absolute inset-0" style={{ zIndex: 800, elevation: 800 }}>
      {permintaan.jenis === "gambar" ? (
        <View className="flex-1 bg-black"><GaleriGambar p={permintaan} onTutup={tutup} /></View>
      ) : (
        <BukaDokumen p={permintaan} onTutup={tutup} />
      )}
    </View>
  );
}

interface PropPenampil { p: PermintaanBerkas; onTutup: () => void; onGeser?: (arah: 1 | -1) => void; posisi?: string }

/** Satu atau banyak foto: bila ada galeri, geser kiri/kanan (saat tidak diperbesar) atau tombol panah pindah foto. */
function GaleriGambar({ p, onTutup }: { p: PermintaanBerkas; onTutup: () => void }) {
  const daftar = p.galeri && p.galeri.length > 1 ? p.galeri : null;
  const [i, setI] = useState(() => Math.max(0, daftar?.indexOf(p.url) ?? 0));
  const geser = useCallback((arah: 1 | -1) => { if (daftar) setI((x) => (x + arah + daftar.length) % daftar.length); }, [daftar]);
  if (!daftar) return <PenampilGambar p={p} onTutup={onTutup} />;
  const url = daftar[i];
  const tetangga = [daftar[(i + 1) % daftar.length], daftar[(i - 1 + daftar.length) % daftar.length]];
  return (
    <>
      <PenampilGambar key={url} p={{ ...p, url, nama: namaAman(url) }} onTutup={onTutup} onGeser={geser} posisi={`${i + 1} / ${daftar.length}`} />
      {/* Foto tetangga dimuat lebih dulu (tersembunyi) supaya pindah foto langsung tampil. */}
      <View pointerEvents="none" style={{ position: "absolute", width: 1, height: 1, opacity: 0 }}>
        {tetangga.map((t) => <Image key={t} source={{ uri: t }} style={{ width: 1, height: 1 }} />)}
      </View>
    </>
  );
}

function TombolBulat({ label, onPress, children }: { label: string; onPress: () => void; children: React.ReactNode }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} className="w-10 h-10 rounded-full bg-white/20 items-center justify-center">
      {children}
    </Pressable>
  );
}

function Kepala({ judul, onTutup, children }: { judul: string; onTutup: () => void; children?: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View className="flex-row items-center gap-3 px-3 pb-2" style={{ paddingTop: insets.top + 8 }}>
      <TombolBulat label="Tutup" onPress={onTutup}><X size={20} color="#fff" /></TombolBulat>
      <Text numberOfLines={1} className="flex-1 text-sm font-semibold text-white">{judul}</Text>
      {children}
    </View>
  );
}

function PenampilGambar({ p, onTutup, onGeser, posisi }: PropPenampil) {
  // Tampil langsung dari server; diunduh (sekali) hanya bila disimpan/dibagikan.
  const janji = useRef<Promise<File> | null>(null);
  const ambil = () => (janji.current ??= unduh(p).catch((e) => { janji.current = null; throw e; }));
  const [memuat, setMemuat] = useState(true);
  const [gagal, setGagal] = useState(false);
  const lakukan = (aksi: (f: File, nama: string) => Promise<void>) => () => { ambil().then((f) => aksi(f, p.nama)).catch(gagalUnduh); };
  return (
    <>
      <Kepala judul={posisi ?? p.nama} onTutup={onTutup}>
        <TombolBulat label="Simpan" onPress={lakukan(simpan)}><Download size={18} color="#fff" /></TombolBulat>
        <TombolBulat label="Bagikan" onPress={lakukan(bagikan)}><Share2 size={18} color="#fff" /></TombolBulat>
      </Kepala>
      <KanvasZoom source={{ uri: p.url, headers: p.headers }} onSelesai={() => setMemuat(false)} onGagal={() => setGagal(true)} onGeser={onGeser} />
      {onGeser ? (
        <>
          <Pressable onPress={() => onGeser(-1)} accessibilityRole="button" accessibilityLabel="Foto sebelumnya" className="absolute left-2 w-10 h-10 rounded-full bg-white/20 items-center justify-center" style={{ top: "50%", marginTop: -20 }}><ChevronLeft size={22} color="#fff" /></Pressable>
          <Pressable onPress={() => onGeser(1)} accessibilityRole="button" accessibilityLabel="Foto berikutnya" className="absolute right-2 w-10 h-10 rounded-full bg-white/20 items-center justify-center" style={{ top: "50%", marginTop: -20 }}><ChevronRight size={22} color="#fff" /></Pressable>
        </>
      ) : null}
      {memuat && !gagal ? <View pointerEvents="none" className="absolute inset-0 items-center justify-center"><ActivityIndicator color="#fff" /></View> : null}
      {gagal ? <View pointerEvents="none" className="absolute inset-0 items-center justify-center px-8"><Text className="text-center text-sm text-white">Gambar tidak bisa dimuat. Periksa koneksi internet lalu coba lagi.</Text></View> : null}
    </>
  );
}

/** Dokumen: kartu kecil "Mengunduh..." sebentar, lalu aplikasi di HP yang membukanya. Tombol kembali = batal. */
function BukaDokumen({ p, onTutup }: PropPenampil) {
  useEffect(() => {
    let batal = false;
    unduh(p)
      .then((f) => (batal ? undefined : bukaDenganAplikasiHp(f, p)))
      .catch(() => { if (!batal) gagalUnduh(); })
      .finally(() => { if (!batal) onTutup(); });
    return () => { batal = true; };
  }, [p, onTutup]);
  return (
    <View className="flex-1 items-center justify-center bg-black/50 px-8">
      <View className="w-full max-w-xs items-center gap-3 rounded-2xl bg-card p-5">
        <ActivityIndicator />
        <Text numberOfLines={2} className="text-center text-sm font-semibold text-foreground">{p.nama}</Text>
        <Text className="text-xs text-muted-foreground">Mengunduh...</Text>
        <Pressable onPress={onTutup} accessibilityRole="button" className="px-6 py-2">
          <Text className="text-sm font-semibold text-primary">Batal</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** Gambar yang bisa dicubit/digeser. PanResponder + Animated (tanpa worklet). */
function KanvasZoom({ source, onSelesai, onGagal, onGeser }: { source: ImageURISource; onSelesai?: () => void; onGagal?: () => void; onGeser?: (arah: 1 | -1) => void }) {
  const skala = useRef(new Animated.Value(1)).current;
  const geser = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const [ukuran, setUkuran] = useState({ width: 0, height: 0 });
  const wadah = useRef(ukuran);
  wadah.current = ukuran;
  // Nilai terkini disimpan sendiri: Animated.Value tidak bisa dibaca langsung.
  const kini = useRef({ s: 1, x: 0, y: 0 });
  const awal = useRef({ s: 1, x: 0, y: 0, jarak: 0, dx: 0, dy: 0 });
  const jumlahJari = useRef(0);
  const maksJari = useRef(0);
  const ketukTerakhir = useRef(0);
  const geserRef = useRef(onGeser);
  geserRef.current = onGeser;

  const atur = (s: number, x: number, y: number) => {
    const sJepit = Math.min(SKALA_MAKS, Math.max(1, s));
    const batasX = (wadah.current.width * (sJepit - 1)) / 2;
    const batasY = (wadah.current.height * (sJepit - 1)) / 2;
    const xJepit = Math.min(batasX, Math.max(-batasX, x));
    const yJepit = Math.min(batasY, Math.max(-batasY, y));
    kini.current = { s: sJepit, x: xJepit, y: yJepit };
    skala.setValue(sJepit);
    geser.setValue({ x: xJepit, y: yJepit });
  };

  const jarakJari = (t: readonly { pageX: number; pageY: number }[]) => Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY);

  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { jumlahJari.current = 0; maksJari.current = 0; },
    onPanResponderMove: (e, g) => {
      const t = e.nativeEvent.touches;
      const n = Math.min(t.length, 2);
      maksJari.current = Math.max(maksJari.current, n);
      // Jumlah jari berubah: mulai hitungan baru dari keadaan sekarang supaya gambar tidak meloncat.
      if (n !== jumlahJari.current) {
        jumlahJari.current = n;
        awal.current = { s: kini.current.s, x: kini.current.x, y: kini.current.y, jarak: n === 2 ? jarakJari(t) : 0, dx: g.dx, dy: g.dy };
        return;
      }
      const a = awal.current;
      if (n === 2 && a.jarak > 0) atur(a.s * (jarakJari(t) / a.jarak), a.x + (g.dx - a.dx), a.y + (g.dy - a.dy));
      else if (kini.current.s > 1) atur(kini.current.s, a.x + (g.dx - a.dx), a.y + (g.dy - a.dy));
    },
    onPanResponderRelease: (_e, g) => {
      if (maksJari.current >= 2) return;
      // Usapan mendatar saat gambar tidak diperbesar = foto berikutnya/sebelumnya (hanya bila ada galeri).
      if (kini.current.s <= 1.02 && geserRef.current && Math.abs(g.dx) > 60 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5) {
        geserRef.current(g.dx < 0 ? 1 : -1);
        return;
      }
      if (Math.abs(g.dx) < 8 && Math.abs(g.dy) < 8) {
        const waktu = Date.now();
        if (waktu - ketukTerakhir.current < 300) {
          atur(kini.current.s > 1 ? 1 : SKALA_KETUK, 0, 0);
          ketukTerakhir.current = 0;
        } else ketukTerakhir.current = waktu;
      }
    },
  }), []);

  return (
    <View className="flex-1 overflow-hidden" onLayout={(e) => setUkuran(e.nativeEvent.layout)} {...pan.panHandlers}>
      {ukuran.width > 0 ? (
        <Animated.View style={{ width: ukuran.width, height: ukuran.height, transform: [{ translateX: geser.x }, { translateY: geser.y }, { scale: skala }] }}>
          {/* resizeMethod "scale": Android tidak memperkecil bitmap lebih dulu, jadi tetap tajam saat diperbesar. */}
          <Image source={source} resizeMode="contain" resizeMethod="scale" onLoadEnd={onSelesai} onError={onGagal} style={{ width: "100%", height: "100%" }} />
        </Animated.View>
      ) : null}
    </View>
  );
}
