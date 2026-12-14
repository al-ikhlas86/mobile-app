import { useEffect, useState } from "react";
import { Image, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from "react-native";
import { type Fokus, type Ukuran, tataLetakFokus } from "../../utils/fokusGambar";

// Gambar yang menutupi kotaknya (seperti resizeMode "cover") tetapi bagian yang terlihat ditentukan TITIK FOKUS, bukan selalu tengah
// (2026-12-14). React Native tidak punya object-position, jadi letak gambar dihitung sendiri dari ukuran kotak dan ukuran asli gambar
// (rumusnya di utils/fokusGambar.ts, identik dengan web). Sebelum ukuran diketahui, gambar tampil biasa (cover, tengah).

interface Props {
  uri: string;
  fokus: Fokus;
  className?: string;
  style?: StyleProp<ViewStyle>;
  /** Ukuran asli gambar bila sudah diketahui pemanggil (mis. pemilih fokus). */
  onUkuranGambar?: (u: Ukuran) => void;
  onUkuranWadah?: (u: Ukuran) => void;
}

export function GambarFokus({ uri, fokus, className, style, onUkuranGambar, onUkuranWadah }: Props) {
  const [wadah, setWadah] = useState<Ukuran | null>(null);
  const [asli, setAsli] = useState<Ukuran | null>(null);

  const saatTata = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width <= 0 || height <= 0) return;
    setWadah((p) => (p && p.w === width && p.h === height ? p : { w: width, h: height }));
    onUkuranWadah?.({ w: width, h: height });
  };

  // Gambar berganti: ukuran lama tidak berlaku lagi.
  useEffect(() => setAsli(null), [uri]);

  const tata = wadah && asli ? tataLetakFokus(wadah, asli, fokus) : null;

  return (
    <View className={className} style={[{ overflow: "hidden" }, style]} onLayout={saatTata}>
      {uri ? <Image
        source={{ uri }}
        onLoad={(e) => {
          const s = e.nativeEvent.source;
          if (s?.width > 0 && s?.height > 0) {
            const u = { w: s.width, h: s.height };
            setAsli(u);
            onUkuranGambar?.(u);
          }
        }}
        resizeMethod="resize"
        resizeMode={tata ? "stretch" : "cover"}
        style={tata ? { position: "absolute", width: tata.width, height: tata.height, left: tata.left, top: tata.top } : { width: "100%", height: "100%" }}
      /> : null}
    </View>
  );
}
