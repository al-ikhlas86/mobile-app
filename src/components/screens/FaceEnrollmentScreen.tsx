// ============================================================
// PENGENALAN WAJAH - Daftarkan wajah lewat kamera. Gaya CINCIN ARAH (2026-12-01, port dari webview FaceEnrollmentScreen.tsx - JAGA KEDUANYA TETAP SEJAJAR):
// (1) HADAP LURUS dulu di dalam lingkaran (foto depan = acuan), (2) lalu cincin putih di sekeliling lingkaran dilengkapi dengan menoleh perlahan ke delapan arah;
// tiap arah jadi hijau setelah satu foto arah diterima server. Sektor yang disorot = kalimat petunjuk = sektor yang dinilai (utils/cincinWajah.ts).
//   1. MENU    - status terdaftar/belum + tombol "Mulai" atau "Daftar Ulang"
//   2. PINDAI  - lingkaran + cincin 8 arah + petunjuk satu kalimat
//   3. BERHASIL - layar sukses
//
// Wajah dibaca DI HP dari gambar kamera yang sedang berjalan (modules/wajah-native, ~15 kali per detik): cincin hijau seketika, tanpa jepretan dan tanpa
// menunggu server. Yang dikirim ke server hanya sembilan foto yang dipilih (di latar belakang), dan server tetap memverifikasi tiap foto. Gambar yang
// dikirim mentah (tidak dicerminkan), sama seperti di web: `cermin_foto` = false.
// ============================================================
import React, { useEffect, useRef, useState, useCallback, useLayoutEffect } from "react";
import { View, Text, ActivityIndicator, Animated, Vibration, Pressable } from "react-native";
import { useCameraPermissions } from "expo-camera";
import KameraWajah, { type BingkaiWajah, type KameraWajahRef } from "../../../modules/wajah-native";
import Svg, { Circle as SvgCircle, Path } from "react-native-svg";
import { CheckCircle2, Camera, AlertCircle, ScanFace, X } from "lucide-react-native";
import { Card } from "../ui/Card";
import { Button } from "../ui/Button";
import { ChildSwitcher, type ChildOption } from "../ChildSwitcher";
import { api } from "../../services/api";
import { pilihAnak, useAnakTerpilih } from "../../services/anakTerpilihService";
import { useThemeColors } from "../../context/ThemeContext";
import { nilaiPosisi, PenahanPosisi } from "../../utils/faceGeometry";
import {
  ARAH, JUMLAH_ARAH, TIK_PER_SEKTOR, TOTAL_TIK, PelacakArah, AntreanKirim, TOTAL_FOTO_SESI, petunjukArah, poseMentah, sektorUntukTik, sudutTik,
  type Acuan, type HasilKirim,
} from "../../utils/cincinWajah";
import { bacaPutar } from "../../utils/pindaiWajah";
import { segar } from "../../services/simpananData";

interface Props {
  onNavigate: (screen: string, params?: Record<string, unknown>) => void;
  target?: "self" | "child";
}

const HOLD_MS = 400;              // fase hadap lurus: posisi pas harus bertahan sekian ms sebelum foto depan diambil
const BACAAN_MIN = 4;             // ... dengan sekurangnya sekian bacaan baik
const TUNDA_PERINGATAN_MS = 1200; // saat memutar kepala, gangguan sesaat (buram, keluar sedikit) tidak ditegur
const KAMERA_MACET_MS = 6000;     // selama ini tanpa satu bacaan pun = kamera dibuka ulang
const SISA_DITUNJUK = 3;          // tinggal sekian arah: baru arah yang kurang disebut; sebelumnya bebas
const PETUNJUK_BEBAS = "Putar kepala pelan, arah mana saja";
type Fase = "lurus" | "putar";

type StatusKind = "idle" | "warn" | "ok" | "busy" | "error";
interface StatusInfo { kind: StatusKind; text: string }

const WARNA: Record<StatusKind, string> = {
  idle: "rgba(255,255,255,0.55)",
  warn: "#f59e0b",
  ok: "#22c55e",
  busy: "#22c55e",
  error: "#ef4444",
};

const CHIP: Record<StatusKind, { box: string; txt: string }> = {
  idle: { box: "bg-muted", txt: "text-muted-foreground" },
  warn: { box: "bg-amber-100 dark:bg-amber-900/30", txt: "text-amber-700 dark:text-amber-300" },
  ok: { box: "bg-green-100 dark:bg-green-900/30", txt: "text-green-700 dark:text-green-300" },
  busy: { box: "bg-green-100 dark:bg-green-900/30", txt: "text-green-700 dark:text-green-300" },
  error: { box: "bg-red-100 dark:bg-red-900/30", txt: "text-red-700 dark:text-red-300" },
};

/** Jalur SVG cincin: satu path per kelompok warna (ringan untuk HP lama). Tanda di tiap sektor terisi berurutan sesuai kemajuan menahan sektor itu. */
function bangunCincin(cx: number, cy: number, r: number, pelacak: PelacakArah, fase: Fase, tujuan: number) {
  const semua: string[] = [], lit: string[] = [], target: string[] = [], normal: string[] = [];
  for (let i = 0; i < TOTAL_TIK; i++) {
    const rad = -(sudutTik(i) * Math.PI) / 180;
    const k = sektorUntukTik(i);
    const urut = (i + TIK_PER_SEKTOR / 2) % TIK_PER_SEKTOR; // 0..7 berlawanan arah jarum jam di dalam sektor
    const p = fase === "putar" ? pelacak.progresSektor(k) : 0;
    const c = Math.cos(rad), sn = Math.sin(rad);
    const seg = `M${(cx + c * (r + 9)).toFixed(1)} ${(cy + sn * (r + 9)).toFixed(1)}L${(cx + c * (r + 21)).toFixed(1)} ${(cy + sn * (r + 21)).toFixed(1)}`;
    semua.push(seg);
    if (urut < p * TIK_PER_SEKTOR - 1e-9) lit.push(seg);
    else if (fase === "putar" && k === tujuan) target.push(seg);
    else normal.push(seg);
  }
  return { semua: semua.join(""), lit: lit.join(""), target: target.join(""), normal: normal.join("") };
}

/** Lapisan gelap di luar lingkaran: digambar sekali, tidak ikut digambar ulang saat cincin berubah (HP lama). */
const LapisanGelap = React.memo(function LapisanGelap({ w, h, cx, cy, r }: { w: number; h: number; cx: number; cy: number; r: number }) {
  return (
    <Svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", top: 0, left: 0 }} pointerEvents="none">
      <Path d={`M0 0H${w}V${h}H0ZM${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`} fill="rgba(0,0,0,0.6)" fillRule="evenodd" />
      {/* Garis tebal gelap di bawah garis berwarna: tetap terbaca di latar yang sangat terang maupun gelap. */}
      <SvgCircle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(0,0,0,0.5)" strokeWidth="7" />
    </Svg>
  );
});

export function FaceEnrollmentScreen({ onNavigate: _onNavigate, target = "self" }: Props) {
  const colors = useThemeColors();
  const isChild = target === "child";
  const [permission, requestPermission] = useCameraPermissions();
  const [loading, setLoading] = useState(true);
  const [gantiAnak, setGantiAnak] = useState(false);
  const [error, setError] = useState("");
  const [complete, setComplete] = useState(false);
  const [adaSampel, setAdaSampel] = useState(false); // ada sampel tersimpan di server (bila !complete: pendaftaran sebelumnya belum selesai)
  const [cameraActive, setCameraActive] = useState(false);
  // `starting` = tombol sudah ditekan tapi kamera belum aktif (izin kamera dsb): layar pindai langsung tampil, tanpa berkedip ke menu lama.
  const [starting, setStarting] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [status, setStatus] = useState<StatusInfo>({ kind: "idle", text: "Posisikan wajah di dalam lingkaran" });
  const [isiHold, setIsiHold] = useState(0);
  const [fase, setFase] = useState<Fase>("lurus");
  const [selesaiArah, setSelesaiArah] = useState(0);
  // Foto dikirim di latar belakang: `diterima` = sudah diterima server, `menunggu` = masih di antrean.
  const [kirim, setKirim] = useState({ diterima: 0, menunggu: 0 });
  const [denyut, setDenyut] = useState(true); // sektor yang disorot berkedip pelan
  const [ukuranKamera, setUkuranKamera] = useState({ w: 0, h: 0 });
  const [children, setChildren] = useState<ChildOption[]>([]);
  const [activeChildId, setActiveChildId] = useState<number | null>(null);

  const kameraRef = useRef<KameraWajahRef>(null);
  // Angka untuk menilai HP lambat: tekan lama judul di layar pindai. Tidak tampil bagi pengguna biasa.
  const ukurRef = useRef({ n: 0, ms: 0 });
  const [angka, setAngka] = useState<string | null>(null);
  const tampilAngka = angka !== null;
  useEffect(() => {
    if (!cameraActive || !tampilAngka) return;
    ukurRef.current = { n: 0, ms: 0 };
    const t = setInterval(() => {
      const { n, ms } = ukurRef.current;
      ukurRef.current = { n: 0, ms: 0 };
      setAngka(`${n} bacaan/dtk · ${n ? Math.round(ms / n) : 0} ms`);
    }, 1000);
    return () => clearInterval(t);
  }, [cameraActive, tampilAngka]);
  const [kameraKe, setKameraKe] = useState(0); // naik = tampilan kamera dibuat ulang
  const bacaanTerakhirRef = useRef(0);
  const masalahSejakRef = useRef(0);
  const penahanRef = useRef(new PenahanPosisi(HOLD_MS, BACAAN_MIN, 100, 0));
  const faseRef = useRef<Fase>("lurus");
  const acuanRef = useRef<Acuan | null>(null);
  const pelacakRef = useRef(new PelacakArah());
  const antreanRef = useRef<AntreanKirim | null>(null);
  const memeriksaRef = useRef(false); // foto depan sedang diperiksa server: belum boleh lanjut
  // Simbol BESAR saat foto depan ditolak. "ganda" = wajah sudah terdaftar atas nama orang lain: bertahan sampai wajah itu menyingkir; kamera TIDAK ditutup.
  const [tolak, setTolak] = useState<{ ganda: boolean; teks: string } | null>(null);
  const tungguKosongRef = useRef(false);
  const jedaRef = useRef(0); // selama simbol baru muncul, frame tidak dinilai
  const tahanPesanRef = useRef(0); // pesan penting (ditolak/berhasil) tidak langsung ditimpa petunjuk pembacaan berikutnya
  const sesiRef = useRef(0); // naik tiap kamera dibuka: hasil permintaan terlambat dari sesi lama diabaikan
  const kameraUkuranRef = useRef({ w: 0, h: 0 });
  kameraUkuranRef.current = ukuranKamera;

  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (showSuccess) {
      pop.setValue(0);
      Animated.spring(pop, { toValue: 1, friction: 5, useNativeDriver: true }).start();
    }
  }, [showSuccess, pop]);

  // setStatus hanya memicu render kalau isinya benar2 berubah (polling jalan terus).
  const ubahStatus = useCallback((kind: StatusKind, text: string, tahanMs = 0) => {
    if (!tahanMs && Date.now() < tahanPesanRef.current) return;
    tahanPesanRef.current = tahanMs ? Date.now() + tahanMs : 0;
    setStatus((prev) => (prev.kind === kind && prev.text === text ? prev : { kind, text }));
  }, []);

  // senyap = ganti anak: layar TIDAK diganti "Memuat..." (itu yang bikin tampilan kedip/geser); isi lama tetap tampil (agak pudar) sampai status anak baru tiba.
  const urutanStatus = useRef(0);
  const loadStatus = async (childId?: number, senyap = false) => {
    if (senyap) setGantiAnak(true); else setLoading(true);
    const n = ++urutanStatus.current; // anak bisa diganti cepat: hanya jawaban terakhir yang dipakai
    await segar(`wajah-status:${childId ?? "saya"}`, () => (isChild ? api.faceChildStatus(childId) : api.faceStatus()), (res: any) => {
      if (n !== urutanStatus.current) return;
      setLoading(false);
      setGantiAnak(false);
      if (res.success && res.data) {
        setComplete(res.data.complete);
        setAdaSampel((res.data.samples as string[]).length > 0);
      } else {
        setError(res.message ?? "Gagal memuat status.");
      }
    });
  };

  useLayoutEffect(() => {
    if (!isChild) { void loadStatus(); return; }
    let dipilih = false;
    void segar("anak", () => api.myChildren(), (childrenRes: any) => {
      if (!childrenRes.success) {
        if (!dipilih) { dipilih = true; void loadStatus(); }
        return;
      }
      setChildren(childrenRes.data);
      if (dipilih) return; // pilihan anak tidak diubah oleh penyegaran
      const firstId = pilihAnak(childrenRes.data, null);
      setActiveChildId(firstId);
      if (!firstId) { setLoading(false); return; }
      dipilih = true;
      void loadStatus(firstId);
    });
  }, []);

  // Ganti anak aktif - progres TERPISAH per anak; kamera ditutup dulu supaya foto anak A tidak tersubmit atas nama anak B.
  async function handleSelectChild(id: number) {
    stopCamera();
    setShowSuccess(false);
    setActiveChildId(id);
    setError("");
    await loadStatus(id, true);
  }

  // Anak dipilih di layar lain / lewat notifikasi -> pendaftaran wajah ikut anak yang sama.
  const anakTerpilih = useAnakTerpilih();
  useEffect(() => {
    if (!isChild || anakTerpilih === null || anakTerpilih === activeChildId) return;
    if (children.some((c) => c.id === anakTerpilih)) void handleSelectChild(anakTerpilih);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anakTerpilih, children]);

  // Mengembalikan true kalau kamera berhasil diaktifkan.
  async function startCamera(): Promise<boolean> {
    if (gantiAnak) return false; // status anak baru belum tiba
    setError("");
    setShowSuccess(false);
    setStarting(true);
    ubahStatus("idle", "Posisikan wajah di dalam lingkaran");
    setIsiHold(0);
    sesiRef.current += 1;
    bacaanTerakhirRef.current = 0;
    masalahSejakRef.current = 0;
    faseRef.current = "lurus";
    setFase("lurus");
    acuanRef.current = null;
    pelacakRef.current.reset();
    setSelesaiArah(0);
    penahanRef.current.reset();
    tahanPesanRef.current = 0;
    tungguKosongRef.current = false;
    jedaRef.current = 0;
    setTolak(null);
    setKirim({ diterima: 0, menunggu: 0 });
    antreanRef.current = buatAntrean();
    if (!permission?.granted) {
      const res = await requestPermission();
      if (!res.granted) {
        setStarting(false);
        setError("Izin kamera ditolak. Aktifkan izin kamera utk aplikasi ini di Pengaturan HP.");
        return false;
      }
    }
    setCameraActive(true);
    setStarting(false);
    return true;
  }

  function stopCamera() {
    memeriksaRef.current = false;
    antreanRef.current?.matikan(); // dibatalkan: foto yang masih antre tidak dikirim
    setCameraActive(false);
    setStarting(false);
    penahanRef.current.reset();
    setIsiHold(0);
  }

  /** Antrean foto sesi baru. Anak yang dipilih dibekukan di sini: foto tidak pernah pindah ke anak lain walau pilihan berubah. */
  function buatAntrean(): AntreanKirim {
    antreanRef.current?.matikan();
    const anakId = activeChildId ?? undefined;
    let acuanServer: Acuan | null = null; // pose foto depan MENURUT SERVER: foto arah diverifikasi dengan ukuran yang sama
    const antrean: AntreanKirim = new AntreanKirim(
      async (kode, gambar, terakhir): Promise<HasilKirim> => {
        const acuan = acuanServer ?? acuanRef.current ?? { yaw: 0, pitch: 0 };
        const cincin = { cermin_foto: false, ref_yaw: acuan.yaw, ref_pitch: acuan.pitch, terakhir };
        const res = isChild ? await api.faceChildEnrollSample(kode, 1, gambar, anakId, cincin) : await api.faceEnrollSample(kode, 1, gambar, cincin);
        if (res.success && res.data?.status !== "rejected") {
          const q = res.data?.quality;
          if (kode === "front" && q?.pose_yaw != null && q?.pose_pitch != null) acuanServer = { yaw: Number(q.pose_yaw), pitch: Number(q.pose_pitch) };
          return { ok: true };
        }
        const alasan = res.data?.reason || res.data?.detail || res.data?.message || res.message || "Foto tidak memenuhi syarat";
        return { ok: false, alasan, ulang: !res.data, duplikat: res.data?.status === "duplicate" }; // tanpa data = jaringan/server: dicoba lagi
      },
      {
        berubah: () => setKirim({ diterima: antrean.diterima.size, menunggu: antrean.menunggu() }),
        ditolak: (kode, alasan) => {
          const pelacak = pelacakRef.current;
          const k = ARAH.findIndex((x) => x.kode === kode);
          if (k < 0) return;
          pelacak.batalSelesai(k);
          setSelesaiArah(pelacak.jumlahSelesai());
          ubahStatus("error", `Ulangi arah ${ARAH[k].nama}: ${alasan}`, 2500);
        },
      },
    );
    return antrean;
  }

  // Sembilan foto DITERIMA server -> tutup kamera & tampilkan layar BERHASIL (dari progres LOKAL sesi ini: foto terakhir sudah diterima server).
  useEffect(() => {
    if (cameraActive && kirim.diterima >= TOTAL_FOTO_SESI) {
      setComplete(true);
      setAdaSampel(true);
      stopCamera();
      setShowSuccess(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kirim.diterima, cameraActive]);

  // Sektor yang disorot berkedip pelan selama fase putar.
  useEffect(() => {
    if (!cameraActive || fase !== "putar") return;
    const t = setInterval(() => setDenyut((d) => !d), 550);
    return () => clearInterval(t);
  }, [cameraActive, fase]);

  // Daftar ulang menggantikan seluruh sampel lama hanya SETELAH foto arah terakhir diterima; sesi yang ditinggalkan tidak merusak pendaftaran lama.
  async function handleReenroll() {
    await startCamera();
  }

  // Kamera yang diam (tidak ada satu bacaan pun) dibuka ulang, bukan dibiarkan menggantung.
  useEffect(() => {
    if (!cameraActive) return;
    bacaanTerakhirRef.current = Date.now();
    const t = setInterval(() => {
      if (Date.now() - bacaanTerakhirRef.current < KAMERA_MACET_MS) return;
      bacaanTerakhirRef.current = Date.now();
      ubahStatus("error", "Kamera belum merespons, menyambung ulang...", 4000);
      setKameraKe((k) => k + 1);
    }, 1000);
    return () => clearInterval(t);
  }, [cameraActive, ubahStatus]);

  /** Foto depan: diambil dari gambar yang barusan dinilai, lalu DITUNGGU - server memeriksa wajah ganda dan mutu dulu. */
  async function kirimFotoDepan(nomor: number, acuan: Acuan) {
    const antrean = antreanRef.current;
    if (!antrean) return;
    const sesi = sesiRef.current;
    memeriksaRef.current = true;
    acuanRef.current = acuan;
    ubahStatus("busy", "Memeriksa wajah...", 60000);
    let hasil: HasilKirim;
    try {
      const foto = await kameraRef.current?.ambilFoto(nomor);
      hasil = foto ? await antrean.kirimDepan(foto) : { ok: false, alasan: "Kamera belum siap, coba lagi" };
    } catch {
      hasil = { ok: false, alasan: "Kamera belum memberi foto, coba lagi" };
    }
    if (sesi !== sesiRef.current) return;
    memeriksaRef.current = false;
    setIsiHold(0);
    if (!hasil.ok) {
      acuanRef.current = null;
      penahanRef.current.reset();
      const ganda = Boolean(hasil.duplikat);
      const teks = hasil.alasan ?? (ganda ? "Wajah ini sudah terdaftar atas nama orang lain." : "Coba lagi");
      // Tidak menutup kamera: simbol besar, lalu pemindaian berjalan lagi.
      tungguKosongRef.current = ganda;
      jedaRef.current = Date.now() + (ganda ? 2500 : 2000);
      setTolak({ ganda, teks });
      ubahStatus("error", ganda ? "Wajah sudah terdaftar" : `Ditolak: ${teks}`, ganda ? 2500 : 2000);
      Vibration.vibrate([0, 120, 80, 120]);
      return;
    }
    faseRef.current = "putar";
    setFase("putar");
    pelacakRef.current.reset();
    Vibration.vibrate(40);
    ubahStatus("ok", "Bagus! Sekarang putar kepala satu lingkaran", 1500);
  }

  /** Sektor yang baru terisi: fotonya diambil dari gambar itu juga dan dikirim di latar belakang - pengguna tidak menunggu. */
  async function rekamArah(nomor: number, indeks: number) {
    const sesi = sesiRef.current;
    const antrean = antreanRef.current;
    try {
      const foto = await kameraRef.current?.ambilFoto(nomor);
      if (!foto) throw new Error("tanpa foto");
      if (sesi !== sesiRef.current) return;
      antrean?.tambah(ARAH[indeks].kode, foto);
      setKirim((k) => ({ ...k, menunggu: antrean?.menunggu() ?? 0 }));
    } catch {
      if (sesi !== sesiRef.current) return;
      pelacakRef.current.batalSelesai(indeks);
      setSelesaiArah(pelacakRef.current.jumlahSelesai());
    }
  }

  /** Dipanggil kamera untuk tiap bacaan (~15 kali per detik). */
  function saatBacaan(data: BingkaiWajah) {
    bacaanTerakhirRef.current = Date.now();
    ukurRef.current.n += 1;
    ukurRef.current.ms += data.ms;
    if (memeriksaRef.current || Date.now() < jedaRef.current) return;
    const pelacak = pelacakRef.current;
    const putar = faseRef.current === "putar";
    if (putar && pelacak.semuaSelesai()) return; // semua arah tertangkap: tinggal menunggu antrean
    if (tungguKosongRef.current) {
      if (data.face_detected) { ubahStatus("error", "Wajah ini sudah terdaftar. Silakan ganti orang."); return; }
      tungguKosongRef.current = false;
      tahanPesanRef.current = 0;
    }
    if (tolak) setTolak(null);
    const frame = { w: data.frame_w, h: data.frame_h };

    if (!putar) {
      // Letak di lingkaran dinilai di koordinat TAMPILAN (pratinjau memotong frame object-cover). Cermin tidak memengaruhi besar simpangan.
      const masalah = !data.face_detected ? "Wajah belum terlihat - masuk ke lingkaran"
        : data.face_count > 1 ? "Hanya satu wajah dalam lingkaran"
        : nilaiPosisi(data, frame, kameraUkuranRef.current, { cermin: false, arahHorizontal: false, potong: true }).petunjuk;
      const r = penahanRef.current.catat(masalah === null, Date.now());
      setIsiHold(r.isi);
      if (masalah) { ubahStatus("warn", masalah); return; }
      const acuan = poseMentah(data);
      if (!acuan) { ubahStatus("warn", "Pose wajah belum terbaca, tahan sebentar"); return; }
      ubahStatus("ok", "Tahan posisi...");
      if (!r.siap) return;
      penahanRef.current.reset();
      void kirimFotoDepan(data.n, acuan);
      return;
    }

    const acuan = acuanRef.current;
    if (!acuan) return;
    const h = bacaPutar(data, acuan, pelacak, frame, kameraUkuranRef.current);
    if (h.masalah) {
      // Kepala yang sedang bergerak sesaat buram atau menyamping: cincin tidak dibuat merah, ditegur hanya bila berlanjut.
      if (!masalahSejakRef.current) masalahSejakRef.current = Date.now();
      if (Date.now() - masalahSejakRef.current > TUNDA_PERINGATAN_MS) ubahStatus("warn", h.masalah);
      return;
    }
    masalahSejakRef.current = 0;
    if (h.indeks >= 0) {
      setSelesaiArah(pelacak.jumlahSelesai());
      Vibration.vibrate(30);
      void rekamArah(data.n, h.indeks);
    }
    const sisa = JUMLAH_ARAH - pelacak.jumlahSelesai();
    if (sisa === 0) ubahStatus("ok", "Lengkap! Menyimpan...", 60000);
    else ubahStatus("idle", sisa > SISA_DITUNJUK ? PETUNJUK_BEBAS : petunjukArah(pelacak.tujuan(), h.sedikitLagi));
  }

  if (loading) {
    return <View className="flex-1 items-center justify-center bg-background"><ActivityIndicator color={colors.primary} /></View>;
  }

  const childLabel = children.find((c) => c.id === activeChildId)?.nama ?? "anak Anda";
  const subjek = isChild ? childLabel : "Anda";
  const sebagian = !complete && adaSampel;

  // ============================ TAHAP 2 - PINDAI ============================
  if (cameraActive || starting) {
    const warna = tolak ? "#ef4444" : fase === "putar" && (selesaiArah >= JUMLAH_ARAH || (status.kind !== "warn" && status.kind !== "error")) ? "#22c55e" : WARNA[status.kind];
    const { w, h } = ukuranKamera;
    const cx = w / 2;
    const cy = h * 0.46;
    const r = Math.max(10, Math.min(w, h) * 0.36);
    const pelacak = pelacakRef.current;
    const tujuan = fase === "putar" && JUMLAH_ARAH - selesaiArah <= SISA_DITUNJUK ? pelacak.tujuan() : -1;
    const keliling = 2 * Math.PI * r;
    const cincin = bangunCincin(cx, cy, r, pelacak, fase, tujuan);

    return (
      <View className="flex-1 bg-background" style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 16, gap: 12 }}>
        <View className="flex-row items-center" style={{ gap: 12 }}>
          <Text className="flex-1 text-sm text-foreground" onLongPress={() => setAngka((a) => (a === null ? "mengukur..." : null))}>
            {fase === "lurus"
              ? <><Text className="font-bold">Langkah 1</Text><Text className="text-muted-foreground"> · hadap lurus ke kamera</Text></>
              : <><Text className="font-bold">{selesaiArah} dari {JUMLAH_ARAH} arah</Text><Text className="text-muted-foreground"> · putar kepala</Text></>}
          </Text>
          <Pressable onPress={stopCamera} accessibilityLabel="Batal" className="p-1.5 rounded-full bg-muted">
            <X size={16} color={colors.mutedForeground} />
          </Pressable>
        </View>

        {/* Kamera + lingkaran - mengisi seluruh sisa tinggi layar */}
        <View
          className="flex-1 w-full self-center rounded-md overflow-hidden bg-black"
          style={{ maxWidth: 384 }}
          onLayout={(e) => {
            const { width, height } = e.nativeEvent.layout;
            setUkuranKamera((p) => (Math.round(p.w) === Math.round(width) && Math.round(p.h) === Math.round(height) ? p : { w: width, h: height }));
          }}
        >
          {cameraActive && (
            <KameraWajah
              key={kameraKe}
              ref={kameraRef}
              style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
              onWajah={(e) => saatBacaan(e.nativeEvent)}
              onGagal={(e) => { bacaanTerakhirRef.current = Date.now(); ubahStatus("warn", e.nativeEvent.pesan); }}
            />
          )}
          {w > 0 && <LapisanGelap w={w} h={h} cx={cx} cy={cy} r={r} />}
          {w > 0 && (
            <Svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", top: 0, left: 0 }} pointerEvents="none">
              <SvgCircle cx={cx} cy={cy} r={r} fill="none" stroke={warna} strokeWidth="3.5" />
              {fase === "lurus" && isiHold > 0 && (
                <SvgCircle cx={cx} cy={cy} r={r} fill="none" stroke="#22c55e" strokeWidth="4.5" strokeLinecap="round" strokeDasharray={`${keliling * isiHold} ${keliling}`} transform={`rotate(-90 ${cx} ${cy})`} />
              )}
              <Path d={cincin.semua} fill="none" stroke="rgba(0,0,0,0.55)" strokeWidth="8" strokeLinecap="round" />
              <Path d={cincin.normal} fill="none" stroke="#ffffff" strokeOpacity={fase === "lurus" ? 0.7 : 0.85} strokeWidth="4" strokeLinecap="round" />
              <Path d={cincin.target} fill="none" stroke="#ffffff" strokeOpacity={denyut ? 1 : 0.3} strokeWidth="5.5" strokeLinecap="round" />
              <Path d={cincin.lit} fill="none" stroke="#22c55e" strokeWidth="4.5" strokeLinecap="round" />
            </Svg>
          )}

          {tolak && cameraActive ? (
            <View accessibilityRole="alert" pointerEvents="none" className="absolute inset-0 items-center justify-center px-5" style={{ backgroundColor: "rgba(0,0,0,0.4)", gap: 12 }}>
              <View className="items-center justify-center" style={{ width: 112, height: 112, borderRadius: 56, backgroundColor: tolak.ganda ? "#ef4444" : "#f59e0b" }}>
                {tolak.ganda ? <X size={72} strokeWidth={3.5} color="#ffffff" /> : <Text style={{ color: "#ffffff", fontSize: 60, fontWeight: "800" }}>!</Text>}
              </View>
              <Text className="text-lg font-bold text-center" style={{ color: "#ffffff" }}>{tolak.ganda ? "Wajah sudah terdaftar" : "Foto ditolak"}</Text>
              <Text className="text-xs text-center" style={{ color: "rgba(255,255,255,0.9)" }}>{tolak.teks}</Text>
            </View>
          ) : null}

          {(!cameraActive || (fase === "putar" && selesaiArah >= JUMLAH_ARAH)) && (
            <View className="absolute inset-0 items-center justify-center" style={{ backgroundColor: "rgba(0,0,0,0.3)", gap: 8 }}>
              <ActivityIndicator size="large" color="#ffffff" />
              <Text className="text-xs" style={{ color: "rgba(255,255,255,0.9)" }}>{!cameraActive ? "Menyiapkan kamera..." : `Memproses ${kirim.menunggu} foto...`}</Text>
            </View>
          )}
        </View>

        {angka !== null && <Text className="text-xs text-center text-muted-foreground">{angka}</Text>}

        {/* Petunjuk satu kalimat */}
        <View className="w-full self-center items-center" style={{ maxWidth: 384, gap: 8 }}>
          <View className={`max-w-full px-3.5 py-1.5 rounded-md flex-row items-center ${CHIP[status.kind].box}`} style={{ gap: 6 }}>
            {status.kind === "ok" || status.kind === "busy"
              ? <CheckCircle2 size={14} color="#16a34a" />
              : status.kind === "idle" ? <ScanFace size={14} color={colors.mutedForeground} /> : <AlertCircle size={14} color={status.kind === "error" ? "#dc2626" : "#d97706"} />}
            <Text numberOfLines={1} className={`text-sm font-medium shrink ${CHIP[status.kind].txt}`}>{cameraActive ? status.text : "Menyiapkan kamera..."}</Text>
          </View>
        </View>
      </View>
    );
  }

  // ============================ TAHAP 3 - BERHASIL ============================
  if (showSuccess) {
    return (
      <View className="flex-1 bg-background items-center justify-center px-6" style={{ gap: 16 }}>
        <Animated.View
          className="w-24 h-24 rounded-full bg-green-100 dark:bg-green-900/30 items-center justify-center"
          style={{ transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }], opacity: pop }}
        >
          <CheckCircle2 size={56} color="#22c55e" />
        </Animated.View>
        <View className="items-center">
          <Text className="text-xl font-bold text-foreground">Berhasil!</Text>
          <Text className="text-sm text-muted-foreground mt-1.5 text-center" style={{ maxWidth: 300 }}>
            Wajah {subjek} sudah terdaftar dan siap dikenali presensi otomatis.
          </Text>
        </View>
        <View className="w-full mt-2" style={{ maxWidth: 320 }}>
          <Button fullWidth onPress={() => setShowSuccess(false)}>Selesai</Button>
        </View>
      </View>
    );
  }

  // ============================ TAHAP 1 - MENU ============================
  return (
    <View className="flex-1 bg-background" style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 16, gap: 12 }}>
      {isChild ? <View className="-mx-4"><ChildSwitcher children={children} activeId={activeChildId} onChange={handleSelectChild} /></View> : null}

      {error ? (
        <View className="bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-800 rounded-md px-3 py-2">
          <Text className="text-xs text-red-600 dark:text-red-400">{error}</Text>
        </View>
      ) : null}

      <Card padding="lg" className="flex-1 items-center justify-center" >
        <View className="items-center" style={{ gap: 12 }}>
          <View className={`w-20 h-20 rounded-full items-center justify-center ${complete ? "bg-green-100 dark:bg-green-900/30" : "bg-amber-100 dark:bg-amber-900/30"}`}>
            {complete ? <CheckCircle2 size={44} color="#22c55e" /> : <ScanFace size={44} color="#f59e0b" />}
          </View>
          <View className="items-center">
            <Text className="text-lg font-bold text-foreground text-center">
              {complete ? "Wajah Sudah Terdaftar" : sebagian ? "Pendaftaran Belum Lengkap" : "Wajah Belum Terdaftar"}
            </Text>
            <Text className="text-sm text-muted-foreground mt-1 text-center" style={{ maxWidth: 300 }}>
              {complete
                ? `Wajah ${subjek} sudah bisa dikenali presensi otomatis.`
                : sebagian
                  ? `Pendaftaran ${subjek} belum selesai. Mulai lagi dari awal agar semua arah wajah terekam.`
                  : `Hadap lurus ke kamera, lalu putar kepala satu lingkaran sampai cincinnya hijau semua. Foto diambil otomatis.`}
            </Text>
          </View>
        </View>
      </Card>

      {complete ? (
        <Button fullWidth variant="outline" onPress={handleReenroll}>
          <Camera size={16} color={colors.primary} />{"  "}Daftar Ulang
        </Button>
      ) : (
        <Button fullWidth onPress={startCamera}>
          <Camera size={16} color={colors.primaryForeground} />{"  "}Mulai
        </Button>
      )}
    </View>
  );
}
