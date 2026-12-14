import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, Animated, BackHandler, DeviceEventEmitter, Image, PanResponder, PixelRatio, Pressable, Text, View, useWindowDimensions, type ImageURISource } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Directory, File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { ChevronLeft, ChevronRight, Download, ExternalLink, FileText, Printer, Share2, X } from "lucide-react-native";
import BerkasNative from "../../modules/berkas-native";
import { PERISTIWA_BUKA_BERKAS, ekstensiDari, type PermintaanBerkas } from "../services/bukaBerkas";

// Penampil berkas di dalam aplikasi (2026-12-14). Dipasang SEKALI di App.tsx, dipanggil lewat bukaBerkas(url).
// - Gambar: layar penuh; cubit untuk memperbesar, geser saat diperbesar, ketuk dua kali untuk perbesar/kembali.
// - PDF: pratinjau per halaman (dirender Android), bisa diperbesar sama seperti gambar, lalu Simpan / Cetak / Bagikan.
// - Lainnya (Word, Excel, dll): kartu berkas dengan Buka (aplikasi dokumen di HP) / Simpan / Bagikan.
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
    if (BerkasNative && (await BerkasNative.simpanKeUnduhan(berkas.uri, nama, mimeUntuk(nama)))) {
      Alert.alert("Tersimpan", `${nama}\nada di folder Unduhan (Download).`);
      return;
    }
    await bagikan(berkas, nama); // Android lama: pilih tempat simpan lewat menu bagikan.
  } catch {
    Alert.alert("Gagal menyimpan", "Berkas tidak bisa disimpan. Coba tombol Bagikan.");
  }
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
      <View className="flex-1 bg-black">
        {permintaan.jenis === "gambar" ? <PenampilGambar p={permintaan} onTutup={tutup} />
          : permintaan.jenis === "pdf" ? <PenampilPdf p={permintaan} onTutup={tutup} />
            : <KartuBerkas p={permintaan} onTutup={tutup} />}
      </View>
    </View>
  );
}

interface PropPenampil { p: PermintaanBerkas; onTutup: () => void }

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

/** Unduhan milik satu penampil: berkas lokal dan status gagal. */
function useUnduhan(p: PermintaanBerkas, aktif = true) {
  const [berkas, setBerkas] = useState<File | null>(null);
  const [gagal, setGagal] = useState(false);
  const janji = useRef<Promise<File> | null>(null);
  const ambil = useCallback(() => {
    janji.current ??= unduh(p).catch((e) => { janji.current = null; throw e; });
    return janji.current;
  }, [p]);
  useEffect(() => {
    if (!aktif) return;
    let hidup = true;
    ambil().then((f) => { if (hidup) setBerkas(f); }).catch(() => { if (hidup) setGagal(true); });
    return () => { hidup = false; };
  }, [aktif, ambil]);
  return { berkas, gagal, ambil };
}

function PenampilGambar({ p, onTutup }: PropPenampil) {
  const { ambil } = useUnduhan(p, false); // tampil langsung dari server; diunduh hanya bila disimpan/dibagikan
  const [memuat, setMemuat] = useState(true);
  const [gagal, setGagal] = useState(false);
  const lakukan = (aksi: (f: File, nama: string) => Promise<void>) => () => { ambil().then((f) => aksi(f, p.nama)).catch(gagalUnduh); };
  return (
    <>
      <Kepala judul={p.nama} onTutup={onTutup}>
        <TombolBulat label="Simpan" onPress={lakukan(simpan)}><Download size={18} color="#fff" /></TombolBulat>
        <TombolBulat label="Bagikan" onPress={lakukan(bagikan)}><Share2 size={18} color="#fff" /></TombolBulat>
      </Kepala>
      <KanvasZoom source={{ uri: p.url, headers: p.headers }} onSelesai={() => setMemuat(false)} onGagal={() => setGagal(true)} />
      {memuat && !gagal ? <View pointerEvents="none" className="absolute inset-0 items-center justify-center"><ActivityIndicator color="#fff" /></View> : null}
      {gagal ? <View pointerEvents="none" className="absolute inset-0 items-center justify-center px-8"><Text className="text-center text-sm text-white">Gambar tidak bisa dimuat. Periksa koneksi internet lalu coba lagi.</Text></View> : null}
    </>
  );
}

function PenampilPdf({ p, onTutup }: PropPenampil) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { berkas, gagal } = useUnduhan(p);
  const [jumlah, setJumlah] = useState(0);
  const [nomor, setNomor] = useState(0);
  const [halaman, setHalaman] = useState<string | null>(null);
  const [tanpaPratinjau, setTanpaPratinjau] = useState(!BerkasNative);
  // Resolusi dua kali lebar layar (maks 2400 px) supaya tetap tajam saat diperbesar.
  const lebarRender = Math.min(2400, Math.round(width * PixelRatio.get() * 2));

  useEffect(() => {
    if (!berkas || !BerkasNative) return;
    let hidup = true;
    BerkasNative.jumlahHalaman(berkas.uri).then((n) => { if (hidup) setJumlah(n); }).catch(() => { if (hidup) setTanpaPratinjau(true); });
    return () => { hidup = false; };
  }, [berkas]);

  useEffect(() => {
    if (!berkas || !BerkasNative || jumlah < 1) return;
    let hidup = true;
    setHalaman(null);
    BerkasNative.renderHalaman(berkas.uri, nomor, lebarRender).then((uri) => { if (hidup) setHalaman(uri); }).catch(() => { if (hidup) setTanpaPratinjau(true); });
    return () => { hidup = false; };
  }, [berkas, jumlah, nomor, lebarRender]);

  // PDF rusak/terkunci atau modul tidak ada: tetap bisa dibuka, disimpan, dan dibagikan lewat kartu berkas.
  if (tanpaPratinjau && berkas) return <KartuBerkas p={p} onTutup={onTutup} siap={berkas} />;

  const cetak = () => {
    if (berkas && BerkasNative) BerkasNative.cetakPdf(berkas.uri, p.nama).catch(() => Alert.alert("Gagal mencetak", "Dialog cetak tidak bisa dibuka. Simpan dulu lalu cetak dari folder Unduhan."));
  };
  return (
    <>
      <Kepala judul={p.nama} onTutup={onTutup}>
        {berkas ? (
          <>
            <TombolBulat label="Simpan" onPress={() => void simpan(berkas, p.nama)}><Download size={18} color="#fff" /></TombolBulat>
            <TombolBulat label="Cetak" onPress={cetak}><Printer size={18} color="#fff" /></TombolBulat>
            <TombolBulat label="Bagikan" onPress={() => void bagikan(berkas, p.nama)}><Share2 size={18} color="#fff" /></TombolBulat>
          </>
        ) : null}
      </Kepala>
      {gagal ? (
        <View className="flex-1 items-center justify-center px-8"><Text className="text-center text-sm text-white">Berkas tidak bisa diunduh. Periksa koneksi internet, tutup, lalu buka lagi.</Text></View>
      ) : halaman ? (
        <KanvasZoom key={halaman} source={{ uri: halaman }}
          onKiri={nomor < jumlah - 1 ? () => setNomor(nomor + 1) : undefined}
          onKanan={nomor > 0 ? () => setNomor(nomor - 1) : undefined} />
      ) : (
        <View className="flex-1 items-center justify-center gap-3"><ActivityIndicator color="#fff" /><Text className="text-xs text-white/80">Menyiapkan pratinjau...</Text></View>
      )}
      <View className="flex-row items-center justify-center gap-4 pt-2" style={{ paddingBottom: insets.bottom + 10, minHeight: insets.bottom + 56 }}>
        {jumlah > 1 ? (
          <>
            <TombolBulat label="Halaman sebelumnya" onPress={() => setNomor(Math.max(0, nomor - 1))}><ChevronLeft size={20} color="#fff" /></TombolBulat>
            <Text className="text-sm text-white">Halaman {nomor + 1} dari {jumlah}</Text>
            <TombolBulat label="Halaman berikutnya" onPress={() => setNomor(Math.min(jumlah - 1, nomor + 1))}><ChevronRight size={20} color="#fff" /></TombolBulat>
          </>
        ) : jumlah === 1 ? <Text className="text-xs text-white/70">Cubit untuk memperbesar</Text> : null}
      </View>
    </>
  );
}

function KartuBerkas({ p, onTutup, siap }: PropPenampil & { siap?: File }) {
  const { berkas, gagal } = useUnduhan(p, !siap);
  const f = siap ?? berkas;
  const buka = async () => {
    if (!f) return;
    try {
      await File.preview(f, { mimeType: mimeUntuk(p.nama) });
    } catch {
      Alert.alert("Belum ada aplikasinya", "Tidak ada aplikasi di HP ini yang bisa membuka jenis berkas ini. Simpan atau bagikan berkasnya.");
    }
  };
  const Aksi = ({ label, onPress, Ikon }: { label: string; onPress: () => void; Ikon: typeof Download }) => (
    <Pressable onPress={onPress} accessibilityRole="button" className="flex-row items-center justify-center gap-2 rounded-xl border border-border py-3">
      <Ikon size={16} color="#356447" />
      <Text className="text-sm font-semibold text-foreground">{label}</Text>
    </Pressable>
  );
  return (
    <>
      <Kepala judul="Berkas" onTutup={onTutup} />
      <View className="flex-1 items-center justify-center px-6">
        <View className="w-full max-w-sm rounded-2xl bg-card p-5 gap-3">
          <View className="items-center gap-2">
            <FileText size={36} color="#356447" />
            <Text className="text-center text-sm font-semibold text-foreground">{p.nama}</Text>
            {f ? <Text className="text-xs text-muted-foreground">{Math.max(1, Math.round((f.size ?? 0) / 1024))} KB</Text> : null}
          </View>
          {f ? (
            <>
              <Aksi label="Buka" Ikon={ExternalLink} onPress={() => void buka()} />
              <Aksi label="Simpan ke Unduhan" Ikon={Download} onPress={() => void simpan(f, p.nama)} />
              <Aksi label="Bagikan" Ikon={Share2} onPress={() => void bagikan(f, p.nama)} />
            </>
          ) : gagal ? (
            <Text className="text-center text-sm text-destructive">Berkas tidak bisa diunduh. Periksa koneksi internet, tutup, lalu buka lagi.</Text>
          ) : (
            <View className="items-center gap-2 py-3"><ActivityIndicator /><Text className="text-xs text-muted-foreground">Mengunduh...</Text></View>
          )}
        </View>
      </View>
    </>
  );
}

/** Gambar yang bisa dicubit/digeser. PanResponder + Animated (tanpa worklet). Geser mendatar saat tidak diperbesar = pindah halaman. */
function KanvasZoom({ source, onSelesai, onGagal, onKiri, onKanan }: { source: ImageURISource; onSelesai?: () => void; onGagal?: () => void; onKiri?: () => void; onKanan?: () => void }) {
  const skala = useRef(new Animated.Value(1)).current;
  const geser = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const [ukuran, setUkuran] = useState({ width: 0, height: 0 });
  const wadah = useRef(ukuran);
  wadah.current = ukuran;
  const pindah = useRef({ onKiri, onKanan });
  pindah.current = { onKiri, onKanan };
  // Nilai terkini disimpan sendiri: Animated.Value tidak bisa dibaca langsung.
  const kini = useRef({ s: 1, x: 0, y: 0 });
  const awal = useRef({ s: 1, x: 0, y: 0, jarak: 0, dx: 0, dy: 0 });
  const jumlahJari = useRef(0);
  const maksJari = useRef(0);
  const ketukTerakhir = useRef(0);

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
      if (kini.current.s === 1 && Math.abs(g.dx) > 60 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5) {
        (g.dx < 0 ? pindah.current.onKiri : pindah.current.onKanan)?.();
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
