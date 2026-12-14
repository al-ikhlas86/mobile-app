import { useEffect, useMemo, useRef, useState } from "react";
import { PanResponder, Text, View } from "react-native";
import { Move } from "lucide-react-native";
import { GambarFokus } from "./ui/GambarFokus";
import { type Fokus, type Ukuran, bulatkanFokus, fokusSetelahGeser, samaFokus } from "../utils/fokusGambar";

// Pemilih titik fokus thumbnail (2026-12-14): admin menggeser gambar di dalam bingkai yang rasionya sama dengan kartu berita; bagian yang
// terlihat di bingkai = bagian yang tampil di daftar berita. Gambar asli tidak diubah, hanya dua angka persen yang disimpan.
// Rumus geser di utils/fokusGambar.ts (identik dengan web).
//
// Sentuhan di bingkai diambil penuh oleh pemilih ini (induk tidak ikut menggulir selama jari di atasnya); gulir halaman lewat area di luar bingkai.

interface Props {
  uri: string;
  fokus: Fokus;
  /** Dipanggil SEKALI saat jari diangkat dan nilainya berubah. */
  onSelesai: (f: Fokus) => void;
  disabled?: boolean;
  children?: React.ReactNode;
}

export function PemilihFokus({ uri, fokus, onSelesai, disabled, children }: Props) {
  const [f, setF] = useState<Fokus>(fokus);
  const terbaru = useRef<Fokus>(fokus);
  const awal = useRef<Fokus>(fokus);
  const wadah = useRef<Ukuran | null>(null);
  const asli = useRef<Ukuran | null>(null);
  // Pemegang gerak dibuat sekali; nilai yang berubah dibaca lewat ref agar tidak basi.
  const prop = useRef({ fokus, onSelesai, disabled });
  prop.current = { fokus, onSelesai, disabled };

  // Nilai dari induk (setelah simpan/ganti gambar) menggantikan nilai lokal.
  useEffect(() => { terbaru.current = fokus; setF(fokus); }, [fokus.x, fokus.y, uri]);

  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => !prop.current.disabled,
    onMoveShouldSetPanResponder: () => !prop.current.disabled,
    // Jangan serahkan sentuhan ke ScrollView induk di tengah geseran.
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { awal.current = terbaru.current; },
    onPanResponderMove: (_e, g) => {
      if (!wadah.current || !asli.current) return;
      const baru = fokusSetelahGeser(awal.current, g.dx, g.dy, wadah.current, asli.current);
      terbaru.current = baru;
      setF(baru);
    },
    onPanResponderRelease: () => selesai(),
    onPanResponderTerminate: () => selesai(),
  }), []);

  function selesai() {
    const hasil = bulatkanFokus(terbaru.current);
    if (!samaFokus(hasil, prop.current.fokus)) prop.current.onSelesai(hasil);
  }

  return (
    <View>
      <View {...pan.panHandlers} accessibilityLabel="Geser gambar untuk memilih bagian yang tampil sebagai thumbnail" className="rounded-md overflow-hidden bg-muted" style={{ aspectRatio: 2 }}>
        <GambarFokus
          uri={uri}
          fokus={f}
          className="w-full h-full"
          onUkuranGambar={(u) => { asli.current = u; }}
          onUkuranWadah={(u) => { wadah.current = u; }}
        />
        <View pointerEvents="none" className="absolute left-2 bottom-2 flex-row items-center gap-1 rounded-full bg-black/60 px-2 py-0.5">
          <Move size={11} color="#fff" />
          <Text className="text-[11px] text-white">Geser untuk memilih bagian yang tampil</Text>
        </View>
      </View>
      {children}
    </View>
  );
}
