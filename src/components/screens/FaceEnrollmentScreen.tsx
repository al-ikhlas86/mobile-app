// ============================================================
// PENGENALAN WAJAH - Daftarkan wajah lewat kamera. Gaya CINCIN ARAH (2026-12-01, port dari webview FaceEnrollmentScreen.tsx - JAGA KEDUANYA TETAP SEJAJAR):
// (1) HADAP LURUS dulu di dalam lingkaran (foto depan = acuan), (2) lalu cincin putih di sekeliling lingkaran dilengkapi dengan menoleh perlahan ke delapan arah;
// tiap arah jadi hijau setelah satu foto arah diterima server. Sektor yang disorot = kalimat petunjuk = sektor yang dinilai (utils/cincinWajah.ts).
//   1. MENU    - status terdaftar/belum + tombol "Mulai" atau "Daftar Ulang"
//   2. PINDAI  - lingkaran + cincin 8 arah + petunjuk satu kalimat
//   3. BERHASIL - layar sukses
//
// ARAH KIRI-KANAN foto kamera depan (dicerminkan atau tidak) bergantung perangkat dan BELUM bisa diuji dari sini, jadi dikalibrasi sendiri sekali per proses aplikasi:
// perintah pertama selalu "tengok ke kanan" (kanan LAYAR); gerak horizontal jelas pertama yang bertahan dua pembacaan menentukan tanda yaw (`tandaYaw`), lalu dikirim ke
// server sebagai `cermin_foto` agar verifikasi server memakai tanda yang sama. Kamera sudah dikalibrasi = diingat sampai aplikasi ditutup.
// ============================================================
import React, { useEffect, useRef, useState, useCallback } from "react";
import { View, Text, ActivityIndicator, Animated, Vibration, Pressable } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as ImageManipulator from "expo-image-manipulator";
import Svg, { Defs, Mask, Rect, Circle as SvgCircle, Path } from "react-native-svg";
import { CheckCircle2, Camera, AlertCircle, ScanFace, X } from "lucide-react-native";
import { Card } from "../ui/Card";
import { Button } from "../ui/Button";
import { ChildSwitcher, type ChildOption } from "../ChildSwitcher";
import { api } from "../../services/api";
import { pilihAnak, useAnakTerpilih } from "../../services/anakTerpilihService";
import { useThemeColors } from "../../context/ThemeContext";
import { nilaiPosisi, PenahanPosisi } from "../../utils/faceGeometry";
import {
  ARAH, JUMLAH_ARAH, MAG_MIN, MAG_MAKS, PITCH_REF, YAW_REF, TIK_PER_SEKTOR, TOTAL_TIK, PelacakArah, AntreanKirim, TOTAL_FOTO_SESI, nilaiKetampakan, petunjukArah, poseMentah, sektorUntukTik, sudutTik, vektorKepala,
  type Acuan, type HasilKirim,
} from "../../utils/cincinWajah";

interface Props {
  onNavigate: (screen: string, params?: Record<string, unknown>) => void;
  target?: "self" | "child";
}

const ANALYZE_INTERVAL_MS = 100; // putaran berikut menunggu yang sebelumnya selesai (busyRef), jadi praktis secepat kamera + server
const HOLD_MS = 500;       // fase hadap lurus: posisi pas harus bertahan sekian ms sebelum foto depan diambil
const LEBAR_FRAME = 640;       // frame analisis/foto: cukup untuk deteksi 640 px server dan lebih ringan daripada 800
type Fase = "lurus" | "putar";
// Tanda yaw hasil kalibrasi (1 = foto sudah dicerminkan seperti pratinjau, -1 = foto mentah). Diingat selama proses aplikasi hidup.
let tandaTersimpan: 1 | -1 | null = null;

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
  const [arah, setArah] = useState<{ indeks: number; progres: number; mag: number; derajat: number } | null>(null);
  const [denyut, setDenyut] = useState(true); // sektor yang disorot berkedip pelan
  const [ukuranKamera, setUkuranKamera] = useState({ w: 0, h: 0 });
  const [children, setChildren] = useState<ChildOption[]>([]);
  const [activeChildId, setActiveChildId] = useState<number | null>(null);

  const cameraRef = useRef<CameraView>(null);
  const busyRef = useRef(false);
  const frameUkuranRef = useRef({ w: 0, h: 0 });
  const penahanRef = useRef(new PenahanPosisi(HOLD_MS));
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const faseRef = useRef<Fase>("lurus");
  const acuanRef = useRef<Acuan | null>(null);
  const pelacakRef = useRef(new PelacakArah());
  const antreanRef = useRef<AntreanKirim | null>(null);
  const tahanPesanRef = useRef(0); // pesan penting (ditolak/berhasil) tidak langsung ditimpa petunjuk pembacaan berikutnya
  const sesiRef = useRef(0); // naik tiap kamera dibuka: hasil permintaan terlambat dari sesi lama diabaikan
  const tandaRef = useRef<1 | -1 | null>(tandaTersimpan);
  const kalibrasiRef = useRef<{ tanda: 1 | -1 | null; hitung: number }>({ tanda: null, hitung: 0 });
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
  const loadStatus = async (childId?: number, senyap = false) => {
    if (senyap) setGantiAnak(true); else setLoading(true);
    const res = isChild ? await api.faceChildStatus(childId) : await api.faceStatus();
    setLoading(false);
    setGantiAnak(false);
    if (res.success && res.data) {
      setComplete(res.data.complete);
      setAdaSampel((res.data.samples as string[]).length > 0);
    } else {
      setError(res.message ?? "Gagal memuat status.");
    }
  };

  useEffect(() => {
    (async () => {
      if (isChild) {
        const childrenRes = await api.myChildren();
        if (childrenRes.success) {
          setChildren(childrenRes.data);
          const firstId = pilihAnak(childrenRes.data, null);
          setActiveChildId(firstId);
          if (firstId) await loadStatus(firstId);
          else setLoading(false);
          return;
        }
      }
      await loadStatus();
    })();
  }, []);
  useEffect(() => () => {
    if (intervalRef.current) clearInterval(intervalRef.current);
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
    faseRef.current = "lurus";
    setFase("lurus");
    acuanRef.current = null;
    pelacakRef.current.reset();
    kalibrasiRef.current = { tanda: null, hitung: 0 };
    setSelesaiArah(0);
    setArah(null);
    penahanRef.current.reset();
    tahanPesanRef.current = 0;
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
    antreanRef.current?.matikan(); // dibatalkan: foto yang masih antre tidak dikirim
    setCameraActive(false);
    setStarting(false);
    penahanRef.current.reset();
    setIsiHold(0);
    setArah(null);
    if (intervalRef.current) { clearInterval(intervalRef.current); intervalRef.current = null; }
  }

  // Downscale ke max 800px sisi terpanjang SEBELUM base64 - takePictureAsync skipProcessing menangkap resolusi SENSOR ASLI (12MP+).
  const captureFrame = useCallback(async (): Promise<string | null> => {
    if (!cameraRef.current) return null;
    try {
      // shutterSound:false - dipanggil berulang selama auto-scan, bunyi jepret mengganggu.
      const photo = await cameraRef.current.takePictureAsync({ skipProcessing: true, shutterSound: false });
      if (!photo?.uri) return null;
      const manipulated = await ImageManipulator.manipulateAsync(
        photo.uri,
        [{ resize: { width: LEBAR_FRAME } }],
        { compress: 0.6, format: ImageManipulator.SaveFormat.JPEG, base64: true }
      );
      frameUkuranRef.current = { w: manipulated.width, h: manipulated.height };
      return manipulated.base64 ? `data:image/jpeg;base64,${manipulated.base64}` : null;
    } catch {
      return null;
    }
  }, []);

  /** Antrean foto sesi baru. Anak yang dipilih dibekukan di sini: foto tidak pernah pindah ke anak lain walau pilihan berubah. */
  function buatAntrean(): AntreanKirim {
    antreanRef.current?.matikan();
    const anakId = activeChildId ?? undefined;
    const antrean: AntreanKirim = new AntreanKirim(
      async (kode, gambar, terakhir): Promise<HasilKirim> => {
        const acuan = acuanRef.current ?? { yaw: 0, pitch: 0 };
        const cincin = { cermin_foto: (tandaRef.current ?? -1) === 1, ref_yaw: acuan.yaw, ref_pitch: acuan.pitch, terakhir };
        const res = isChild ? await api.faceChildEnrollSample(kode, 1, gambar, anakId, cincin) : await api.faceEnrollSample(kode, 1, gambar, cincin);
        if (res.success && res.data?.status !== "rejected") return { ok: true };
        const alasan = res.data?.reason || res.data?.detail || res.data?.message || res.message || "Foto tidak memenuhi syarat";
        return { ok: false, alasan, ulang: !res.data }; // tanpa data = jaringan/server: dicoba lagi
      },
      {
        berubah: () => setKirim({ diterima: antrean.diterima.size, menunggu: antrean.menunggu() }),
        ditolak: (kode, alasan) => {
          const pelacak = pelacakRef.current;
          if (kode === "front") {
            // Foto depan ditolak (mis. wajah sudah terdaftar atas nama lain): sesi diulang dari hadap lurus.
            antreanRef.current = buatAntrean();
            faseRef.current = "lurus"; setFase("lurus"); acuanRef.current = null; pelacak.reset(); penahanRef.current.reset();
            setSelesaiArah(0); setArah(null); setIsiHold(0); setKirim({ diterima: 0, menunggu: 0 });
            ubahStatus("error", `Ulangi hadap lurus: ${alasan}`, 3500);
            return;
          }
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

  // Polling otomatis - logika sama dgn versi web (lihat komentar di sana), ditambah kalibrasi tanda yaw sekali per proses aplikasi.
  useEffect(() => {
    if (!cameraActive) return;
    const sesi = sesiRef.current;
    intervalRef.current = setInterval(async () => {
      if (busyRef.current) return;
      if (faseRef.current === "putar" && pelacakRef.current.semuaSelesai()) return; // semua arah tertangkap: tinggal menunggu antrean
      busyRef.current = true;
      try {
        const frame = await captureFrame();
        if (!frame) return;
        const res = await api.faceAnalyze(frame);
        if (sesi !== sesiRef.current) return;
        const data = res.data;
        const pelacak = pelacakRef.current;
        const putar = faseRef.current === "putar";
        const gagalBaca = (teks: string) => {
          if (putar) { pelacak.catat(null); setArah(null); }
          else { const r = penahanRef.current.catat(false, Date.now()); setIsiHold(r.isi); }
          ubahStatus("warn", teks);
        };

        if (!res.success) { penahanRef.current.reset(); setIsiHold(0); pelacak.batalkanKandidat(); setArah(null); ubahStatus("error", res.message ?? "Gagal menghubungi server, mencoba lagi..."); return; }
        if (!data?.face_detected) { gagalBaca("Wajah belum terlihat - masuk ke lingkaran"); return; }
        if (data.face_count > 1) { gagalBaca("Hanya satu wajah dalam lingkaran"); return; }

        if (!putar) {
          // Letak di lingkaran dinilai di koordinat TAMPILAN (pratinjau memotong frame object-cover). Cermin tidak memengaruhi besar simpangan.
          const nilai = nilaiPosisi(data, frameUkuranRef.current, kameraUkuranRef.current, { cermin: false, arahHorizontal: false, potong: true });
          const r = penahanRef.current.catat(nilai.petunjuk === null, Date.now());
          setIsiHold(r.isi);
          if (nilai.petunjuk) { ubahStatus("warn", nilai.petunjuk); return; }
          const acuan = poseMentah(data);
          if (!acuan) { ubahStatus("warn", "Pose wajah belum terbaca, tahan sebentar"); return; }
          ubahStatus("ok", "Tahan posisi...");
          if (!r.siap) return;
          penahanRef.current.reset();
          setIsiHold(0);
          // Langsung lanjut ke delapan arah; foto depan dikirim di latar belakang (bila ditolak, sesi kembali ke sini).
          acuanRef.current = acuan;
          faseRef.current = "putar";
          setFase("putar");
          pelacak.reset();
          setArah(null);
          antreanRef.current?.tambah("front", frame);
          setKirim({ diterima: 0, menunggu: antreanRef.current?.menunggu() ?? 0 });
          Vibration.vibrate(40);
          ubahStatus("ok", "Wajah depan terekam. Gerakkan kepala ke arah panah", 1500);
          return;
        }

        const acuan = acuanRef.current;
        if (!acuan) return;
        const petunjuk = nilaiKetampakan(data, frameUkuranRef.current, kameraUkuranRef.current, { cermin: false, potong: true });
        if (petunjuk) { pelacak.catat(null); setArah(null); ubahStatus("warn", petunjuk); return; }
        const pose = poseMentah(data);
        if (!pose) { pelacak.catat(null); setArah(null); ubahStatus("warn", "Pose wajah belum terbaca, tahan sebentar"); return; }

        // Kalibrasi tanda yaw (sekali): perintah pertama = kanan layar. Gerak horizontal jelas yang bertahan dua pembacaan menentukan tandanya.
        if (tandaRef.current === null) {
          const dy = pose.yaw - acuan.yaw;
          const dp = Math.abs(pose.pitch - acuan.pitch);
          const jelas = Math.abs(dy) >= YAW_REF * MAG_MIN && dp < Math.abs(dy) * (PITCH_REF / YAW_REF) * 0.7;
          const k = kalibrasiRef.current;
          if (!jelas) { k.hitung = 0; k.tanda = null; pelacak.catat(null); setArah(null); ubahStatus("idle", ARAH[0].perintah); return; }
          const t: 1 | -1 = dy > 0 ? 1 : -1;
          if (k.tanda === t) k.hitung += 1; else { k.tanda = t; k.hitung = 1; }
          if (k.hitung < 2) { ubahStatus("ok", "Tahan..."); return; }
          tandaRef.current = t;
          tandaTersimpan = t;
        }

        const v = vektorKepala(data, acuan, tandaRef.current);
        if (!v) { pelacak.catat(null); setArah(null); return; }
        if (v.mag > MAG_MAKS) {
          pelacak.catat(null);
          setArah({ indeks: -1, progres: 0, mag: v.mag, derajat: v.derajat });
          ubahStatus("warn", "Terlalu jauh menoleh, kembali sedikit");
          return;
        }
        const h = pelacak.catat(v);
        setArah({ indeks: h.indeks, progres: h.progres, mag: v.mag, derajat: v.derajat });
        const sedangTahan = h.indeks >= 0 && h.progres > 0 && !h.siap;
        if (!h.siap) { ubahStatus(sedangTahan ? "ok" : "idle", petunjukArah(pelacak.tujuan(), sedangTahan)); return; }

        // Foto arah tertangkap: sektor langsung hijau, pengiriman menyusul di latar belakang - pengguna tidak perlu diam menunggu.
        pelacak.selesaikan(h.indeks);
        antreanRef.current?.tambah(ARAH[h.indeks].kode, frame);
        setSelesaiArah(pelacak.jumlahSelesai());
        setKirim((k) => ({ ...k, menunggu: antreanRef.current?.menunggu() ?? 0 }));
        Vibration.vibrate(40);
        const berikut = pelacak.tujuan();
        ubahStatus("ok", berikut >= 0 ? ARAH[berikut].perintah : "Selesai merekam, tunggu sebentar...");
      } finally {
        busyRef.current = false;
      }
    }, ANALYZE_INTERVAL_MS);
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [cameraActive, captureFrame, ubahStatus]);

  if (loading) {
    return <View className="flex-1 items-center justify-center bg-background"><ActivityIndicator color={colors.primary} /></View>;
  }

  const childLabel = children.find((c) => c.id === activeChildId)?.nama ?? "anak Anda";
  const subjek = isChild ? childLabel : "Anda";
  const sebagian = !complete && adaSampel;

  // ============================ TAHAP 2 - PINDAI ============================
  if (cameraActive || starting) {
    const warna = fase === "putar" && status.kind !== "warn" && status.kind !== "error" ? "#22c55e" : WARNA[status.kind];
    const { w, h } = ukuranKamera;
    const cx = w / 2;
    const cy = h * 0.46;
    const r = Math.max(10, Math.min(w, h) * 0.36);
    const pelacak = pelacakRef.current;
    const tujuan = fase === "putar" ? pelacak.tujuan() : -1;
    const cincin = bangunCincin(cx, cy, r, pelacak, fase, tujuan);
    const titikRad = arah && arah.mag >= 0.3 ? -(arah.derajat * Math.PI) / 180 : null;
    // Panah di dalam lingkaran menunjuk sektor yang disorot: ke sanalah kepala digerakkan.
    let panah = "";
    if (tujuan >= 0) {
      const t = -(ARAH[tujuan].derajat * Math.PI) / 180, c = Math.cos(t), sn = Math.sin(t);
      const titik = (maju: number, samping: number) => `${(cx + c * maju - sn * samping).toFixed(1)} ${(cy + sn * maju + c * samping).toFixed(1)}`;
      panah = `M${titik(r - 8, 0)}L${titik(r - 30, 15)}L${titik(r - 30, -15)}Z`;
    }
    const keliling = 2 * Math.PI * r;

    return (
      <View className="flex-1 bg-background" style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 16, gap: 12 }}>
        <View className="flex-row items-center" style={{ gap: 12 }}>
          <Text className="flex-1 text-sm text-foreground">
            {fase === "lurus"
              ? <><Text className="font-bold">Langkah 1</Text><Text className="text-muted-foreground"> · hadap lurus ke kamera</Text></>
              : <><Text className="font-bold">{selesaiArah} dari {JUMLAH_ARAH} arah</Text><Text className="text-muted-foreground"> · ikuti cincin</Text></>}
          </Text>
          <Pressable onPress={stopCamera} accessibilityLabel="Batal" className="p-1.5 rounded-full bg-muted">
            <X size={16} color={colors.mutedForeground} />
          </Pressable>
        </View>

        {/* Kamera + lingkaran - mengisi seluruh sisa tinggi layar */}
        <View
          className="flex-1 w-full self-center rounded-3xl overflow-hidden bg-black"
          style={{ maxWidth: 384 }}
          onLayout={(e) => {
            const { width, height } = e.nativeEvent.layout;
            setUkuranKamera((p) => (Math.round(p.w) === Math.round(width) && Math.round(p.h) === Math.round(height) ? p : { w: width, h: height }));
          }}
        >
          {/* animateShutter=false - akar masalah layar "kedip-kedip": expo-camera menyalakan animasi kilat tiap takePictureAsync(). */}
          {cameraActive && <CameraView ref={cameraRef} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} facing="front" animateShutter={false} />}
          {w > 0 && (
            <Svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", top: 0, left: 0 }} pointerEvents="none">
              <Defs>
                <Mask id="fe-lingkar-mask">
                  <Rect width={w} height={h} fill="white" />
                  <SvgCircle cx={cx} cy={cy} r={r} fill="black" />
                </Mask>
              </Defs>
              <Rect width={w} height={h} fill="rgba(0,0,0,0.6)" mask="url(#fe-lingkar-mask)" />
              {/* Garis tebal gelap di bawah garis berwarna: tetap terbaca di latar yang sangat terang maupun gelap. */}
              <SvgCircle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(0,0,0,0.5)" strokeWidth="7" />
              <SvgCircle cx={cx} cy={cy} r={r} fill="none" stroke={warna} strokeWidth="3.5" />
              {fase === "lurus" && isiHold > 0 && (
                <SvgCircle cx={cx} cy={cy} r={r} fill="none" stroke="#22c55e" strokeWidth="4.5" strokeLinecap="round" strokeDasharray={`${keliling * isiHold} ${keliling}`} transform={`rotate(-90 ${cx} ${cy})`} />
              )}
              {panah !== "" && <Path d={panah} fill="#ffffff" stroke="rgba(0,0,0,0.65)" strokeWidth="2.5" strokeLinejoin="round" opacity={denyut ? 1 : 0.4} />}
              <Path d={cincin.semua} fill="none" stroke="rgba(0,0,0,0.55)" strokeWidth="8" strokeLinecap="round" />
              <Path d={cincin.normal} fill="none" stroke="#ffffff" strokeOpacity={fase === "lurus" ? 0.7 : 0.85} strokeWidth="4" strokeLinecap="round" />
              <Path d={cincin.target} fill="none" stroke="#ffffff" strokeOpacity={denyut ? 1 : 0.3} strokeWidth="5.5" strokeLinecap="round" />
              <Path d={cincin.lit} fill="none" stroke="#22c55e" strokeWidth="4.5" strokeLinecap="round" />
              {titikRad !== null && arah && (
                <SvgCircle cx={cx + Math.cos(titikRad) * (r + 15)} cy={cy + Math.sin(titikRad) * (r + 15)} r={arah.mag >= MAG_MIN ? 8 : 6} fill={arah.mag >= MAG_MIN ? "#22c55e" : "#ffffff"}
                  stroke="rgba(0,0,0,0.65)" strokeWidth="2.5" opacity={Math.min(1, arah.mag / MAG_MIN)} />
              )}
            </Svg>
          )}

          {(!cameraActive || (fase === "putar" && selesaiArah >= JUMLAH_ARAH)) && (
            <View className="absolute inset-0 items-center justify-center" style={{ backgroundColor: "rgba(0,0,0,0.3)", gap: 8 }}>
              <ActivityIndicator size="large" color="#ffffff" />
              <Text className="text-xs" style={{ color: "rgba(255,255,255,0.9)" }}>{!cameraActive ? "Menyiapkan kamera..." : `Memproses ${kirim.menunggu} foto...`}</Text>
            </View>
          )}
        </View>

        {/* Petunjuk satu kalimat */}
        <View className="w-full self-center items-center" style={{ maxWidth: 384, gap: 8 }}>
          <View className={`max-w-full px-3.5 py-1.5 rounded-full flex-row items-center ${CHIP[status.kind].box}`} style={{ gap: 6 }}>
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
      {isChild ? <ChildSwitcher children={children} activeId={activeChildId} onChange={handleSelectChild} /> : null}

      {error ? (
        <View className="bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-800 rounded-xl px-3 py-2">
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
                  : `Hadap lurus ke kamera, lalu tengok perlahan mengikuti cincin. Foto diambil otomatis.`}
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
