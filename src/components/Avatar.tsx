// Lingkaran profil (2026-12-02), port native dari webview (Avatar.tsx): foto pengguna bila ada, kalau tidak (atau gagal dimuat) inisial.
// Ringan untuk HP lama: meminta varian kecil dari server (?w=64 atau ?w=128, WebP ±2-6 KB, di-cache 7 hari) dengan ukuran tetap.
import React, { memo, useState } from "react";
import { Image, Text, View } from "react-native";
import { resolveAvatarUrl } from "../services/api";

const inisial = (nama: string) => nama.replace(/^Orang tua\s+/i, "").replace(/\[[^\]]*\]/g, "").trim().split(/\s+/).slice(0, 2).map((x) => x[0]?.toUpperCase() ?? "").join("") || "?";

function AvatarImpl({ nama, url, ukuran = 36, tonjol = false }: { nama: string; url?: string | null; ukuran?: number; tonjol?: boolean }) {
  const [gagal, setGagal] = useState(false);
  const asal = url && !gagal ? resolveAvatarUrl(url) : null;
  const lebar = ukuran > 56 ? 128 : 64;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className={`items-center justify-center overflow-hidden ${tonjol ? "bg-primary" : "bg-muted"}`}
      style={{ width: ukuran, height: ukuran, borderRadius: ukuran / 2 }}
    >
      {asal ? (
        <Image source={{ uri: `${asal}?w=${lebar}` }} style={{ width: ukuran, height: ukuran }} resizeMode="cover" onError={() => setGagal(true)} />
      ) : (
        <Text className={`font-medium ${tonjol ? "text-primary-foreground" : "text-foreground"}`} style={{ fontSize: Math.max(10, Math.round(ukuran * 0.36)) }}>{inisial(nama)}</Text>
      )}
    </View>
  );
}

export const Avatar = memo(AvatarImpl);
